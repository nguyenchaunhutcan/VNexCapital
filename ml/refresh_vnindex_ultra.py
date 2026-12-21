"""Refresh the original 267-feature pipeline using completed, attributable observations.

The reviewed seed stays immutable. New source rows and feature files are appended
in a separate live cache. No training or changes to packaged ONNX weights.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
from datetime import date, datetime, time, timedelta, timezone
import fcntl
import gzip
import hashlib
import importlib.util
import io
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading
import time as clock
from urllib.parse import urlencode
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

REVISION = "4ef6118b041a36c27e56f94861d49b57e2d038d2"
ROOT = Path(__file__).resolve().parents[1]
ZONE = ZoneInfo("Asia/Ho_Chi_Minh")
TEAM = "ml/data/team_vnindex_2006_20261029"
EXTERNAL = "ml/data/external_2006_2026"
SUPER = "ml/data/super_vnindex_2006_2026"
MACRO = {"SP500": "^GSPC", "VIX": "^VIX", "US10Y": "^TNX", "DXY": "DX-Y.NYB",
         "OIL": "CL=F", "GOLD": "GC=F", "EEM": "EEM", "USDVND": "VND=X"}
ASIAN = {"NIKKEI": "^N225", "HANGSENG": "^HSI", "KOSPI": "^KS11", "SHANGHAI": "000001.SS",
         "NASDAQ": "^IXIC", "COPPER": "HG=F", "US3M": "^IRX"}
RATIOS = ["PRICE_TO_EARNINGS", "PRICE_TO_BOOK", "DIVIDEND_YIELD", "PRICE_TO_SALES",
          "OVER_MA50D_PCT_CR", "OVER_MA200D_PCT_CR", "NMVALUE_AVG_CR_1M", "NMVALUE_AVG_CR_1Y"]


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def atomic(path, raw):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temporary = tempfile.mkstemp(prefix=".refresh-", dir=path.parent)
    try:
        os.fchmod(handle, 0o644)
        with os.fdopen(handle, "wb") as stream:
            stream.write(raw)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def save_json(path, value):
    atomic(path, (json.dumps(value, indent=2, ensure_ascii=False, allow_nan=False) + "\n").encode())


def bootstrap(cache):
    marker = cache / "seed/receipt.json"
    if marker.exists():
        if json.loads(marker.read_text())["source_commit"] != REVISION:
            raise ValueError("Seed revision mismatch")
        return
    paths = subprocess.check_output(["git", "ls-tree", "-r", "--name-only", REVISION, "--",
        TEAM + "/prices", TEAM + "/archive/vnindex_capital", EXTERNAL, SUPER,
        "ml/data/research/brokers_2010_20261001_reviewed/E1VFVN30.csv",
        "ml/data/research/market_indices_20261001_v3/VNMID.csv",
        "ml/data/research/market_indices_20261001_v3/VNSML.csv"], cwd=ROOT).decode().splitlines()
    selected = [p for p in paths if "/prices/" in p or p.endswith("_exchange_price.json.gz")
                or p.startswith(EXTERNAL + "/") or p.startswith(SUPER + "/") or "/research/" in p]
    hashes = {}
    for path in selected:
        raw = subprocess.check_output(["git", "show", REVISION + ":" + path], cwd=ROOT)
        target = cache / "seed" / path
        if target.exists() and target.read_bytes() != raw:
            raise ValueError("Partially bootstrapped seed differs: " + path)
        atomic(target, raw)
        hashes[path] = sha(raw)
    save_json(marker, {"source_commit": REVISION, "files": hashes})
    print(f"Bootstrapped {len(hashes)} immutable seed files", flush=True)


def completed_session(now=None):
    now = now or datetime.now(ZONE)
    day = now.astimezone(ZONE).date()
    if now.astimezone(ZONE).time() < time(15, 30):
        day -= timedelta(days=1)
    while day.weekday() >= 5:
        day -= timedelta(days=1)
    return day


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class Collector:
    def __init__(self, cache, end):
        self.directory = cache / "receipts" / end.isoformat()
        self.records = []
        self.lock = threading.Lock()

    def get(self, url):
        for attempt in range(3):
            try:
                with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0 EquiFolioUltra/1.0"}), timeout=25) as response:
                    raw = response.read(16 * 1024 * 1024 + 1)
                if len(raw) > 16 * 1024 * 1024:
                    raise ValueError("Source response too large")
                value = json.loads(raw)
                identity = sha(url.encode())
                atomic(self.directory / (identity + ".json.gz"), gzip.compress(raw, mtime=0))
                with self.lock:
                    self.records.append({"url": url, "sha256": sha(raw), "file": identity + ".json.gz",
                                         "received_at": datetime.now(timezone.utc).isoformat()})
                return value
            except Exception:
                if attempt == 2:
                    raise
                clock.sleep(attempt + 1)

    def vnd(self, endpoint, query, sort):
        values = []
        for page in range(1, 51):
            payload = self.get("https://api-finfo.vndirect.com.vn/v4/" + endpoint + "?" + urlencode(
                {"q": query, "size": 1000, "page": page, "sort": sort}))
            batch = payload.get("data")
            if not isinstance(batch, list):
                raise ValueError("Invalid VNDIRECT response")
            values.extend(batch)
            total = payload.get("totalElements", len(values))
            if len(values) >= total:
                return values
            if not batch:
                raise ValueError("Truncated VNDIRECT pagination")
        raise ValueError("VNDIRECT pagination limit exceeded")

    def quotes(self, symbol, start, end, index=False):
        begin = datetime.combine(start, time.min, ZONE)
        until = datetime.combine(end + timedelta(days=1), time.min, ZONE)
        payload = self.get("https://services.entrade.com.vn/chart-api/v2/ohlcs/" + ("index" if index else "stock") + "?" + urlencode(
            {"symbol": symbol, "resolution": "1D", "from": int(begin.timestamp()), "to": int(until.timestamp()) - 1}))
        keys = ["t", "o", "h", "l", "c", "v"]
        if not all(isinstance(payload.get(k), list) for k in keys) or len({len(payload[k]) for k in keys}) != 1:
            raise ValueError("Invalid DNSE arrays: " + symbol)
        result = {}
        for stamp, o, h, l, c, volume in zip(*(payload[k] for k in keys)):
            day = datetime.fromtimestamp(stamp, timezone.utc).astimezone(ZONE).date()
            if not start <= day <= end:
                continue
            values = [float(x) * (1 if index else 1000) for x in (o, h, l, c)] + [float(volume)]
            o, h, l, c, volume = values
            if day.weekday() >= 5 or not all(math.isfinite(v) for v in values) or min(values[:4]) <= 0 or volume < 0 or h < max(o, c) or l > min(o, c):
                raise ValueError("Invalid DNSE bar: " + symbol)
            row = dict(zip(["Date", "Open", "High", "Low", "Close", "Volume"], [day.isoformat(), *values]))
            if day.isoformat() in result and result[day.isoformat()] != row:
                raise ValueError("Conflicting duplicate quote: " + symbol)
            result[day.isoformat()] = row
        return result


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def append_csv(path, additions):
    old = read_csv(path)
    last = max(r["Date"] for r in old)
    additions = [r for r in additions if r["Date"] > last]
    if not additions:
        return
    fields = list(dict.fromkeys([*old[0], *(key for row in additions for key in row)]))
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fields, lineterminator="\n")
    writer.writeheader()
    writer.writerows(old + sorted(additions, key=lambda r: r["Date"]))
    atomic(path, output.getvalue().encode("utf-8-sig"))


def ratio_rows(collector, symbol, code, start, end):
    items = collector.vnd("ratios", f"code:{symbol}~ratioCode:{code}~reportDate:gte:{start}~reportDate:lte:{end}", "reportDate:asc")
    result = {}
    for item in items:
        if item.get("code") != symbol or item.get("ratioCode") != code:
            raise ValueError("Wrong ratio identity")
        day = item["reportDate"][:10]
        if not start <= day <= end:
            raise ValueError("Ratio outside requested range")
        value = float(item["value"])
        if not math.isfinite(value) or (day in result and result[day] != value):
            raise ValueError("Invalid or conflicting capital/ratio observation")
        result[day] = value
    return result


def unadjusted_exchange_quotes(items, symbol, start, end):
    result = {}
    for item in items:
        if item.get("code") != symbol:
            raise ValueError("Wrong exchange-price identity")
        day = item["date"][:10]
        if not start <= day <= end:
            continue
        # `close` is the raw historical price. `adClose` can be restated after
        # corporate actions and must not be joined to the frozen raw prefix.
        values = [float(item[k]) * 1000 for k in ("open", "high", "low", "close")] + [float(item["nmVolume"])]
        o, h, l, c, volume = values
        if not all(math.isfinite(v) for v in values) or min(values[:4]) <= 0 or volume < 0 or h < max(o, c) or l > min(o, c):
            raise ValueError("Invalid unadjusted exchange bar")
        result[day] = dict(zip(["Date", "Open", "High", "Low", "Close", "Volume"], [day, *values]))
    return result


def enforce_capital_cohort(work):
    """Keep the capital-weighted subset identical to the reviewed training inputs."""
    cohort = {p.name.split("_")[0] for p in (work / TEAM / "archive/vnindex_capital").glob("*_exchange_price.json.gz")}
    for path in (work / TEAM / "prices").glob("*.csv"):
        if path.stem in cohort or path.stem in ("VNINDEX", "VN30", "VN100"):
            continue
        rows = read_csv(path)
        changed = False
        for row in rows:
            if row["Date"] > "2026-10-28":
                for name in ("MarketCapVND", "VNINDEXCapSharePct"):
                    if row.get(name):
                        row[name] = ""
                        changed = True
        if changed:
            output = io.StringIO()
            writer = csv.DictWriter(output, fieldnames=list(rows[0]), lineterminator="\n")
            writer.writeheader(); writer.writerows(rows)
            atomic(path, output.getvalue().encode("utf-8-sig"))
    return cohort


def merge_available_capital(path, caps, index_caps, index=False):
    """Enrich late source metadata for subsequent sessions, never price observations.

    Published feature files stay immutable even if their raw capital inputs arrive
    later. The later observations are needed by the next session's lagged features.
    """
    rows = read_csv(path)
    changed = False
    for row in rows:
        day = row["Date"]
        if day <= "2026-10-28":
            continue
        cap = caps.get(day)
        if cap is not None and not row.get("MarketCapVND"):
            row["MarketCapVND"] = cap
            changed = True
        total = index_caps.get(day)
        if not index and row.get("ListingExchange") in ("HOSE", "HSX") and cap and total and not row.get("VNINDEXCapSharePct"):
            row["VNINDEXCapSharePct"] = cap / total * 100
            changed = True
    if changed:
        fields = list(dict.fromkeys(key for row in rows for key in row))
        output = io.StringIO()
        writer = csv.DictWriter(output, fieldnames=fields, lineterminator="\n")
        writer.writeheader(); writer.writerows(rows)
        atomic(path, output.getvalue().encode("utf-8-sig"))


def require_recent_ratio(values, end):
    """Match the original pipeline's backward as-of join with seven-day tolerance."""
    if not values or date.fromisoformat(max(values)) < end - timedelta(days=7) or max(values) > end.isoformat():
        raise ValueError("Valuation source is stale or future-dated")
    return max(values)


def export_unpublished(dataset, contract, features, sessions, end):
    from export_vnindex_ultra_features import export
    for day in sorted(set(sessions)):
        if "2026-10-28" < day <= end.isoformat() and not (features / (day + ".json")).exists():
            export(dataset, contract, features, start=day, end=day)


def merge_complete_valuations(path, incoming, end):
    """Publish complete dated valuation snapshots, never a partial newer row.

    Volume ratios arrive intraday while PE/PB are published later. A partial
    outer-join row would hide the previous complete observation in merge_asof.
    """
    required = ["vnd_" + code.lower() for code in RATIOS]
    def complete(row):
        try:
            return all(math.isfinite(float(row[name])) for name in required)
        except (KeyError, ValueError, TypeError):
            return False
    old = read_csv(path)
    retained = [row for row in old if row["Date"] <= "2026-10-28" or complete(row)]
    days = {row["Date"] for row in retained}
    additions = [row for row in incoming if row["Date"] > "2026-10-28" and row["Date"] not in days and complete(row)]
    merged = sorted(retained + additions, key=lambda row: row["Date"])
    latest = require_recent_ratio({row["Date"]: 1 for row in merged if complete(row)}, end)
    fields = list(dict.fromkeys(key for row in merged for key in row))
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fields, lineterminator="\n")
    writer.writeheader(); writer.writerows(merged)
    atomic(path, output.getvalue().encode("utf-8-sig"))
    return latest


def refresh_domestic(work, collector, end):
    prices = work / TEAM / "prices"
    cutoff = "2026-10-28"
    begin = date.fromisoformat(cutoff)
    index_caps = ratio_rows(collector, "VNINDEX", "MARKETCAP", cutoff, end.isoformat())
    # Today's capital can be published the next day. The model needs previous-
    # session capital for lagged breadth; same-day concentration can be missing
    # and is imputed by the unchanged ONNX graph.
    previous = max(row["Date"] for row in read_csv(prices / "VNINDEX.csv") if row["Date"] < end.isoformat())
    if previous not in index_caps:
        raise ValueError("Previous-session VNINDEX capital is unavailable")
    paths = sorted(prices.glob("*.csv"))
    capital_cohort = enforce_capital_cohort(work)
    expected_active, observed = [], []

    def update(path):
        symbol = path.stem
        index = symbol in ("VNINDEX", "VN30", "VN100")
        caps = index_caps if symbol == "VNINDEX" else ratio_rows(collector, symbol, "MARKETCAP", cutoff, end.isoformat()) if symbol in capital_cohort else {}
        if caps:
            merge_available_capital(path, caps, index_caps, index)
        old = read_csv(path)
        if old[-1]["Date"] == end.isoformat():
            expected_active.append(symbol)
            observed.append(symbol)
            return
        items = None
        quote_source = "DNSE completed daily OHLCV"
        try:
            quotes = collector.quotes(symbol, begin, end, index)
        except HTTPError as error:
            if index or error.code not in (400, 404):
                raise
            items = collector.vnd("stock_prices", f"code:{symbol}~date:gte:{cutoff}~date:lte:{end.isoformat()}", "date:asc")
            quotes = unadjusted_exchange_quotes(items, symbol, cutoff, end.isoformat())
            quote_source = "VNDIRECT unadjusted stock_prices; DNSE symbol unavailable"
        by_day = {row["Date"]: row for row in old}
        if cutoff in quotes and cutoff in by_day and abs(float(by_day[cutoff]["Close"]) / quotes[cutoff]["Close"] - 1) > .01:
            if index:
                raise ValueError("Price scale discontinuity: " + symbol)
            items = collector.vnd("stock_prices", f"code:{symbol}~date:gte:{cutoff}~date:lte:{end.isoformat()}", "date:asc")
            raw_quotes = unadjusted_exchange_quotes(items, symbol, cutoff, end.isoformat())
            if cutoff not in raw_quotes or abs(float(by_day[cutoff]["Close"]) / raw_quotes[cutoff]["Close"] - 1) > .01:
                raise ValueError("No source matches frozen price basis: " + symbol)
            quotes = raw_quotes
            quote_source = "VNDIRECT unadjusted stock_prices; frozen-prefix overlap verified"
        if index and end.isoformat() not in quotes:
            raise ValueError("Latest index session missing: " + symbol)
        if old[-1]["Date"] >= cutoff:
            expected_active.append(symbol)
        if end.isoformat() in quotes:
            observed.append(symbol)
        # Refuse a discontinuous price scale when extending reviewed history.
        if cutoff in quotes and cutoff in by_day:
            if abs(float(by_day[cutoff]["Close"]) / quotes[cutoff]["Close"] - 1) > .01:
                raise ValueError("Price scale discontinuity: " + symbol)
        new = [dict(row) for day, row in quotes.items() if day > old[-1]["Date"]]
        if not new:
            return
        if index:
            for row in new:
                row.update(Source="DNSE completed daily OHLCV", PriceUnit="index points")
                if symbol == "VNINDEX":
                    row["MarketCapVND"] = index_caps.get(row["Date"], "")
        else:
            if items is None:
                items = collector.vnd("stock_prices", f"code:{symbol}~date:gte:{cutoff}~date:lte:{end.isoformat()}", "date:asc")
            exchange = {}
            for item in items:
                if item.get("code") != symbol:
                    raise ValueError("Wrong exchange-price symbol")
                exchange[item["date"][:10]] = item
            for row in new:
                day = row["Date"]
                floor = exchange.get(day, {}).get("floor", "").upper()
                cap, total = caps.get(day), index_caps.get(day)
                row.update(Source=quote_source, PriceUnit="VND",
                           MarketCapVND=cap if cap is not None else "", ListingExchange=floor,
                           VNINDEXCapSharePct=cap / total * 100 if floor in ("HOSE", "HSX") and cap and total else "",
                           MarketCapSource="VNDIRECT MARKETCAP exact session", ListingExchangeSource="VNDIRECT stock_prices exact session")
            archive = work / TEAM / "archive/vnindex_capital" / (symbol + "_exchange_price.json.gz")
            # Preserve the same 76-stock exchange microstructure cohort used in training.
            if archive.exists():
                payload = json.loads(gzip.decompress(archive.read_bytes()))
                existing = {r["date"] for r in payload["data"]}
                payload["data"].extend(r for r in items if r["date"] not in existing)
                payload["totalElements"] = len(payload["data"])
                atomic(archive, gzip.compress(json.dumps(payload).encode(), mtime=0))
        append_csv(path, new)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(update, paths))
    missing = sorted(set(expected_active) - set(observed))
    if len(missing) > max(2, len(expected_active) // 20):
        raise ValueError("Insufficient active-universe coverage: " + ",".join(missing))
    for symbol, path in [
        ("E1VFVN30", work / "ml/data/research/brokers_2010_20261001_reviewed/E1VFVN30.csv"),
        ("VNMID", work / "ml/data/research/market_indices_20261001_v3/VNMID.csv"),
        ("VNSML", work / "ml/data/research/market_indices_20261001_v3/VNSML.csv"),
    ]:
        start = date.fromisoformat(read_csv(path)[-1]["Date"])
        if start == end:
            continue
        if symbol == "E1VFVN30":
            rows = collector.quotes(symbol, start, end)
        else:
            payload = collector.get("https://dchart-api.vndirect.com.vn/dchart/history?" + urlencode({
                "resolution": "D", "symbol": symbol,
                "from": int(datetime.combine(start, time.min, ZONE).timestamp()),
                "to": int(datetime.combine(end + timedelta(days=1), time.min, ZONE).timestamp()) - 1}))
            if not isinstance(payload.get("t"), list) or len(payload["t"]) != len(payload.get("c", [])):
                raise ValueError("Invalid VNDIRECT size-index response")
            rows = {}
            for stamp, close in zip(payload["t"], payload["c"]):
                day = datetime.fromtimestamp(stamp, timezone.utc).astimezone(ZONE).date()
                if start <= day <= end:
                    if not math.isfinite(float(close)) or close <= 0:
                        raise ValueError("Invalid size-index close")
                    rows[day.isoformat()] = {"Date": day.isoformat(), "Close": float(close)}
        if end.isoformat() not in rows:
            raise ValueError("Latest ETF/size index missing: " + symbol)
        append_csv(path, list(rows.values()))
    return {"universe_files": len(paths), "observed_latest": len(observed), "missing_active": missing,
            "index_capital_latest": max(index_caps), "index_capital_current_available": end.isoformat() in index_caps}


def refresh_external(work, collector, end):
    import pandas as pd
    folder = work / EXTERNAL
    available = end - timedelta(days=2)

    def yahoo(pair):
        name, symbol = pair
        from urllib.parse import quote
        first = datetime.combine(available - timedelta(days=100), time.min, timezone.utc)
        until = datetime.combine(available + timedelta(days=1), time.min, timezone.utc)
        data = collector.get("https://query1.finance.yahoo.com/v8/finance/chart/" + quote(symbol, safe="") + "?" + urlencode(
            {"period1": int(first.timestamp()), "period2": int(until.timestamp()), "interval": "1d"}))
        result = data["chart"]["result"][0]
        quotes = result["indicators"]["quote"][0]
        rows = []
        for i, stamp in enumerate(result["timestamp"]):
            day = datetime.fromtimestamp(stamp, timezone.utc).date()
            close = quotes["close"][i]
            if day > available or close is None:
                continue
            if not math.isfinite(close) or close <= 0:
                raise ValueError("Invalid Yahoo close: " + name)
            rows.append({"Date": day.isoformat(), **{name + "_" + field.title(): quotes[field][i] for field in ("close", "high", "low")}})
        if not rows or date.fromisoformat(rows[-1]["Date"]) < available - timedelta(days=5):
            raise ValueError("Stale international source: " + name)
        return name, pd.DataFrame(rows).set_index("Date")

    with ThreadPoolExecutor(max_workers=4) as pool:
        frames = dict(pool.map(yahoo, (MACRO | ASIAN).items()))
    for mapping, filename in [(MACRO, "global_macro_daily.csv"), (ASIAN, "asian_and_curve_daily.csv")]:
        combined = pd.concat([frames[name] for name in mapping], axis=1).sort_index()
        combined.index.name = "Date"
        rows = combined.reset_index().where(pd.notna(combined.reset_index()), None).to_dict("records")
        append_csv(folder / filename, rows)
    ratio_frames = []
    ratio_latest = {}
    for code in RATIOS:
        values = ratio_rows(collector, "VNINDEX", code, "2026-10-28", end.isoformat())
        ratio_latest[code] = require_recent_ratio(values, end)
        ratio_frames.append(pd.Series(values, name="vnd_" + code.lower()))
    ratios = pd.concat(ratio_frames, axis=1).sort_index()
    ratios.index.name = "Date"
    complete_valuation = merge_complete_valuations(folder / "vnd_vnindex_ratios.csv", ratios.reset_index().to_dict("records"), end)
    archive = folder / "vnd_news_archive.json.gz"
    news = json.loads(gzip.decompress(archive.read_bytes()))
    start = max(row["newsDate"][:10] for row in news)
    def news_group(group):
        return collector.vnd("news", f"locale:VN~newsGroup:{group}~newsDate:gte:{start}~newsDate:lte:{end.isoformat()}", "newsDate:desc")
    with ThreadPoolExecutor(max_workers=3) as pool:
        batches = list(pool.map(news_group, ["daily_report", "analytic_report", "macro_news", "stock_news", "company_news"]))
    keys = {(row["newsDate"], row["newsTitle"]) for row in news}
    for batch in batches:
        for row in batch:
            key = row["newsDate"], row["newsTitle"]
            if key not in keys:
                news.append({name: row.get(name, "") for name in ("newsDate", "newsTime", "newsGroup", "newsType", "tagCodes", "newsTitle", "newsAbstract")})
                keys.add(key)
    latest_news = max(row["newsDate"][:10] for row in news)
    if date.fromisoformat(latest_news) < end - timedelta(days=4):
        raise ValueError("Financial news source is stale")
    scorer = load_module("original_ultra_sentiment", ROOT / "ml/upstream/vnindex_ultra/collect_vnindex_external_2006_2026.py")
    scored = scorer.score_vietnamese_financial_sentiment(pd.DataFrame(news))
    atomic(archive, gzip.compress(json.dumps(news, ensure_ascii=False).encode(), mtime=0))
    # Preserve the original observations; only extend effective sentiment dates.
    scored["Date"] = scored["Date"].dt.strftime("%Y-%m-%d")
    append_csv(folder / "vnd_news_sentiment_daily.csv", scored.to_dict("records"))
    return {"macro_latest": {k: str(v.index[-1]) for k, v in frames.items()}, "news_latest": latest_news,
            "valuation_latest": ratio_latest, "valuation_complete_session": complete_valuation}


def build(work, contract):
    import pandas as pd
    pipeline = load_module("original_ultra_pipeline", ROOT / "ml/upstream/vnindex_ultra/build_vnindex_super_dataset.py")
    pipeline.TEAM_DATA = work / TEAM
    pipeline.REVIEWED_DATA = work / "ml/data/research/brokers_2010_20261001_reviewed"
    pipeline.INDICES_DATA = work / "ml/data/research/market_indices_20261001_v3"
    pipeline.EXTERNAL_DATA = work / EXTERNAL
    pipeline.OUT_DIR = work / SUPER
    pipeline.main()
    frame = pd.read_parquet(work / SUPER / "super_dataset.parquet")
    names = json.loads(contract.read_text())["features"]
    if set(names) - set(frame.columns):
        raise ValueError("Original pipeline did not produce all 267 features")
    return frame


def run(cache, features, contract, end):
    import pandas as pd
    import numpy as np
    if end > completed_session():
        raise ValueError("Requested session has not completed")
    cache.mkdir(parents=True, exist_ok=True)
    with (cache / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if not (cache / "seed/receipt.json").exists():
            raise ValueError("Run --bootstrap-only on the host before refreshing")
        latest = cache / "latest.json"
        if latest.exists() and (features / (end.isoformat() + ".json")).exists():
            old_receipt = json.loads(latest.read_text())
            if old_receipt.get("session") == end.isoformat() and old_receipt.get("state") == "COMPLETE":
                print(f"Completed session {end} is already published", flush=True)
                return
        work = cache / "current"
        if not work.exists():
            shutil.copytree(cache / "seed", work)
        marker = cache / "baseline-verified.json"
        names = json.loads(contract.read_text())["features"]
        if not marker.exists():
            baseline = build(work, contract)
            original = pd.read_parquet(cache / "seed" / SUPER / "super_dataset.parquet")
            pd.testing.assert_frame_equal(baseline.loc[original.index[-250:], names], original.loc[original.index[-250:], names],
                                          check_dtype=False, check_freq=False, atol=1e-8, rtol=1e-8)
            save_json(marker, {"source_commit": REVISION, "compared_sessions": 250, "features": 267})
            print("Original pipeline reproduces the last 250 frozen sessions", flush=True)
        collector = Collector(cache, end)
        domestic = refresh_domestic(work, collector, end)
        print("Domestic sources refreshed", domestic, flush=True)
        external = refresh_external(work, collector, end)
        print("International, valuation and news sources refreshed", flush=True)
        frame = build(work, contract)
        if frame.index[-1].date() != end:
            raise ValueError("Feature pipeline did not reach the completed session")
        values = frame.loc[pd.Timestamp(end), names].to_numpy(dtype=float)
        present = int(np.isfinite(values).sum())
        if present < 250 or not np.isfinite(frame.loc[pd.Timestamp(end), "horizon_sigma"]):
            raise ValueError(f"Insufficient current feature coverage: {present}/267")
        # Initial reviewed cutoff file is already immutable; replay starts there in Java.
        export_unpublished(work / SUPER / "super_dataset.parquet", contract, features,
                           [stamp.date().isoformat() for stamp in frame.index], end)
        published = json.loads((features / (end.isoformat() + ".json")).read_text())
        missing_features = [name for name, value in published["features"].items() if value is None]
        present = len(names) - len(missing_features)
        receipt = {"state": "COMPLETE", "session": end.isoformat(), "present_features": present,
                   "missing_features": missing_features,
                   "source_commit": REVISION, "completed_at": datetime.now(timezone.utc).isoformat(),
                   "domestic": domestic, "external": external, "sources": collector.records,
                   "dataset_sha256": sha((work / SUPER / "super_dataset.parquet").read_bytes())}
        save_json(cache / "latest.json", receipt)
        save_json(collector.directory / "manifest.json", receipt)
        print(f"Published real 267-feature inputs through {end}; {present}/267 observed", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=ROOT / "ml/data/live/vnindex-ultra-refresh")
    parser.add_argument("--features", type=Path, default=ROOT / "ml/data/live/vnindex-ultra-features")
    parser.add_argument("--contract", type=Path, default=ROOT / "backend/src/main/resources/models/vnindex-ultra/t20.json")
    parser.add_argument("--end", type=date.fromisoformat, default=completed_session())
    parser.add_argument("--bootstrap-only", action="store_true")
    args = parser.parse_args()
    if args.bootstrap_only:
        bootstrap(args.cache)
    else:
        run(args.cache, args.features, args.contract, args.end)
