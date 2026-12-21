"""Refresh real DNSE ETF candles independently of the VN100 membership archive.

Only public market observations are imported. No account, trade or model is changed.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, time, timedelta
import fcntl
import gzip
import json
from pathlib import Path
import urllib.parse

from sync_vn100_data import ROOT, ZONE, download, normalize, write_csv, atomic, save, digest, import_market

ETF_SYMBOLS = ('E1VFVN30', 'FUEVFVND', 'FUEVN100')
DEFAULT_OUTPUT = ROOT / 'ml/data/live/etf-candles'


def collect(symbol, end):
    if symbol not in ETF_SYMBOLS:
        raise ValueError('Unsupported ETF symbol')
    start = end - timedelta(days=1300)
    params = {
        'symbol': symbol, 'resolution': '1D',
        'from': int(datetime.combine(start, time.min, tzinfo=ZONE).timestamp()),
        'to': int(datetime.combine(end + timedelta(days=1), time.min, tzinfo=ZONE).timestamp()) - 1,
    }
    url = 'https://services.entrade.com.vn/chart-api/v2/ohlcs/stock?' + urllib.parse.urlencode(params)
    raw = download(url)
    rows, rejected, audit = normalize(json.loads(raw), symbol, start.isoformat(), end.isoformat(), 'dnse')
    return dict(symbol=symbol, raw=raw, rows=rows, rejected=rejected, audit=audit, source_url=url)


def run(output=DEFAULT_OUTPUT, container='equifolio-postgres', database='equifolio', symbols=ETF_SYMBOLS, as_of=None):
    symbols = tuple(dict.fromkeys(symbols))
    if not symbols or not set(symbols).issubset(ETF_SYMBOLS):
        raise ValueError('Only supported ETFs may be synchronized')
    today = datetime.now(ZONE).date()
    end = datetime.strptime(as_of, '%Y-%m-%d').date() if as_of else today
    if end > today:
        raise ValueError('Future date is not allowed')
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    with (output / '.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        manifest = dict(provider='DNSE', price_unit='VND', requested_end=end.isoformat(), symbols={}, errors={})
        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = {symbol: pool.submit(collect, symbol, end) for symbol in symbols}
            for symbol, job in jobs.items():
                try:
                    result = job.result()
                    folder = output / 'symbols' / symbol
                    folder.mkdir(parents=True, exist_ok=True)
                    atomic(folder / 'dnse.json.gz', gzip.compress(result['raw'], mtime=0))
                    write_csv(folder / 'dnse.csv.gz', result['rows'])
                    save(folder / 'audit.json', dict(**result['audit'], source_url=result['source_url'], rejected=result['rejected']))
                    # Existing importer validates identifiers and uses a transaction with OHLCV upserts.
                    receipt = import_market(output, [symbol], container, database)
                    manifest['symbols'][symbol] = dict(
                        latest_session=result['rows'][-1][0], imported_rows=min(800, len(result['rows'])),
                        source_url=result['source_url'], sha256=digest(folder / 'dnse.csv.gz'), receipt=receipt,
                    )
                    print(symbol, manifest['symbols'][symbol]['imported_rows'], result['rows'][-1][0], flush=True)
                except Exception as error:
                    manifest['errors'][symbol] = type(error).__name__ + ': ' + str(error)
                    print(symbol, 'FAILED', manifest['errors'][symbol], flush=True)
        manifest['updated_at'] = datetime.now(ZONE).isoformat()
        save(output / 'manifest.json', manifest)
        if manifest['errors']:
            raise RuntimeError('ETF candle refresh failed: ' + ', '.join(manifest['errors']))
        return manifest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument('--container', default='equifolio-postgres')
    parser.add_argument('--database', default='equifolio')
    parser.add_argument('--only', nargs='+', choices=ETF_SYMBOLS, default=ETF_SYMBOLS)
    parser.add_argument('--as-of')
    args = parser.parse_args()
    run(args.output, args.container, args.database, args.only, args.as_of)
