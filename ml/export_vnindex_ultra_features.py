"""Export causal 267-column pipeline rows to atomic per-session Java inputs.

Input must be the actual super_dataset.parquet produced by the original feature
pipeline, after source data is refreshed. This command does not collect prices,
invent missing columns, or train a model. Requires pandas and a parquet engine.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import tempfile


def write_session(row, session, previous, names, schema_hash, output, source_sha):
    values = {}
    for name in names:
        value = row[name]
        if value is None or math.isnan(float(value)):
            values[name] = None
        elif not math.isfinite(float(value)):
            raise ValueError(f"Infinite feature: {name} at {session}")
        else:
            values[name] = float(value)
    if all(v is None for v in values.values()):
        raise ValueError(f"All features missing at {session}")
    sigma20 = float(row["horizon_sigma"])
    if not math.isfinite(sigma20) or sigma20 <= 0:
        raise ValueError(f"Invalid trailing T20 sigma at {session}")
    payload = {
        "schema": "equifolio.vnindex-ultra-features/v1",
        "asset": "VNINDEX",
        "session": session,
        "previous_market_session": previous,
        "feature_schema_sha256": schema_hash,
        "daily_sigma": sigma20 / math.sqrt(20),
        "source_dataset_sha256": source_sha,
        "features": values,
    }
    target = output / f"{session}.json"
    # Published files are immutable: changes need an explicit replay/import policy.
    data = (json.dumps(payload, sort_keys=True, allow_nan=False, separators=(",", ":")) + "\n").encode()
    if target.exists():
        if target.read_bytes() != data:
            # A growing parquet changes its digest without changing a historical row.
            old = json.loads(target.read_bytes())
            old.pop("source_dataset_sha256", None)
            current = dict(payload)
            current.pop("source_dataset_sha256")
            if old != current:
                raise ValueError(f"Feature revision at {session}; use a separate replay directory")
        return
    handle, temp = tempfile.mkstemp(prefix=".ultra-", dir=output)
    try:
        os.fchmod(handle, 0o644)  # Backend may run under a different container UID.
        with os.fdopen(handle, "wb") as stream:
            stream.write(data)
        try:
            os.link(temp, target)
        except FileExistsError:
            old = json.loads(target.read_bytes())
            old.pop("source_dataset_sha256", None)
            current = dict(payload)
            current.pop("source_dataset_sha256")
            if old != current:
                raise ValueError(f"Concurrent feature revision at {session}")
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


def export(dataset: Path, contract: Path, output: Path, start=None, end=None):
    import pandas as pd

    meta = json.loads(contract.read_text())
    names = meta["features"]
    schema_hash = hashlib.sha256(("\n".join(names) + "\n").encode()).hexdigest()
    if len(names) != 267 or meta["feature_schema_sha256"] != schema_hash:
        raise ValueError("Invalid 267-feature contract")
    start = start or meta["asof_date"]
    frame = pd.read_parquet(dataset)
    if "Date" in frame.columns:
        frame = frame.set_index("Date")
    frame.index = pd.DatetimeIndex(frame.index)
    if frame.index.hasnans or frame.index.has_duplicates or not frame.index.is_monotonic_increasing:
        raise ValueError("Dataset must have unique chronological trading sessions")
    missing = set(names + ["horizon_sigma"]) - set(frame.columns)
    if missing:
        raise ValueError(f"Dataset missing required columns: {sorted(missing)}")
    dates = frame.index.strftime("%Y-%m-%d").tolist()
    if end not in dates:
        raise ValueError(f"Requested completed session {end} is absent; latest dataset session is {dates[-1] if dates else 'none'}")
    if start > end:
        raise ValueError("Export start must not be after its end")
    source_sha = hashlib.sha256(dataset.read_bytes()).hexdigest()
    output.mkdir(parents=True, exist_ok=True)
    count = 0
    for i in range(1, len(frame)):
        day = dates[i]
        if (start and day < start) or (end and day > end):
            continue
        write_session(frame.iloc[i], day, dates[i-1], names, schema_hash, output, source_sha)
        count += 1
    print(f"Exported {count} sessions into {output}; no future targets exported")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--contract", type=Path, default=Path(__file__).resolve().parents[1] / "backend/src/main/resources/models/vnindex-ultra/t20.json")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--start", help="First completed trading session, YYYY-MM-DD")
    parser.add_argument("--end", required=True, help="Last completed trading session, YYYY-MM-DD")
    args = parser.parse_args()
    export(args.dataset, args.contract, args.output, args.start, args.end)
