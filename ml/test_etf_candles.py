import json
import tempfile
import unittest
from datetime import date, datetime, time
from pathlib import Path
from unittest.mock import patch

import sync_etf_candles as sync
from sync_vn100_data import read_csv


def fixture():
    return json.dumps(dict(
        t=[int(datetime.combine(date(2026, 11, 6), time.min, tzinfo=sync.ZONE).timestamp())],
        o=[33.29], h=[33.47], l=[32.89], c=[33.47], v=[546300],
    )).encode()


class EtfCandlesTest(unittest.TestCase):
    def test_uses_stock_ohlcv_and_converts_every_price_to_vnd(self):
        with patch.object(sync, 'download', return_value=fixture()) as download:
            value = sync.collect('E1VFVN30', date(2026, 11, 8))
        self.assertIn('/ohlcs/stock?', download.call_args.args[0])
        self.assertIn('symbol=E1VFVN30', download.call_args.args[0])
        row = value['rows'][0]
        self.assertEqual(row[0], '2026-11-06')
        for actual, expected in zip(row[1:], [33290, 33470, 32890, 33470, 546300]):
            self.assertAlmostEqual(actual, expected)

    def test_rejects_arbitrary_tickers_and_future_dates_before_any_network_or_import(self):
        with tempfile.TemporaryDirectory() as output, patch.object(sync, 'download') as download, patch.object(sync, 'import_market') as importer:
            for symbols in [[], ['VN30'], ['VND'], ['../FPT']]:
                with self.assertRaises(ValueError):
                    sync.run(output, symbols=symbols)
            with self.assertRaises(ValueError):
                sync.run(output, as_of='2999-01-01')
            download.assert_not_called()
            importer.assert_not_called()

    def test_archives_and_imports_all_three_etfs(self):
        with tempfile.TemporaryDirectory() as output, patch.object(sync, 'download', return_value=fixture()), patch.object(sync, 'import_market', return_value='COMMIT') as importer:
            result = sync.run(output, as_of='2026-11-08')
            self.assertEqual(set(result['symbols']), set(sync.ETF_SYMBOLS))
            self.assertEqual(importer.call_count, 3)
            for symbol in sync.ETF_SYMBOLS:
                row = read_csv(Path(output) / 'symbols' / symbol / 'dnse.csv.gz')[0]
                self.assertAlmostEqual(row[1], 33290)
                self.assertEqual(result['symbols'][symbol]['latest_session'], '2026-11-06')
            self.assertFalse(result['errors'])

    def test_one_source_failure_does_not_discard_successful_other_etfs(self):
        original = sync.collect
        def collect(symbol, end):
            if symbol == 'FUEVN100':
                raise RuntimeError('provider offline')
            return original(symbol, end)
        with tempfile.TemporaryDirectory() as output, patch.object(sync, 'collect', side_effect=collect), patch.object(sync, 'download', return_value=fixture()), patch.object(sync, 'import_market', return_value='COMMIT') as importer:
            with self.assertRaisesRegex(RuntimeError, 'FUEVN100'):
                sync.run(output, as_of='2026-11-08')
            self.assertEqual(importer.call_count, 2)
            manifest = json.loads((Path(output) / 'manifest.json').read_text())
            self.assertEqual(set(manifest['symbols']), {'E1VFVN30', 'FUEVFVND'})
            self.assertEqual(set(manifest['errors']), {'FUEVN100'})

    def test_invalid_candle_is_not_imported_or_replaced_with_synthetic_ohlc(self):
        raw = json.loads(fixture())
        raw['h'] = [30]
        with tempfile.TemporaryDirectory() as output, patch.object(sync, 'download', return_value=json.dumps(raw).encode()), patch.object(sync, 'import_market') as importer:
            with self.assertRaises(RuntimeError):
                sync.run(output, symbols=['E1VFVN30'], as_of='2026-11-08')
            importer.assert_not_called()


if __name__ == '__main__':
    unittest.main()
