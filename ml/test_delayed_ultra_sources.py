import csv
from datetime import date
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from refresh_vnindex_ultra import RATIOS, export_unpublished, merge_available_capital, merge_complete_valuations, require_recent_ratio


class DelayedUltraSourcesTest(unittest.TestCase):
    def test_partial_newer_valuation_cannot_hide_last_complete_snapshot(self):
        fields = ['Date'] + ['vnd_' + code.lower() for code in RATIOS]
        full = dict.fromkeys(fields, 10); full['Date'] = '2026-11-11'
        partial = dict.fromkeys(fields, ''); partial.update(Date='2026-11-12', vnd_nmvalue_avg_cr_1m=20)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'ratios.csv'
            with path.open('w') as stream:
                writer = csv.DictWriter(stream, fieldnames=fields); writer.writeheader(); writer.writerows([full, partial])
            latest = merge_complete_valuations(path, [full, partial], date(2026, 11, 12))
            self.assertEqual('2026-11-11', latest)
            with path.open(encoding='utf-8-sig') as stream:
                rows = list(csv.DictReader(stream))
            self.assertEqual(['2026-11-11'], [r['Date'] for r in rows])
            # Once the delayed actual snapshot arrives, the next session can use it.
            late = full | {'Date': '2026-11-12'}
            self.assertEqual('2026-11-12', merge_complete_valuations(path, [late], date(2026, 11, 13)))

    def test_valuation_uses_original_backward_seven_day_tolerance(self):
        self.assertEqual('2026-11-11', require_recent_ratio({'2026-11-11': 10}, date(2026, 11, 12)))
        self.assertEqual('2026-11-05', require_recent_ratio({'2026-11-05': 10}, date(2026, 11, 12)))
        for values in ({}, {'2026-11-04': 10}, {'2026-11-13': 10}):
            with self.assertRaises(ValueError):
                require_recent_ratio(values, date(2026, 11, 12))

    def test_late_capital_enriches_future_lags_without_revising_prices_or_frozen_prefix(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'AAA.csv'
            path.write_text('Date,Close,MarketCapVND,ListingExchange,VNINDEXCapSharePct\n'
                            '2026-10-28,10,,HOSE,\n2026-11-11,11,110,HOSE,11\n2026-11-12,12,,HOSE,\n')
            merge_available_capital(path, {'2026-10-28': 999, '2026-11-11': 999, '2026-11-12': 120},
                                    {'2026-10-28': 1000, '2026-11-11': 1000, '2026-11-12': 1000})
            with path.open(encoding='utf-8-sig') as stream:
                rows = list(csv.DictReader(stream))
            self.assertEqual(['10', '11', '12'], [r['Close'] for r in rows])
            self.assertEqual('', rows[0]['MarketCapVND'])
            self.assertEqual('110', rows[1]['MarketCapVND'])
            self.assertEqual('120', rows[2]['MarketCapVND'])
            self.assertEqual('12.0', rows[2]['VNINDEXCapSharePct'])

    def test_late_inputs_never_reexport_an_existing_forecast_session(self):
        with tempfile.TemporaryDirectory() as directory:
            features = Path(directory)
            frozen = b'{"features":{"missing_cap":null}}'
            (features / '2026-11-12.json').write_bytes(frozen)
            with patch('export_vnindex_ultra_features.export') as exporter:
                export_unpublished(Path('dataset'), Path('contract'), features,
                                   ['2026-11-12', '2026-11-13', '2026-11-16'], date(2026, 11, 13))
                self.assertEqual(exporter.call_count, 1)
                self.assertEqual(exporter.call_args.kwargs, dict(start='2026-11-13', end='2026-11-13'))
            self.assertEqual(frozen, (features / '2026-11-12.json').read_bytes())


if __name__ == '__main__':
    unittest.main()
