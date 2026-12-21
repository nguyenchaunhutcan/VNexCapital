#!/usr/bin/env python3
"""Publish observed VNINDEX archive from 2020; preserve current benchmark quotes.

Creates a new benchmark generation and invalidates prepared performance only.
Never changes transactions, account balances or portfolio snapshots.
"""
import argparse
import csv
from datetime import date, datetime
from decimal import Decimal
import gzip
import hashlib
from pathlib import Path
import subprocess
from zoneinfo import ZoneInfo
ROOT = Path(__file__).resolve().parents[1]


def build_sql(path):
    rows = []
    today = datetime.now(ZoneInfo('Asia/Ho_Chi_Minh')).date()
    with gzip.open(path, 'rt') as stream:
        for row in csv.DictReader(stream):
            day, close = date.fromisoformat(row['Date']), Decimal(row['Close'])
            if day < date(2020, 1, 1) or day > today:
                continue
            if not close.is_finite() or close <= 0 or (rows and day <= rows[-1][0]):
                raise ValueError('Invalid or unordered observed benchmark')
            rows.append((day, close))
    if len(rows) < 1500 or rows[0][0] > date(2020, 1, 10):
        raise ValueError('Incomplete historical archive')
    statements = ['BEGIN;', "SET LOCAL lock_timeout='10s';", 'SELECT pg_advisory_xact_lock(734921);',
                  'CREATE TEMP TABLE benchmark_backfill(price_date DATE PRIMARY KEY,close NUMERIC(19,6) NOT NULL CHECK(close>0)) ON COMMIT DROP;']
    for i in range(0, len(rows), 300):
        statements.append('INSERT INTO benchmark_backfill VALUES ' + ','.join(f"('{day}',{close})" for day, close in rows[i:i+300]) + ';')
    statements += ['''INSERT INTO benchmark_backfill
SELECT price_date,close FROM benchmark_daily JOIN benchmark_head USING(generation)
ON CONFLICT(price_date) DO UPDATE SET close=EXCLUDED.close;''', '''DO $publish$ DECLARE version BIGINT; digest TEXT; BEGIN
IF NOT EXISTS(SELECT price_date,close FROM benchmark_backfill EXCEPT SELECT price_date,close FROM benchmark_daily JOIN benchmark_head USING(generation)) THEN
 RAISE NOTICE 'Benchmark archive already present'; RETURN;
END IF;
SELECT encode(sha256(convert_to(json_agg(json_build_object('date',price_date,'close',close) ORDER BY price_date)::text,'UTF8')),'hex') INTO digest FROM benchmark_backfill;
SELECT nextval('benchmark_generation') INTO version;
INSERT INTO benchmark_versions(generation,checksum) VALUES(version,digest);
INSERT INTO benchmark_daily SELECT version,price_date,close FROM benchmark_backfill;
INSERT INTO performance_dirty(user_id,dirty_from)
 SELECT id,(SELECT min(price_date) FROM benchmark_backfill) FROM users
 ON CONFLICT(user_id) DO UPDATE SET input_version=nextval('performance_input_version'),
 dirty_from=LEAST(performance_dirty.dirty_from,EXCLUDED.dirty_from),requested_at=now(),retry_after=now();
INSERT INTO benchmark_head(singleton,generation) VALUES(true,version)
 ON CONFLICT(singleton) DO UPDATE SET generation=EXCLUDED.generation;
END $publish$;''', 'COMMIT;']
    return '\n'.join(statements), rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--archive', type=Path, default=ROOT/'ml/data/vn100/current/symbols/VNINDEX/dnse.csv.gz')
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    script, rows = build_sql(args.archive)
    if args.output:
        args.output.write_text(script)
    if args.apply:
        subprocess.run(['docker','exec','-i','equifolio-postgres','psql','-X','-U','postgres','-d','equifolio','-v','ON_ERROR_STOP=1'], input=script, text=True, check=True, stdout=subprocess.DEVNULL)
    print(f'{"Applied" if args.apply else "Preview"}: {len(rows)} observed closes, {rows[0][0]} through {rows[-1][0]}; SHA256 {hashlib.sha256(args.archive.read_bytes()).hexdigest()}')


if __name__ == '__main__':
    main()
