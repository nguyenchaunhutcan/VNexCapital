"""Publish immutable, same-session stock feature batches for the original 61F graph.

Runs the pinned original panel builder against the reviewed live source cache.
Only named input features and contemporaneous liquidity leave the data worker;
future labels and execution returns never enter a serving snapshot.
"""
import argparse
from datetime import date
import fcntl
import hashlib
import json
import math
from pathlib import Path
import tempfile

from refresh_vnindex_ultra import (ROOT, SUPER, TEAM, atomic, completed_session,
                                    load_module, save_json, sha)

CONTEXT = ['stocks_above_ma20', 'cs_mcclellan_osc', 'shock_downside_energy_share20',
           'ext_vix_log_level', 'ext_us10y_level', 'ext_vnd_price_to_book', 'ext_usdvnd_ret20']


def publish(cache, ultra_features, output, contract_path, end=None):
    import numpy as np
    import pandas as pd
    end = end or completed_session()
    if end > completed_session():
        raise ValueError('Cannot publish an unfinished trading session')
    output.mkdir(parents=True, exist_ok=True)
    target = output / (end.isoformat() + '.json')
    with (output / '.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        contract = json.loads(contract_path.read_text())
        source_path = ultra_features / (end.isoformat() + '.json')
        if not source_path.exists():
            print(json.dumps(dict(state='WAITING_FOR_VNINDEX_FEATURES', session=end.isoformat())), flush=True)
            return
        source = json.loads(source_path.read_text())
        if source['session'] != end.isoformat():
            raise ValueError('VNINDEX source session mismatch')
        if target.exists():
            old = json.loads(target.read_text())
            if old['model_sha256'] != contract['model_sha256'] or old['feature_schema_sha256'] != contract['feature_schema_sha256']:
                raise ValueError('Use a new stock feature directory when changing the model')
            print(f'Stock feature session {end} already published', flush=True)
            return old
        values = source['features']
        if any(values.get(name) is None or not math.isfinite(values[name]) for name in CONTEXT):
            raise ValueError('Missing contemporaneous market context')
        with (cache / '.lock').open('a') as market_lock:
            fcntl.flock(market_lock, fcntl.LOCK_SH)
            work = cache / 'current'
            with tempfile.TemporaryDirectory(prefix='stock-panel-', dir=cache) as temporary:
                builder = load_module('pinned_stock_alpha_panel', ROOT / 'ml/upstream/stock_coupled/build_individual_stock_alpha_panel.py')
                builder.TEAM_DATA = work / TEAM
                builder.SUPER_DIR = work / SUPER
                builder.OUT_DIR = Path(temporary)
                builder.main()
                schema = json.loads((builder.OUT_DIR / 'stock_feature_schema.json').read_text())
                if schema['all_features'] != contract['features']:
                    raise ValueError('Original 61-feature order differs from the model contract')
                panel = pd.read_parquet(builder.OUT_DIR / 'stock_alpha_panel.parquet')
                current = panel[panel.Date.eq(pd.Timestamp(end))].copy()
                # Anchor context to the immutable input used by the market ledger,
                # rather than retrospectively enriched raw valuation observations.
                for name in CONTEXT:
                    current['ctx_' + name] = values[name]
                if not set(current.ticker) <= set(contract['universe']) or current.ticker.duplicated().any():
                    raise ValueError('Stock cross-sectional universe mismatch')
                rows = []
                for _, row in current.sort_values('ticker').iterrows():
                    features = row[contract['features']].to_numpy(dtype=np.float32)
                    liquidity = float(row['median_dvol20'])
                    if not np.isfinite(features).all() or not math.isfinite(liquidity) or liquidity <= 0:
                        continue
                    rows.append(dict(ticker=row.ticker, features=features.tolist(), median_dvol20=liquidity))
                if len(rows) < 30:
                    raise ValueError('Insufficient cross-sectional stock coverage')
                receipt = dict(schema='equifolio.stock-coupled-features/v1', session=end.isoformat(),
                    previous_market_session=source['previous_market_session'],
                    source_commit=contract['source_commit'], model_sha256=contract['model_sha256'],
                    feature_schema_sha256=contract['feature_schema_sha256'],
                    source_vnindex_feature_sha256=sha(source_path.read_bytes()),
                    source_dataset_sha256=sha((work / SUPER / 'super_dataset.parquet').read_bytes()),
                    universe_count=len(contract['universe']), eligible_count=len(rows),
                    excluded_tickers=sorted(set(contract['universe']) - {r['ticker'] for r in rows}), stocks=rows)
        raw = (json.dumps(receipt, ensure_ascii=False, allow_nan=False, separators=(',', ':')) + '\n').encode()
        # A new immutable batch is published atomically only after every row passes validation.
        atomic(target, raw)
        save_json(output / 'latest.json', {k: v for k, v in receipt.items() if k != 'stocks'})
        print(f'Published {len(rows)}/{len(contract["universe"])} eligible stocks, 61 inputs, session {end}', flush=True)
        return receipt


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=ROOT / 'ml/data/live/vnindex-ultra-refresh')
    parser.add_argument('--ultra-features', type=Path, default=ROOT / 'ml/data/live/vnindex-ultra-features')
    parser.add_argument('--output', type=Path, default=ROOT / 'ml/data/live/stock-coupled-features')
    parser.add_argument('--contract', type=Path, default=ROOT / 'backend/src/main/resources/models/stock-coupled/contract.json')
    parser.add_argument('--end', type=date.fromisoformat)
    args = parser.parse_args()
    publish(args.cache, args.ultra_features, args.output, args.contract, args.end)
