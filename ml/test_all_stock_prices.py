import io
import json
import unittest
from datetime import datetime
from decimal import Decimal
from unittest.mock import patch
from sync_all_stock_prices import ZONE, catalogue, fetch, normalize


class AllStockPricesTest(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 11, 12, 10, 30, tzinfo=ZONE)
        self.members = {'VND': ('VND', 'VNDIRECT', 'HNX', 'STOCK')}
        self.quote = dict(code='VND', floor='HNX', type='STOCK', date='2026-11-12', time='10:20:00',
                          open=20, high=21, low=19, close=20.5, basicPrice=20, nmVolume=12345, adClose=1)

    def test_raw_vnd_price_not_adjusted_price_or_cash(self):
        row = normalize(self.quote, self.members, self.now)
        self.assertEqual(row[2], Decimal(20500))
        self.assertEqual(row[3], Decimal(20000))
        self.assertFalse(row[-1])
        self.assertTrue(normalize(self.quote, self.members, self.now.replace(hour=16))[-1])

    def test_future_invalid_bounds_and_identity_are_rejected(self):
        for change in [dict(time='11:00:00'), dict(date='2026-11-13'), dict(high=18), dict(close='NaN'), dict(floor='HOSE')]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                normalize(self.quote | change, self.members, self.now)

    def test_all_exchanges_only_listed_stocks_and_funds(self):
        base = dict(status='listed', type='STOCK', floor='HOSE', listedDate='2020-01-01')
        rows = [base | dict(code='AAA'), base | dict(code='BBB', floor='UPCOM'),
                base | dict(code='FFF', type='ETF', floor='HNX'),
                base | dict(code='CCC', type='COVERED_WARRANT'), base | dict(code='DDD', status='delisted'),
                base | dict(code='EEE', listedDate='2027-01-01')]
        self.assertEqual(set(catalogue(rows, self.now.date())), {'AAA', 'BBB', 'FFF'})

    def test_paginated_response_may_omit_total_after_first_page(self):
        pages = [{'totalElements': 2, 'data': [{'code': 'AAA'}]}, {'data': [{'code': 'BBB'}]}]
        with patch('urllib.request.urlopen', side_effect=[io.BytesIO(json.dumps(p).encode()) for p in pages]):
            self.assertEqual(len(fetch('stocks', 'status:listed', [])), 2)

    def test_last_quote_request_is_bounded_to_one_row(self):
        page = {'totalElements': 8000, 'data': [self.quote]}
        with patch('urllib.request.urlopen', return_value=io.BytesIO(json.dumps(page).encode())) as request:
            self.assertEqual(len(fetch('stock_prices', 'code:VND', [], 'date:desc', limit=1)), 1)
            self.assertEqual(request.call_count, 1)
            self.assertIn('size=1', request.call_args.args[0].full_url)


if __name__ == '__main__':
    unittest.main()
