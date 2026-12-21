"""Verify packaged original ONNX graphs against committed Python references.

Run with numpy==1.26.4 and onnxruntime==1.17.1 (the Java runtime version).
This verifies inference compatibility, not out-of-sample predictive accuracy.
"""
from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path

import numpy as np
import onnxruntime as ort

ROOT = Path(__file__).resolve().parents[1]


def verify():
    folder = ROOT / "backend/src/main/resources/models/vnindex-ultra"
    reference = json.loads((ROOT / "backend/src/test/resources/models/ultra_reference.json").read_text())
    manifest = json.loads((folder / "checksums.json").read_text())
    for name, expected in manifest.items():
        assert hashlib.sha256((folder / name).read_bytes()).hexdigest() == expected, name
    for horizon in (20, 60, 120):
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        options.inter_op_num_threads = 1
        session = ort.InferenceSession(str(folder / f"t{horizon}.onnx"), sess_options=options)
        state = np.full((1, 3), 1 / 3, dtype=np.float64)
        for i, row in enumerate(reference["rows"]):
            values = [float("nan") if x is None else x for x in row["features"]]
            output = dict(zip([x.name for x in session.get_outputs()], session.run(None, {
                "features": np.array([values], dtype=np.float64),
                "horizon_sigma": np.array([row["daily_sigma"] * math.sqrt(horizon)], dtype=np.float64),
                "previous_ema": state,
                "contiguous": np.array(i > 0),
            })))
            expected = reference["predictions"][str(horizon)][i]
            for key in ("class_scores", "ema", "raw_scores"):
                np.testing.assert_allclose(output[key][0], expected[key], rtol=0, atol=1e-9)
                np.testing.assert_allclose(output[key][0].sum(), 1, rtol=0, atol=1e-9)
            state = output["ema"]
        print(f"T+{horizon}: checksum + 3 sequential sessions PASS")


if __name__ == "__main__":
    verify()
