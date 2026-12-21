"""Check the parquet -> Java bridge using real committed 267-feature examples."""
import json
import math
from pathlib import Path
import tempfile
import unittest

import pandas as pd

from export_vnindex_ultra_features import export

ROOT = Path(__file__).resolve().parents[1]


class UltraFeatureExportTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.contract = ROOT / "backend/src/main/resources/models/vnindex-ultra/t20.json"
        self.meta = json.loads(self.contract.read_text())
        self.reference = json.loads((ROOT / "backend/src/test/resources/models/ultra_reference.json").read_text())
        self.frame = pd.DataFrame([
            dict(zip(self.meta["features"], row["features"])) | {
                "horizon_sigma": row["daily_sigma"] * math.sqrt(20),
                "label": 2,
                "future_log_return": 12345,
            }
            for row in self.reference["rows"]
        ], index=pd.to_datetime([r["session"] for r in self.reference["rows"]]))
        self.dataset = self.root / "dataset.parquet"
        self.output = self.root / "sessions"

    def test_real_features_sigma_units_no_targets_and_immutable_idempotency(self):
        self.frame.to_parquet(self.dataset)
        export(self.dataset, self.contract, self.output, end="2026-10-28")
        file = self.output / "2026-10-28.json"
        first = file.read_bytes()
        row = json.loads(first)
        self.assertEqual(set(row["features"]), set(self.meta["features"]))
        self.assertNotIn("future_log_return", row["features"])
        self.assertNotIn("label", row["features"])
        self.assertEqual(row["previous_market_session"], "2026-10-27")
        self.assertAlmostEqual(row["daily_sigma"], self.reference["rows"][-1]["daily_sigma"])
        for i, name in enumerate(self.meta["features"]):
            self.assertEqual(row["features"][name], self.reference["rows"][-1]["features"][i])
        # Dataset digest changes as more days arrive, but published rows stay identical.
        self.frame["unused_column"] = 100
        self.frame.to_parquet(self.dataset)
        export(self.dataset, self.contract, self.output, end="2026-10-28")
        self.assertEqual(first, file.read_bytes())
        self.frame.iloc[-1, 0] += .01
        self.frame.to_parquet(self.dataset)
        with self.assertRaisesRegex(ValueError, "revision"):
            export(self.dataset, self.contract, self.output, end="2026-10-28")
        self.assertEqual(first, file.read_bytes())

    def test_missing_columns_and_bad_dates_are_rejected(self):
        self.frame.drop(columns=self.meta["features"][0]).to_parquet(self.dataset)
        with self.assertRaisesRegex(ValueError, "missing required columns"):
            export(self.dataset, self.contract, self.output, end="2026-10-28")
        self.frame.iloc[::-1].to_parquet(self.dataset)
        with self.assertRaisesRegex(ValueError, "chronological"):
            export(self.dataset, self.contract, self.output, end="2026-10-28")

    def test_old_dataset_cannot_claim_a_new_session_and_published_files_are_readable(self):
        self.frame.to_parquet(self.dataset)
        with self.assertRaisesRegex(ValueError, "absent"):
            export(self.dataset, self.contract, self.output, end="2026-11-10")
        export(self.dataset, self.contract, self.output, end="2026-10-28")
        self.assertTrue((self.output / "2026-10-28.json").stat().st_mode & 0o004)


if __name__ == "__main__":
    unittest.main()
