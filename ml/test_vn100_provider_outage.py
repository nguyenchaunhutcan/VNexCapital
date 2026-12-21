import gzip
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from datetime import datetime
from sync_vn100_data import ZONE, collect_symbol, read_csv


class ComparisonProviderOutageTest(unittest.TestCase):
    def test_dnse_candles_survive_unavailable_advisory_source(self):
        payload = dict(t=[int(datetime(2026, 11, 11, tzinfo=ZONE).timestamp())], o=[20], h=[21], l=[19], c=[20.5], v=[100])
        for cached in (False, True):
            with self.subTest(cached=cached), tempfile.TemporaryDirectory() as temporary:
                output = Path(temporary)
                folder = output / 'symbols/FPT'
                if cached:
                    folder.mkdir(parents=True)
                    raw = json.dumps(dict(sym='FPT', index=False, bars=[['2026-11-10', 20000, 21000, 19000, 20000, 100]])).encode()
                    (folder / 'nmquan.json.gz').write_bytes(gzip.compress(raw))
                with patch('sync_vn100_data.download', side_effect=[RuntimeError('HTTP 403'), json.dumps(payload).encode()]):
                    result = collect_symbol('FPT', output, '2006-01-01', '2026-11-11', None, True)
                self.assertEqual(result['dnse_last'], '2026-11-11')
                self.assertEqual(read_csv(folder / 'dnse.csv.gz')[0][4], 20500)
                self.assertIn('403', result['primary_error'])
                self.assertEqual(result['last'], '2026-11-10' if cached else None)
                self.assertEqual((folder / 'nmquan.json.gz').exists(), cached)


if __name__ == '__main__':
    unittest.main()
