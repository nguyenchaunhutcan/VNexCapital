"""Fetch every listed HOSE/HNX/UPCoM stock/fund quote, without training or trading.

VNDIRECT raw prices are thousand VND. Intraday observations remain separate
from the completed DNSE candles used for forecasts. Stdlib only.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
from datetime import datetime, timedelta, time as day_time
from decimal import Decimal, InvalidOperation
import fcntl
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import time
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
ZONE = ZoneInfo('Asia/Ho_Chi_Minh')
API = 'https://api-finfo.vndirect.com.vn/v4/'
TYPES = {'STOCK', 'ETF'}
EXCHANGES = {'HOSE', 'HNX', 'UPCOM'}


def fetch(endpoint, query, receipts, sort='code:asc', limit=None):
    rows = []
    total = None
    for page in range(1, 101):
        url = API + endpoint + '?' + urllib.parse.urlencode(dict(q=query, size=limit or 1000, page=page, sort=sort))
        for attempt in range(3):
            try:
                request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 Equifolio/1.0', 'Accept': 'application/json'})
                with urllib.request.urlopen(request, timeout=25) as response:
                    raw = response.read(8 * 1024 * 1024 + 1)
                if len(raw) > 8 * 1024 * 1024:
                    raise ValueError('Oversized provider response')
                payload = json.loads(raw)
                break
            except Exception:
                if attempt == 2:
                    raise
                time.sleep(attempt + 1)
        count = int(payload.get('totalElements', total))
        if total is not None and count != total:
            raise ValueError('Provider pagination changed; retry a complete collection')
        total = count
        batch = payload['data']
        if not isinstance(batch, list):
            raise ValueError('Invalid provider page')
        rows.extend(batch)
        receipts.append(dict(url=url, sha256=hashlib.sha256(raw).hexdigest(), rows=len(batch)))
        if limit is not None:
            return rows[:limit]
        if len(rows) >= total:
            if len(rows) != total:
                raise ValueError('Invalid pagination length')
            return rows
        if not batch:
            raise ValueError('Truncated provider response')
    raise ValueError('Provider pagination exceeded bound')


def catalogue(rows, today):
    result = {}
    for row in rows:
        if row.get('status') != 'listed' or row.get('type') not in TYPES or row.get('floor') not in EXCHANGES:
            continue
        if row.get('listedDate', '1900-01-01') > today.isoformat():
            continue
        code = row['code']
        if not re.fullmatch(r'[A-Z0-9]{2,12}', code) or code in result:
            raise ValueError('Invalid or duplicate listed symbol')
        result[code] = (code, row.get('companyName') or code, row['floor'], row['type'])
    return result


def normalize(row, members, now):
    code = row.get('code')
    if code not in members:
        return None
    if row.get('floor') != members[code][2] or row.get('type') != members[code][3]:
        raise ValueError('Quote/catalogue identity mismatch')
    observed = datetime.fromisoformat(row['date'] + 'T' + row['time']).replace(tzinfo=ZONE)
    if observed.date() > now.date() or observed > now + timedelta(minutes=2) or observed.weekday() > 4:
        raise ValueError('Future or weekend observation')
    try:
        o, h, l, c = [Decimal(str(row[k])) * 1000 for k in ('open', 'high', 'low', 'close')]
        v = Decimal(str(row['nmVolume']))
        reference = Decimal(str(row['basicPrice'])) * 1000
    except (KeyError, InvalidOperation) as error:
        raise ValueError('Missing numeric quote') from error
    if not all(x.is_finite() for x in (o, h, l, c, v, reference)) or min(o, h, l, c) <= 0 or v < 0:
        raise ValueError('Invalid price/volume')
    if h < max(o, l, c) or l > min(o, h, c):
        raise ValueError('Invalid OHLC bounds')
    final = observed.date() < now.date() or now.time() >= day_time(15, 30)
    return (code, observed.date().isoformat(), c, reference if reference > 0 else None,
            o, h, l, v, observed.isoformat(), now.isoformat(), final)


def import_quotes(members, rows, container, database):
    if not re.fullmatch(r'[A-Za-z0-9_.-]+', container) or not re.fullmatch(r'[A-Za-z0-9_]+', database):
        raise ValueError('Invalid local database target')
    cats, quotes = io.StringIO(), io.StringIO()
    csv.writer(cats, lineterminator='\n').writerows(members.values())
    csv.writer(quotes, lineterminator='\n').writerows(rows)
    sql = r'''\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE incoming_catalogue(ticker text,company_name text,exchange text,security_type text) ON COMMIT DROP;
COPY incoming_catalogue FROM STDIN WITH(FORMAT csv);
''' + cats.getvalue() + '\\.\n' + r'''
UPDATE market_equity_catalogue SET active=false WHERE active AND ticker NOT IN(SELECT ticker FROM incoming_catalogue);
INSERT INTO market_equity_catalogue(ticker,company_name,exchange,security_type)
 SELECT * FROM incoming_catalogue ON CONFLICT(ticker) DO UPDATE SET
 company_name=excluded.company_name,exchange=excluded.exchange,security_type=excluded.security_type,active=true,updated_at=now();
CREATE TEMP TABLE incoming_quotes(ticker text,trade_date date,price numeric,reference_price numeric,
 open_price numeric,high_price numeric,low_price numeric,volume numeric,observed_at timestamptz,fetched_at timestamptz,is_final boolean) ON COMMIT DROP;
COPY incoming_quotes FROM STDIN WITH(FORMAT csv);
''' + quotes.getvalue() + '\\.\n' + r'''
INSERT INTO market_equity_quotes
 SELECT *, 'VNDIRECT' FROM incoming_quotes ON CONFLICT(ticker,trade_date) DO UPDATE SET
 price=excluded.price,reference_price=excluded.reference_price,open_price=excluded.open_price,
 high_price=excluded.high_price,low_price=excluded.low_price,volume=excluded.volume,
 observed_at=excluded.observed_at,fetched_at=excluded.fetched_at,is_final=excluded.is_final
 WHERE excluded.observed_at>=market_equity_quotes.observed_at
 AND (NOT market_equity_quotes.is_final OR excluded.is_final);
-- Refresh existing investable equities only. Exchange VND must never alter cash VND.
INSERT INTO market_prices(ticker,trade_date,price,updated_at)
 SELECT q.ticker,q.trade_date,q.price,q.observed_at FROM incoming_quotes q
 JOIN assets a ON a.ticker=q.ticker AND a.asset_class IN ('STOCK','ETF')
 WHERE q.trade_date=(SELECT max(trade_date) FROM incoming_quotes)
 ON CONFLICT(ticker,trade_date) DO UPDATE SET price=excluded.price,updated_at=excluded.updated_at
 WHERE market_prices.updated_at<=excluded.updated_at;
COMMIT;
'''
    result = subprocess.run(['docker', 'exec', '-i', container, 'psql', '-X', '-U', 'postgres', '-d', database],
                            input=sql, text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError('Quote import failed: ' + result.stderr[-1500:])
    return result.stdout.strip()


def run(output, container, database):
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    with (output / '.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        now, receipts = datetime.now(ZONE), []
        members = catalogue(fetch('stocks', 'status:listed', receipts), now.date())
        if len(members) < 1000:
            raise ValueError('Incomplete all-exchange catalogue')
        days = [now.date() - timedelta(days=i) for i in range(8) if (now.date() - timedelta(days=i)).weekday() < 5]
        by_key, rejected = {}, []
        with ThreadPoolExecutor(max_workers=3) as pool:
            batches = pool.map(lambda day: fetch('stock_prices', 'date:' + day.isoformat(), receipts), days)
            for batch in batches:
                for raw in batch:
                    try:
                        row = normalize(raw, members, now)
                        if row:
                            key = row[:2]
                            if key in by_key and by_key[key] != row:
                                raise ValueError('Conflicting duplicate quote')
                            by_key[key] = row
                    except (ValueError, KeyError, TypeError) as error:
                        rejected.append(dict(ticker=raw.get('code'), reason=str(error)))
        observed = {r[0] for r in by_key.values()}
        missing = sorted(members.keys() - observed)
        # Suspended/illiquid symbols can legitimately have an older last observation.
        def last_quote(code):
            try:
                raw = fetch('stock_prices', 'code:' + code + '~date:lte:' + now.date().isoformat(), receipts, 'date:desc', limit=1)
                return code, normalize(raw[0], members, now) if raw else None, None
            except Exception as error:
                return code, None, str(error)
        # Bound history for stale symbols to one row, rather than fetching decades.
        if missing:
            with ThreadPoolExecutor(max_workers=3) as pool:
                for code, row, error in pool.map(last_quote, missing):
                    if row:
                        by_key[row[:2]] = row
                    elif error:
                        rejected.append(dict(ticker=code, reason=error))
        observed = {r[0] for r in by_key.values()}
        if len(observed) < len(members) * .9:
            raise ValueError('Provider returned less than 90% of listed symbols; preserve previous quotes')
        report = dict(state='COLLECTED', collected_at=now.isoformat(), provider='VNDIRECT', price_unit='VND',
                      listed_symbols=len(members), observed_symbols=len(observed), rows=len(by_key),
                      latest_session=max(r[1] for r in by_key.values()),
                      current_session_symbols=len({r[0] for r in by_key.values() if r[1] == now.date().isoformat()}),
                      missing_symbols=sorted(members.keys() - observed), rejected=rejected, sources=receipts)
        if container:
            report['import'] = import_quotes(members, sorted(by_key.values()), container, database)
            report['state'] = 'COMPLETE' if not rejected else 'PARTIAL'
        snapshot = dict(catalogue=list(members.values()), quotes=[list(map(str, r)) for r in sorted(by_key.values())], report=report)
        for name, raw in [('snapshot.json.gz', gzip.compress(json.dumps(snapshot, ensure_ascii=False).encode(), mtime=0)),
                          ('latest.json', (json.dumps(report, ensure_ascii=False, indent=2) + '\n').encode())]:
            temporary = output / (name + '.tmp')
            temporary.write_bytes(raw)
            temporary.replace(output / name)
        print(json.dumps({k: v for k, v in report.items() if k not in {'sources', 'import'}}, ensure_ascii=False), flush=True)
        if rejected:
            raise RuntimeError('Some provider quotes were rejected; see latest.json')
        return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', default=str(ROOT / 'ml/data/live/all-stock-prices'))
    parser.add_argument('--container')
    parser.add_argument('--database', default='equifolio')
    args = parser.parse_args()
    run(args.output, args.container, args.database)
