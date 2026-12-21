"""Package the original 267-feature ONNX graphs from a reviewed Git revision.

No training, weight conversion, or replacement with the 16/45-feature models.
Fetch the CT250H repository before running this script. Only the Python standard
library is needed. The application can opt in with REGIME_ULTRA_ENABLED=true.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import subprocess

SOURCE_COMMIT = "4ef6118b041a36c27e56f94861d49b57e2d038d2"
ROOT = Path(__file__).resolve().parents[1]


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def package(revision: str, output: Path) -> None:
    commit = subprocess.check_output(
        ["git", "rev-parse", "--verify", "--end-of-options", revision + "^{commit}"], cwd=ROOT
    ).decode().strip()

    def read(path: str) -> bytes:
        return subprocess.check_output(["git", "show", f"{commit}:{path}"], cwd=ROOT)

    base = "ml/deployment/vnindex_multihorizon_20261111"
    t20 = json.loads(read(f"{base}/models/T20/contract.json"))
    groups = json.loads(read("ml/data/super_vnindex_2006_2026/feature_groups.json"))
    names = list(dict.fromkeys(name for group in (
        "D0", "D1", "D2", "D3_shock_cross", "D4_omnibus", "D5_curated", "D6_ultra"
    ) for name in groups[group]))
    if len(names) != 267 or names != t20["inputs"]["features"]["order"]:
        raise ValueError("Feature order differs between the exporter and T20 contract")
    schema_hash = digest(("\n".join(names) + "\n").encode())
    files = {}
    provenance = {
        "repository": "https://github.com/Hungcb123/CT250H_NienLuanChuyenNganh",
        "commit": commit,
        "feature_schema_sha256": schema_hash,
        "feature_pipeline": "ml/build_vnindex_super_dataset.py",
        "feature_pipeline_sha256": digest(read("ml/build_vnindex_super_dataset.py")),
        "evaluation_status": "EXACT_EXPORTED_GRAPHS_NOT_REVALIDATED_OUT_OF_SAMPLE",
        "notes": "The historical champion F1 scores do not establish the accuracy of these exported graphs.",
        "artifacts": {},
    }
    for horizon in (20, 60, 120):
        source = (
            "ml/artifacts/vnindex_ultra_v3_onnx_20261108_deploy/model.onnx"
            if horizon == 20 else
            f"ml/artifacts/vnindex_t60_t120_onnx_20261111_deploy/model_t{horizon}.onnx"
        )
        model = read(source)
        contract_source = ("ml/artifacts/vnindex_ultra_v3_onnx_20261108_deploy/contract.json"
                           if horizon == 20 else
                           f"ml/artifacts/vnindex_t60_t120_onnx_20261111_deploy/contract_t{horizon}.json")
        source_contract_bytes = read(contract_source)
        source_contract = json.loads(source_contract_bytes)
        source_names = (source_contract["inputs"]["features"]["order"] if horizon == 20
                        else source_contract["features"])
        if digest(model) != source_contract["model_sha256"] or source_names != names:
            raise ValueError(f"T{horizon} artifact differs from its committed contract")
        files[f"source-t{horizon}.json"] = source_contract_bytes
        contract = {
            "schema": "equifolio.vnindex-ultra-267/v1",
            "horizon_sessions": horizon,
            "features": names,
            "feature_schema_sha256": schema_hash,
            "model_sha256": digest(model),
            "asof_date": source_contract["asof_date"],
            "class_order": ["bear", "sideway", "bull"],
            "class_scores_are_probabilities": False,
            "evaluation_status": provenance["evaluation_status"],
            "metadata_origin": contract_source,
            "source_commit": commit,
            "source_artifact": source,
        }
        files[f"t{horizon}.onnx"] = model
        files[f"t{horizon}.json"] = (json.dumps(contract, indent=2) + "\n").encode()
        provenance["artifacts"][str(horizon)] = {
            "path": source, "sha256": digest(model),
            "contract_path": contract_source, "contract_sha256": digest(source_contract_bytes),
        }
    files["provenance.json"] = (json.dumps(provenance, indent=2) + "\n").encode()
    files["checksums.json"] = (json.dumps({n: digest(b) for n, b in files.items()}, indent=2) + "\n").encode()
    output.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        (output / name).write_bytes(data)
    print(f"Packaged original T20/T60/T120 graphs from {commit} into {output}")
    print(f"267-feature schema SHA256: {schema_hash}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", default=SOURCE_COMMIT)
    parser.add_argument("--output", type=Path, default=ROOT / "backend/src/main/resources/models/vnindex-ultra")
    args = parser.parse_args()
    package(args.revision, args.output)
