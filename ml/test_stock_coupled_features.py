from datetime import date
import json
from pathlib import Path
from types import SimpleNamespace
import tempfile
import unittest
from unittest.mock import patch
import pandas as pd
from export_stock_coupled_features import CONTEXT,publish
from refresh_vnindex_ultra import ROOT,SUPER


class StockCoupledFeatureTest(unittest.TestCase):
    def test_serving_batch_excludes_future_labels_and_publishes_once(self):
        contract_path=ROOT/'backend/src/main/resources/models/stock-coupled/contract.json'
        contract=json.loads(contract_path.read_text());end=date(2026,11,12)
        with tempfile.TemporaryDirectory() as directory:
            base=Path(directory);cache=base/'cache';ultra=base/'ultra';output=base/'stocks'
            (cache/'current'/SUPER).mkdir(parents=True);ultra.mkdir()
            (cache/'current'/SUPER/'super_dataset.parquet').write_bytes(b'input-dataset')
            (ultra/'2026-11-12.json').write_text(json.dumps(dict(session='2026-11-12',previous_market_session='2026-11-11',features={n:.2 for n in CONTEXT})))
            builder=SimpleNamespace()
            def main():
                rows=[]
                for ticker in contract['universe'][:30]:
                    row={name:.1 for name in contract['features']}
                    row.update(Date=pd.Timestamp(end),ticker=ticker,median_dvol20=6e9,target_up20=1,exec_ret20_oo=999)
                    rows.append(row)
                pd.DataFrame(rows).to_parquet(builder.OUT_DIR/'stock_alpha_panel.parquet')
                (builder.OUT_DIR/'stock_feature_schema.json').write_text(json.dumps(dict(all_features=contract['features'])))
            builder.main=main
            with patch('export_stock_coupled_features.load_module',return_value=builder):
                result=publish(cache,ultra,output,contract_path,end)
            self.assertEqual(result['eligible_count'],30)
            self.assertEqual(set(result['stocks'][0]),{'ticker','features','median_dvol20'})
            self.assertEqual(len(result['stocks'][0]['features']),61)
            raw=(output/'2026-11-12.json').read_bytes()
            with patch('export_stock_coupled_features.load_module',side_effect=AssertionError('must not rebuild')):
                publish(cache,ultra,output,contract_path,end)
            self.assertEqual(raw,(output/'2026-11-12.json').read_bytes())

    def test_missing_market_session_waits_without_inventing_a_stock_batch(self):
        with tempfile.TemporaryDirectory() as directory:
            base=Path(directory)
            result=publish(base,base/'missing',base/'output',ROOT/'backend/src/main/resources/models/stock-coupled/contract.json',date(2026,11,12))
            self.assertIsNone(result);self.assertFalse((base/'output/2026-11-12.json').exists())


if __name__=='__main__':unittest.main()
