"""Source-boundary checks for the live refresh; all network data is mocked."""
import csv
from datetime import date, datetime
import io
import json
from pathlib import Path
import tempfile
import unittest
from zoneinfo import ZoneInfo

from refresh_vnindex_ultra import (Collector, TEAM, append_csv, completed_session,
                                   enforce_capital_cohort, unadjusted_exchange_quotes)


class UltraRefreshTest(unittest.TestCase):
    def test_completed_session_excludes_intraday_and_weekends(self):
        zone = ZoneInfo("Asia/Ho_Chi_Minh")
        self.assertEqual(date(2026, 11, 10), completed_session(datetime(2026, 11, 11, 12, tzinfo=zone)))
        self.assertEqual(date(2026, 11, 11), completed_session(datetime(2026, 11, 11, 16, tzinfo=zone)))
        self.assertEqual(date(2026, 11, 6), completed_session(datetime(2026, 11, 8, 20, tzinfo=zone)))

    def test_unadjusted_exchange_prices_preserve_frozen_currency_basis(self):
        raw = {"code": "ANV", "date": "2026-10-28", "open": 18.6, "high": 18.85,
               "low": 18.35, "close": 18.5, "adClose": 17.499, "nmVolume": 1262000}
        rows = unadjusted_exchange_quotes([raw], "ANV", "2026-10-28", "2026-11-10")
        self.assertEqual(18500, rows["2026-10-28"]["Close"])
        self.assertEqual(1262000, rows["2026-10-28"]["Volume"])
        with self.assertRaises(ValueError):
            unadjusted_exchange_quotes([raw], "VCB", "2026-10-28", "2026-11-10")

    def test_quote_parser_rejects_bad_bars_and_excludes_future_sessions(self):
        zone = ZoneInfo("Asia/Ho_Chi_Minh")
        stamps = [int(datetime(2026, 11, day, 9, tzinfo=zone).timestamp()) for day in [10, 11]]
        payload = {"t": stamps, "o": [10, 20], "h": [11, 21], "l": [9, 19], "c": [10.5, 20.5], "v": [100, 200]}
        with tempfile.TemporaryDirectory() as directory:
            collector = Collector(Path(directory), date(2026, 11, 10))
            collector.get = lambda url: payload
            rows = collector.quotes("AAA", date(2026, 11, 9), date(2026, 11, 10))
            self.assertEqual(["2026-11-10"], list(rows))
            self.assertEqual(10500, rows["2026-11-10"]["Close"])
            payload["h"][0] = 8
            with self.assertRaises(ValueError):
                collector.quotes("AAA", date(2026, 11, 9), date(2026, 11, 10))

    def test_capital_cohort_and_historical_prefix_stay_fixed(self):
        with tempfile.TemporaryDirectory() as directory:
            work = Path(directory)
            folder = work / TEAM / "prices"
            archive = work / TEAM / "archive/vnindex_capital"
            folder.mkdir(parents=True); archive.mkdir(parents=True)
            (archive / "AAA_exchange_price.json.gz").touch()
            text = "Date,Close,MarketCapVND,VNINDEXCapSharePct\n2026-10-28,10,1,2\n2026-10-29,11,3,4\n"
            for name in ["AAA", "BBB"]:
                (folder / (name + ".csv")).write_text(text)
            self.assertEqual({"AAA"}, enforce_capital_cohort(work))
            def read(name):
                return list(csv.DictReader((folder / (name + ".csv")).open(encoding="utf-8-sig")))
            self.assertEqual("3", read("AAA")[1]["MarketCapVND"])
            self.assertEqual("1", read("BBB")[0]["MarketCapVND"])
            self.assertEqual("", read("BBB")[1]["MarketCapVND"])
            append_csv(folder / "AAA.csv", [{"Date": "2026-10-28", "Close": 999}, {"Date": "2026-11-02", "Close": 12}])
            self.assertEqual("10", read("AAA")[0]["Close"])
            self.assertEqual("12", read("AAA")[-1]["Close"])


if __name__ == "__main__":
    unittest.main()
