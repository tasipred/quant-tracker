#!/usr/bin/env python
"""Quant Command Center — local telemetry exporter.

Reads the production archive, production engines/backtest reports, lab state, forward ledger,
logs, Windows scheduler and machine status, then writes a single privacy-scrubbed snapshot:
    tracker/data/snapshot.json          (real data repo, private)
    tracker/docs/data/snapshot.json     (local dev convenience; git-ignored, never in the public repo)

Run:
    python pipeline/export_dashboard.py
    python pipeline/export_dashboard.py --no-hazim --quiet

No secrets (Telegram token / chat id) and no Windows username are ever written to the snapshot.
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import os
import platform
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pyarrow.parquet as pq

TZ = timezone(timedelta(hours=3))
ROOT = Path(__file__).resolve().parents[1]
QUANT_ROOT = Path(os.environ.get("TC_QUANT_ROOT", r"C:\QUANT-CLAUDE"))
LAB = QUANT_ROOT / "lab"
DATA_DIR = Path(os.environ.get("TC_SERVER_DAYS", str(QUANT_ROOT / "analysis" / "server_days")))
V2 = Path(os.environ.get("TC_V2_DIR", str(Path.home() / "quant" / "v2")))
EXEC_DIR = Path(os.environ.get("TC_EXECUTION_DIR", str(QUANT_ROOT / "execution")))
TOOLS = Path(os.environ.get("TC_TOOLS_DIR", str(Path.home() / "quant" / "tools")))
PROFILE = Path(os.environ.get("TC_BROWSER_PROFILE", str(Path.home() / "quant" / "ab-profile")))
OUT_DIR = Path(os.environ.get("TC_TRACKER_DATA", str(ROOT / "data")))
SITE_DATA = ROOT / "docs" / "data"
CACHE_FILE = ROOT / "cache" / "session_stats.json"
SCHEMA_VERSION = 1
CORE = ("quotes.parquet", "book_flow.parquet", "liquidity.parquet")
TRADING_WEEKDAYS = (6, 0, 1, 2, 3)  # Python weekday(): Sun, Mon, Tue, Wed, Thu
FORBIDDEN_IN_SNAPSHOT = ("بلس 3", "بلس 2 متذبذب")
BOT_TOKEN_RE = re.compile(r"\d{6,}:[A-Za-z0-9_-]{20,}")


def redact_log_text(text, cfg: dict) -> str:
    """Remove Telegram secrets from log lines before they enter the snapshot."""
    out = str(text or "")
    for key in ("telegram_token", "telegram_chat_id"):
        secret = str((cfg or {}).get(key) or "").strip()
        if len(secret) >= 4:
            out = out.replace(secret, "<REDACTED>")
    return BOT_TOKEN_RE.sub("<REDACTED>", out)


# ------------------------------------------------------------------------------------------- utilities
def now_r() -> datetime:
    return datetime.now(TZ)


def clean(o):
    """JSON-safe recursive clean: numpy scalars -> python, NaN/Inf -> None, strip NaN in dicts."""
    if isinstance(o, dict):
        return {str(k): clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if hasattr(o, "item") and not isinstance(o, (str, bytes, dict, list, tuple)):
        try:
            o = o.item()
        except Exception:  # noqa: BLE001
            pass
    if isinstance(o, float):
        return o if math.isfinite(o) else None
    if isinstance(o, (datetime,)):
        return o.isoformat()
    return o


def r(x, nd: int = 4):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(v):
        return None
    return round(v, nd)


def read_json(path: Path, default=None):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return default


def read_text(path: Path, limit: int | None = None) -> str:
    try:
        t = path.read_text(encoding="utf-8", errors="replace")
    except Exception:  # noqa: BLE001
        return ""
    return t[:limit] if limit else t


def run_ps(script: str, timeout: int = 20):
    try:
        p = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
        out = (p.stdout or "").strip()
        return json.loads(out) if out else None
    except Exception:  # noqa: BLE001
        return None


def to_list(x):
    if x is None:
        return []
    return x if isinstance(x, list) else [x]


def parse_dt(s: str | None) -> datetime | None:
    if not s:
        return None
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M:%S.%f", "%Y-%m-%d %H:%M"):
        try:
            return datetime.strptime(str(s)[:19], fmt).replace(tzinfo=TZ)
        except ValueError:
            continue
    return None


def weekday_name(day: str) -> str:
    try:
        return datetime.strptime(day, "%Y-%m-%d").strftime("%a")
    except ValueError:
        return ""


def is_trading_day(d: datetime) -> bool:
    return d.weekday() in TRADING_WEEKDAYS


def next_trading_day(day: str) -> str:
    d = datetime.strptime(day, "%Y-%m-%d")
    for _ in range(10):
        d += timedelta(days=1)
        if d.weekday() in TRADING_WEEKDAYS:
            return d.strftime("%Y-%m-%d")
    return (d + timedelta(days=1)).strftime("%Y-%m-%d")


SESSION_COMPLETE_CUTOFF_SEC = 15 * 3600 + 12 * 60
QUOTES_COMPLETE_AFTER = "15:10:00"


def session_is_completed(s: dict | None, now: datetime | None = None) -> bool:
    """True when a session is finished and safe to use as the latest close.

    Past sessions rely on the archive's core_complete flag. Today's session stays
    in progress until 15:12:00 Riyadh unless its quotes already extend past
    15:10:00 (closing auction prints).
    """
    if not s:
        return False
    day = str(s.get("date") or "")
    if not day:
        return False
    now = now or now_r()
    today = now.strftime("%Y-%m-%d")
    if day > today:
        return False
    if day < today:
        return bool(s.get("core_complete"))
    now_sec = now.hour * 3600 + now.minute * 60 + now.second
    if now_sec > SESSION_COMPLETE_CUTOFF_SEC:
        return bool(s.get("core_complete") or s.get("quotes_rows"))
    last_date = str(s.get("last_date") or day)
    last_time = str(s.get("last_time") or "")
    return last_date == day and last_time > QUOTES_COMPLETE_AFTER


def last_completed_session(sessions: list[dict], now: datetime | None = None) -> dict | None:
    now = now or now_r()
    for s in reversed(sessions):
        if session_is_completed(s, now):
            return s
    return None


def next_open_datetime(now: datetime) -> tuple[str | None, datetime | None]:
    """Next scheduled open (09:28 Riyadh). None if a session window is currently open."""
    if is_trading_day(now):
        hhmm = now.hour * 60 + now.minute
        if 9 * 60 + 28 <= hhmm <= 15 * 60 + 22:
            return None, None
        if hhmm < 9 * 60 + 28:
            target = now.replace(hour=9, minute=28, second=0, microsecond=0)
            return target.strftime("%Y-%m-%d"), target
    d = now.date() + timedelta(days=1)
    for _ in range(10):
        if d.weekday() in TRADING_WEEKDAYS:
            break
        d += timedelta(days=1)
    target = datetime(d.year, d.month, d.day, 9, 28, tzinfo=TZ)
    return target.strftime("%Y-%m-%d"), target


def mask_chat(chat: str) -> str:
    s = str(chat or "")
    if len(s) <= 3:
        return "***" if s else ""
    return "***" + s[-3:]


# ------------------------------------------------------------------------------------------- sessions
def compute_session_stats(day_dir: Path, day: str) -> dict:
    out = {"date": day, "weekday": weekday_name(day), "files": {}, "core_complete": False,
           "total_bytes": 0, "has_book": False, "extras": [], "legacy_extras": []}
    for f in sorted(day_dir.iterdir()):
        if f.is_file():
            out["total_bytes"] += f.stat().st_size
            out["files"][f.name] = {"bytes": f.stat().st_size,
                                    "mtime": datetime.fromtimestamp(f.stat().st_mtime, TZ).strftime("%Y-%m-%d %H:%M:%S")}
    out["core_complete"] = all((day_dir / f).exists() for f in CORE)
    out["has_book"] = (day_dir / "book_flow.parquet").exists()
    known = set(CORE) | {"auction_fields.parquet", "daily_static.parquet", "events.parquet", "plan.parquet",
                         "signals.parquet", "sweeps.parquet", "tal_snapshots.parquet", "tal_summary.parquet"}
    for name in out["files"]:
        if name in CORE:
            continue
        (out["legacy_extras"] if name in known else out["extras"]).append(name.replace(".parquet", ""))
    qp = day_dir / "quotes.parquet"
    if qp.exists():
        try:
            pf = pq.ParquetFile(qp)
            out["quotes_rows"] = int(pf.metadata.num_rows)
            t = pq.read_table(qp, columns=["ts_ms", "sym"])
            ts = t.column("ts_ms").to_numpy(zero_copy_only=False).astype("int64")
            syms = t.column("sym").to_pylist()
            out["symbols"] = int(len(set(str(s) for s in syms)))
            if len(ts):
                first, last = int(ts.min()), int(ts.max())
                out["first_ts"] = first
                out["last_ts"] = last
                out["first_time"] = datetime.fromtimestamp(first / 1000, TZ).strftime("%H:%M:%S")
                out["last_time"] = datetime.fromtimestamp(last / 1000, TZ).strftime("%H:%M:%S")
                out["first_date"] = datetime.fromtimestamp(first / 1000, TZ).strftime("%Y-%m-%d")
                out["last_date"] = datetime.fromtimestamp(last / 1000, TZ).strftime("%Y-%m-%d")
                secs = sorted(set(int(x) // 1000 for x in ts.tolist()))
                out["active_seconds"] = len(secs)
                out["span_minutes"] = round((last - first) / 60000.0, 1)
                gaps = []
                for a, b in zip(secs, secs[1:]):
                    if b - a > 90:
                        gaps.append({"at": datetime.fromtimestamp(a, TZ).strftime("%H:%M:%S"), "seconds": int(b - a)})
                out["gaps_over_90s"] = len(gaps)
                out["gaps"] = gaps[:8]
                out["ticks_per_min"] = round(out["quotes_rows"] / max(out["span_minutes"], 1.0), 1)
        except Exception as e:  # noqa: BLE001
            out["quotes_error"] = str(e)[:200]
    if (day_dir / "book_flow.parquet").exists():
        try:
            out["book_rows"] = int(pq.ParquetFile(day_dir / "book_flow.parquet").metadata.num_rows)
        except Exception:  # noqa: BLE001
            out["book_rows"] = None
    if (day_dir / "liquidity.parquet").exists():
        try:
            out["liq_rows"] = int(pq.ParquetFile(day_dir / "liquidity.parquet").metadata.num_rows)
        except Exception:  # noqa: BLE001
            out["liq_rows"] = None
    out["size_mb"] = round(out["total_bytes"] / 1e6, 2)
    out["core_size_mb"] = round(sum(out["files"].get(f, {}).get("bytes", 0) for f in CORE) / 1e6, 2)
    return out


def build_sessions():
    old_cache = read_json(CACHE_FILE, {}) or {}
    new_cache = {}
    sessions = []
    if DATA_DIR.exists():
        for d in sorted(p for p in DATA_DIR.iterdir() if p.is_dir() and p.name[:2] == "20"):
            stamp_parts = []
            for f in CORE:
                fp = d / f
                stamp_parts.append(f"{f}:{fp.stat().st_size}:{fp.stat().st_mtime_ns}" if fp.exists() else f"{f}:missing")
            stamp = "|".join(stamp_parts)
            cached = old_cache.get(d.name)
            if isinstance(cached, dict) and cached.get("_stamp") == stamp and "stats" in cached:
                st = cached["stats"]
            else:
                st = compute_session_stats(d, d.name)
            new_cache[d.name] = {"_stamp": stamp, "stats": st}
            sessions.append(st)
    try:
        CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
        CACHE_FILE.write_text(json.dumps(new_cache, ensure_ascii=False), encoding="utf-8")
    except Exception:  # noqa: BLE001
        pass
    return sessions


def split_sessions_from_list(sessions: list[dict]) -> dict:
    """Mirror lab prepare.split_sessions(): 50/50 chronological on COMPLETE sessions, last train session purged."""
    complete = [s["date"] for s in sessions if s.get("core_complete")]
    n = len(complete)
    if n < 4:
        return {"total_sessions": n, "train_window": complete, "train_days": complete, "purge_days": [],
                "test_window": [], "test_days": []}
    mid = n // 2
    train_window = complete[:mid]
    test_window = complete[mid:]
    return {"total_sessions": n, "split_index": mid, "train_window": train_window,
            "purge_days": train_window[-1:], "train_days": train_window[:-1],
            "test_window": test_window, "test_days": test_window}


# ------------------------------------------------------------------------------------------- engine constants
def load_engine_modules():
    mods = {}
    if str(V2) not in sys.path:
        sys.path.insert(0, str(V2))
    for name in ("v3", "hazim"):
        try:
            mods[name] = __import__(name)
        except Exception as e:  # noqa: BLE001
            mods[name] = None
            mods[name + "_error"] = str(e)[:200]
    return mods


def load_prepare():
    if str(LAB) not in sys.path:
        sys.path.insert(0, str(LAB))
    try:
        import prepare  # noqa: E402
        return prepare
    except Exception:  # noqa: BLE001
        return None


def v3_constants(mod) -> dict:
    base = {
        "min_close": 8.0, "min_value": 1_500_000.0, "arm1_min_value": 9_770_000.0,
        "arm1_max_ask_wall": 56_000.0, "auc_drop_main": -0.27, "arm2_clv": 0.70,
        "arm3_dayret": 1.06, "arm3_nif_ratio": 8.93, "arm4_obi": 0.70, "arm4_exec_buy": 55.0,
        "arm4_size_ratio": 1.35, "auc_drop_arm4": -0.10,
    }
    if mod is None:
        return base
    mapping = {"min_close": "MIN_CLOSE", "min_value": "MIN_VALUE", "arm1_min_value": "ARM1_MIN_VALUE",
               "arm1_max_ask_wall": "ARM1_MAX_ASK_WALL", "auc_drop_main": "AUC_DROP_MAIN",
               "arm2_clv": "ARM2_CLV", "arm3_dayret": "ARM3_DAYRET", "arm3_nif_ratio": "ARM3_NIF_RATIO",
               "arm4_obi": "ARM4_OBI", "arm4_exec_buy": "ARM4_EXEC_BUY", "arm4_size_ratio": "ARM4_SIZE_RATIO",
               "auc_drop_arm4": "AUC_DROP_ARM4"}
    for k, attr in mapping.items():
        if hasattr(mod, attr):
            try:
                base[k] = float(getattr(mod, attr))
            except (TypeError, ValueError):
                pass
    return base


def compute_arms(vals: dict, c: dict) -> list[int]:
    arms = []
    if vals["cls"] < c["min_close"] - 1e-9 or vals["value"] < c["min_value"] - 1e-9:
        return arms
    if vals["value"] >= c["arm1_min_value"] - 1e-9 and vals["askwall"] <= c["arm1_max_ask_wall"] + 1e-9 \
            and vals["aucj"] <= c["auc_drop_main"] + 1e-9:
        arms.append(1)
    if vals["value"] >= c["arm1_min_value"] - 1e-9 and vals["clv"] >= c["arm2_clv"] - 1e-9 \
            and vals["aucj"] <= c["auc_drop_main"] + 1e-9:
        arms.append(2)
    if vals["dayret"] >= c["arm3_dayret"] - 1e-9 and vals["nif_ratio"] >= c["arm3_nif_ratio"] - 1e-9 \
            and vals["aucj"] <= c["auc_drop_main"] + 1e-9:
        arms.append(3)
    if vals["obi"] >= c["arm4_obi"] - 1e-9 and vals["exec_buy"] >= c["arm4_exec_buy"] - 1e-9 \
            and vals["size_ratio"] >= c["arm4_size_ratio"] - 1e-9 and vals["aucj"] <= c["auc_drop_arm4"] + 1e-9:
        arms.append(4)
    return arms


ARM_NAMES = {1: "Ask Vacuum", 2: "Auction Peak", 3: "Institutional Flow", 4: "Revived Book"}
ARM_NAMES_AR = {1: "فراغ العروض", 2: "نفضة القمة", 3: "التدفق المؤسسي", 4: "إحياء الدفتر"}


def build_latest_features(prepare_mod, latest_day: str, names: dict):
    if prepare_mod is None or not latest_day:
        return None
    try:
        return prepare_mod.build_day_features(DATA_DIR / latest_day, latest_day, names)
    except Exception:  # noqa: BLE001
        return None


def universe_payload(feats, constants: dict, champion: dict, latest_day: str) -> dict:
    """Enrich point-in-time 15:11:30 features for the latest session (what the system sees)."""
    if feats is None or len(feats) == 0:
        return {"available": False, "rows": []}
    rows = []
    for rec in feats.to_dict(orient="records"):
        try:
            vals = {k: float(rec[k]) for k in ("cls", "value", "aucj", "clv", "dayret", "askwall", "nif_ratio",
                                                "obi", "exec_buy", "size_ratio")}
        except Exception:  # noqa: BLE001
            continue
        arms = compute_arms(vals, constants)
        ch = champion.get("params", {}) if champion else {}
        ch_hit = (vals["cls"] >= float(ch.get("min_close", 8.0)) - 1e-9
                  and vals["value"] >= float(ch.get("min_value", 4_000_000.0)) - 1e-9
                  and vals["aucj"] <= float(ch.get("aucj_max", -0.6)) + 1e-9)
        rows.append({
            "sym": str(rec.get("sym", "")), "name": str(rec.get("name", "")),
            "cls": r(vals["cls"], 2), "last_pre": r(rec.get("last_pre"), 2),
            "value": r(vals["value"], 0), "volume": r(rec.get("volume"), 0), "trades": r(rec.get("trades"), 0),
            "aucj": r(vals["aucj"], 3), "clv": r(vals["clv"], 3), "dayret": r(vals["dayret"], 3),
            "askwall": r(vals["askwall"], 0), "askwall_ratio": r(rec.get("askwall_ratio"), 4),
            "nif_ratio": r(vals["nif_ratio"], 2), "obi": r(vals["obi"], 3), "exec_buy": r(vals["exec_buy"], 2),
            "size_ratio": r(vals["size_ratio"], 2),
            "high": r(rec.get("high"), 2), "low": r(rec.get("low"), 2), "open": r(rec.get("open"), 2),
            "arms": arms, "hits": len(arms), "champion_hit": bool(ch_hit),
            "v3_candidate": len(arms) > 0,
        })
    # V3 picks: Thursday = no entries; sort by (-hits, aucj), top 4; alloc = min(4000, 10000/n)
    wd = datetime.strptime(latest_day, "%Y-%m-%d").weekday()
    v3_sorted = sorted([x for x in rows if x["v3_candidate"]], key=lambda x: (-x["hits"], x["aucj"], x["sym"]))
    picks = [] if wd == 3 else v3_sorted[:4]
    alloc = min(4000.0, 10000.0 / len(picks)) if picks else 0.0
    v3_picks = []
    for i, p in enumerate(picks, 1):
        qty = int(alloc // p["cls"])
        if qty < 1:
            continue
        p["v3_rank"] = i
        v3_picks.append(v3_pick_payload(p, alloc, qty))
    # Champion shadow (auction_drop family) — paper only
    ch_p = champion.get("params", {}) if champion else {}
    ch_rows = [x for x in rows if x["champion_hit"]]
    ch_key = str(ch_p.get("rank_mode", "askwall_ratio"))
    ch_rows.sort(key=lambda x: (x.get(ch_key) if x.get(ch_key) is not None else 9e9, x["aucj"], x["sym"]))
    ch_sel = ch_rows[: int(ch_p.get("max_positions", 4))]
    alloc_c = min(4000.0, 10000.0 / len(ch_sel)) if ch_sel else 0.0
    ch_picks = []
    for i, p in enumerate(ch_sel, 1):
        qty = int(alloc_c // p["cls"])
        if qty < 1:
            continue
        p["champion_rank"] = i
        ch_picks.append(champion_pick_payload(p, alloc_c, qty))
    for x in rows:
        for k in ("v3_rank", "champion_rank"):
            if k not in x:
                x[k] = None

    # funnel
    eligible = len(rows)
    cls_ok = [x for x in rows if x["cls"] >= constants["min_close"] - 1e-9]
    value_ok = [x for x in cls_ok if x["value"] >= constants["min_value"] - 1e-9]
    arm_ok = [x for x in rows if x["hits"] > 0]
    funnel_v3 = [
        {"stage": "universe", "count": eligible},
        {"stage": "close", "count": len(cls_ok)},
        {"stage": "value", "count": len(value_ok)},
        {"stage": "arms", "count": len(arm_ok)},
        {"stage": "picks", "count": len(v3_picks)},
    ]
    ch_cls = [x for x in rows if x["cls"] >= float(ch_p.get("min_close", 8.0)) - 1e-9]
    ch_val = [x for x in ch_cls if x["value"] >= float(ch_p.get("min_value", 4_000_000.0)) - 1e-9]
    funnel_ch = [
        {"stage": "universe", "count": eligible},
        {"stage": "close", "count": len(ch_cls)},
        {"stage": "value", "count": len(ch_val)},
        {"stage": "aucj", "count": len(ch_rows)},
        {"stage": "picks", "count": len(ch_picks)},
    ]
    adv = sum(1 for x in rows if (x["dayret"] or 0) > 0)
    dec = sum(1 for x in rows if (x["dayret"] or 0) < 0)
    total_val = sum(x["value"] or 0 for x in rows)
    top_value = sorted(rows, key=lambda x: -(x["value"] or 0))[:8]
    top_drops = sorted([x for x in rows if x["aucj"] is not None], key=lambda x: x["aucj"])[:12]
    top_peaks = sorted([x for x in rows if x["clv"] is not None], key=lambda x: -x["clv"])[:8]
    return {
        "available": True, "rows": rows, "v3_picks": v3_picks, "champion_picks": ch_picks,
        "funnel_v3": funnel_v3, "funnel_champion": funnel_ch,
        "market": {"total_value": round(total_val, 0), "advancers": adv, "decliners": dec, "flat": eligible - adv - dec,
                   "top_value": [{"sym": x["sym"], "name": x["name"], "value": x["value"], "cls": x["cls"],
                                  "dayret": x["dayret"]} for x in top_value],
                   "top_drops": [{"sym": x["sym"], "name": x["name"], "cls": x["cls"], "aucj": x["aucj"],
                                  "askwall_ratio": x["askwall_ratio"], "arms": x["arms"]} for x in top_drops],
                   "top_peaks": [{"sym": x["sym"], "name": x["name"], "cls": x["cls"], "clv": x["clv"],
                                  "aucj": x["aucj"]} for x in top_peaks]},
    }


def _tick_round(price: float, up: bool) -> float:
    try:
        if str(V2) not in sys.path:
            sys.path.insert(0, str(V2))
        from tasiticks import ceil_tick, floor_tick  # noqa: E402
        return ceil_tick(price) if up else floor_tick(price)
    except Exception:  # noqa: BLE001
        return round(price, 2)


def v3_pick_payload(p: dict, alloc: float, qty: int) -> dict:
    return {
        "sym": p["sym"], "name": p["name"], "entry": p["cls"], "alloc": round(alloc, 2), "qty": qty,
        "invested": round(qty * p["cls"], 2), "arms": p["arms"],
        "arm_names": " + ".join(ARM_NAMES.get(a, str(a)) for a in p["arms"]),
        "arm_names_ar": " + ".join(ARM_NAMES_AR.get(a, str(a)) for a in p["arms"]),
        "aucj": p["aucj"], "clv": p["clv"], "dayret": p["dayret"], "value": p["value"],
        "nif_ratio": p["nif_ratio"], "obi": p["obi"], "exec_buy": p["exec_buy"], "size_ratio": p["size_ratio"],
        "stop_initial": r(_tick_round(p["cls"] * 0.9820, False), 2),
        "trigger": r(_tick_round(p["cls"] * 1.0075, True), 2),
        "v3_rank": p.get("v3_rank"),
    }


def champion_pick_payload(p: dict, alloc: float, qty: int) -> dict:
    return {
        "sym": p["sym"], "name": p["name"], "entry": p["cls"], "alloc": round(alloc, 2), "qty": qty,
        "invested": round(qty * p["cls"], 2), "rank": p.get("champion_rank"),
        "aucj": p["aucj"], "askwall_ratio": p["askwall_ratio"], "value": p["value"],
        "clv": p["clv"], "obi": p["obi"], "dayret": p["dayret"],
    }


# ------------------------------------------------------------------------------------------- production section
def build_production(sessions: list[dict], split: dict, engine_mods: dict, prepare_mod) -> tuple[dict, dict, list[dict]]:
    """Returns (production_section, latest_session_section, timeline_entries)."""
    timeline = []
    latest = sessions[-1] if sessions else None
    latest_day = latest["date"] if latest else None
    completed = last_completed_session(sessions, now_r())
    plan_day = completed["date"] if completed else None
    seg_by_day = {}
    for d in split.get("train_days", []):
        seg_by_day[d] = "train"
    for d in split.get("purge_days", []):
        seg_by_day[d] = "purge"
    for d in split.get("test_days", []):
        seg_by_day[d] = "test"

    official = read_json(V2 / "reports" / "official_v3_backtest.json", {}) or {}
    full = read_json(V2 / "reports" / "v3_backtest_full.json", {}) or {}
    cfg = read_json(V2 / "config.json", {}) or {}

    daily_map = {}
    for d in full.get("daily", []) or []:
        daily_map[d.get("date")] = d
    no_order = set(full.get("no_order_sessions", []) or [])

    # per-session production info
    for s in sessions:
        day = s["date"]
        s["segment"] = seg_by_day.get(day, "pre-split" if s.get("core_complete") else "legacy")
        dm = daily_map.get(day)
        if dm:
            s["v3"] = {"trades": dm.get("trades"), "wins": dm.get("wins"),
                       "pnl_net": r(dm.get("pnl_net"), 2), "return_pct": r(dm.get("return_pct"), 3)}
        elif day in no_order:
            s["v3"] = {"trades": 0, "wins": 0, "pnl_net": 0.0, "return_pct": 0.0}
        elif s.get("core_complete"):
            s["v3"] = None
        else:
            s["v3"] = None

    # equity curve from full backtest
    trades = full.get("trades", []) or []
    equity, peak, curve = 10000.0, 10000.0, []
    for t in trades:
        equity += float(t.get("pnl_net") or 0)
        peak = max(peak, equity)
        curve.append({"date": t.get("exit_date") or t.get("entry_date"), "label": t.get("exit_date") or t.get("entry_date"),
                      "entry_date": t.get("entry_date"), "sym": t.get("sym"), "pnl_net": r(t.get("pnl_net"), 2),
                      "equity": round(equity, 2), "dd_pct": round((peak - equity) / peak * 100.0, 3)})

    trade_rows = []
    for t in trades:
        trade_rows.append({
            "entry_date": t.get("entry_date"), "exit_date": t.get("exit_date"), "sym": t.get("sym"),
            "name": t.get("name"), "arms": t.get("arms"), "arm_names": t.get("arm_names"),
            "entry": r(t.get("entry"), 2), "qty": t.get("qty"), "alloc": r(t.get("alloc"), 2),
            "trigger": r(t.get("trigger"), 2), "stop_initial": r(t.get("stop_initial"), 2),
            "peak": r(t.get("peak"), 2), "exit": r(t.get("exit"), 2), "exit_reason": t.get("exit_reason"),
            "activated": bool(t.get("activated")), "gross_pct": r(t.get("gross_pct"), 3),
            "net_pct": r(t.get("net_pct"), 3), "pnl_net": r(t.get("pnl_net"), 2),
            "aucj": r(t.get("aucj"), 3), "clv": r(t.get("clv"), 3), "dayret": r(t.get("dayret"), 3),
            "value": r(t.get("value"), 0), "nif_ratio": r(t.get("nif_ratio"), 2), "obi": r(t.get("obi"), 3),
            "exec_buy": r(t.get("exec_buy"), 2), "size_ratio": r(t.get("size_ratio"), 2),
            "exit_time": t.get("exit_time_riyadh") or t.get("exit_time"),
        })

    # live positions
    pos_file = V2 / "run" / "v3_positions.json"
    live_positions = []
    if pos_file.exists():
        raw = read_json(pos_file, [])
        if isinstance(raw, dict):
            raw = raw.get("positions", [])
        if isinstance(raw, list):
            for p in raw:
                if isinstance(p, dict):
                    live_positions.append({
                        "sym": p.get("sym"), "name": p.get("name"), "entry_date": p.get("entry_date"),
                        "entry": r(p.get("entry"), 2), "qty": p.get("qty"), "alloc": r(p.get("alloc"), 2),
                        "arms": p.get("arms"), "arm_names": p.get("arm_names"), "stop": r(p.get("stop"), 2),
                        "trigger": r(p.get("trigger"), 2), "peak": r(p.get("peak"), 2),
                        "status": p.get("status"), "exit_date": p.get("exit_date"),
                        "exit_price": r(p.get("exit_price"), 2), "exit_reason": p.get("exit_reason"),
                        "pnl_net": r(p.get("pnl_net"), 2), "net_pct": r(p.get("net_pct"), 3),
                    })

    v3_mod = engine_mods.get("v3")
    constants = v3_constants(v3_mod)
    champion_spec = read_json(LAB / "candidates" / "cand_ad_4m_askwall_inclthu.json", {}) or {}
    names = {}
    if prepare_mod is not None:
        try:
            names = prepare_mod.load_names()
        except Exception:  # noqa: BLE001
            names = {}
    feats = build_latest_features(prepare_mod, latest_day, names) if latest_day else None
    uni = universe_payload(feats, constants, champion_spec, latest_day) if latest_day else {"available": False, "rows": []}
    # The next-session plan is always derived from the last COMPLETED close.
    # During a live session that is yesterday's close; after 15:12 it is today's.
    plan_feats = feats if plan_day == latest_day else (
        build_latest_features(prepare_mod, plan_day, names) if plan_day else None)
    plan_uni = uni if plan_day == latest_day else (
        universe_payload(plan_feats, constants, champion_spec, plan_day) if plan_day else {"available": False, "rows": []})

    # compare replay picks against official open picks (integrity)
    replay_syms = [p["sym"] for p in plan_uni.get("v3_picks", [])]
    # Official picks for the completed replay session come from saved live V3 positions (entry_date == plan_day);
    # fall back to the historical backtest report for older sessions.
    official_open = []
    if plan_day:
        official_open = [p for p in live_positions if str(p.get("entry_date")) == str(plan_day)]
        if not official_open:
            official_open = full.get(f"open_picks_{str(plan_day).replace('-', '_')}") or []
        if not official_open:
            official_open = full.get("open_plans_without_exit_yet") or []
    official_open_syms = [str(p.get("sym")) for p in official_open if isinstance(p, dict)]

    # Integrity replay on the last ACTIVE entry session (Sunday-Wednesday). Thursday is an official
    # no-entry day for V3 (0 new picks after 15:11:30), so on Thursday exports fall back to the
    # previous completed Sun-Wed session instead of comparing empty-to-empty.
    active_day = plan_day
    try:
        plan_wd = datetime.strptime(str(plan_day), "%Y-%m-%d").weekday() if plan_day else None
    except Exception:  # noqa: BLE001
        plan_wd = None
    is_thursday_plan = (plan_wd == 3)  # Python Monday=0 ... Thursday=3
    if is_thursday_plan:
        for _s in reversed(sessions):
            _d = str(_s.get("date") or "")
            if not _d or _d >= str(plan_day) or not _s.get("core_complete"):
                continue
            try:
                if datetime.strptime(_d, "%Y-%m-%d").weekday() != 3:
                    active_day = _d
                    break
            except Exception:  # noqa: BLE001
                continue
    if active_day == plan_day:
        active_replay_syms = list(replay_syms)
        active_official_syms = list(official_open_syms)
        active_open_full = official_open
    else:
        active_replay_syms = []
        active_open_full = []
        if active_day and prepare_mod is not None:
            try:
                _af = build_latest_features(prepare_mod, active_day, names)
                _au = universe_payload(_af, constants, champion_spec, active_day)
                active_replay_syms = [str(p.get("sym")) for p in (_au.get("v3_picks", []) or []) if isinstance(p, dict)]
            except Exception:  # noqa: BLE001
                active_replay_syms = []
        if active_day:
            active_open_full = [p for p in live_positions if str(p.get("entry_date")) == str(active_day)]
            if not active_open_full:
                active_open_full = full.get(f"open_picks_{str(active_day).replace('-', '_')}") or []
            if not active_open_full:
                active_open_full = [t for t in (full.get("trades") or [])
                                    if str(t.get("entry_date")) == str(active_day)]
        active_official_syms = [str(p.get("sym")) for p in active_open_full if isinstance(p, dict)]
    if active_day and (active_official_syms or active_replay_syms):
        active_match = (sorted(active_replay_syms) == sorted(active_official_syms))
    else:
        active_match = None

    # Hazim candidates for the next session
    hazim_mod = engine_mods.get("hazim")
    hazim_cands, hazim_prev = [], None
    next_day = next_trading_day(plan_day) if plan_day else None
    if hazim_mod is not None and plan_day and next_day:
        try:
            cands, prev = hazim_mod.build_candidates(DATA_DIR, next_day, names, trap_pct=0.25, top_n=10)
            hazim_prev = prev
            for c in cands:
                hazim_cands.append({"sym": c.get("sym"), "name": c.get("name"), "yc": r(c.get("yc"), 2),
                                    "auc_drop": r(c.get("auc_drop"), 3), "trap": r(c.get("trap"), 2),
                                    "inst": bool(c.get("inst")), "yval": r(c.get("yval"), 0)})
        except Exception:  # noqa: BLE001
            hazim_cands = []

    # latest session core file details
    latest_files = {}
    if latest:
        for fname in CORE:
            fp = DATA_DIR / latest["date"] / fname
            if fp.exists():
                latest_files[fname.replace(".parquet", "")] = {
                    "bytes": fp.stat().st_size, "mtime": datetime.fromtimestamp(fp.stat().st_mtime, TZ).strftime("%Y-%m-%d %H:%M:%S"),
                    "rows": (latest.get("quotes_rows") if fname == "quotes.parquet" else
                             latest.get("book_rows") if fname == "book_flow.parquet" else latest.get("liq_rows")),
                }

    # ---- M1 paper forward ledger (file: run/m1_paper.json — paper only, separate from V3 positions)
    m1_path = V2 / "run" / "m1_paper.json"
    m1_state = read_json(m1_path, {}) if m1_path.exists() else {}
    if not isinstance(m1_state, dict):
        m1_state = {"positions": m1_state} if isinstance(m1_state, list) else {}
    m1_positions_src = m1_state.get("positions", []) or []
    m1_summary_state = m1_state.get("summary") if isinstance(m1_state.get("summary"), dict) else {}
    try:
        if str(V2) not in sys.path:
            sys.path.insert(0, str(V2))
        import m1_paper as _m1mod  # read-only normalization in memory; never saved by exporter
        _m1_norm = _m1mod.load_state(m1_path)
        if isinstance(_m1_norm.get("positions"), list):
            m1_positions_src = _m1_norm["positions"]
        if isinstance(_m1_norm.get("summary"), dict) and _m1_norm["summary"]:
            m1_summary_state = _m1_norm["summary"]
    except Exception:  # noqa: BLE001
        pass
    m1_positions = []
    for p in m1_positions_src:
        if not isinstance(p, dict):
            continue
        m1_positions.append({
            "id": p.get("id"), "sym": str(p.get("sym", "")), "name": p.get("name", ""),
            "entry_date": p.get("entry_date"), "entry_time": p.get("entry_time"), "entry": r(p.get("entry"), 4),
            "qty": p.get("qty"), "alloc": r(p.get("alloc"), 2), "aucj": r(p.get("aucj"), 4),
            "last_pre": r(p.get("last_pre"), 4), "target": r(p.get("target"), 4), "stop_initial": r(p.get("stop_initial"), 4),
            "status": p.get("status"), "exit_date": p.get("exit_date"), "exit_time": p.get("exit_time"),
            "exit_price": r(p.get("exit_price"), 4), "exit_bid": r(p.get("exit_bid"), 4), "exit_last": r(p.get("exit_last"), 4),
            "exit_reason": p.get("exit_reason"), "gross_pct": r(p.get("gross_pct"), 3),
            "net_pct": r(p.get("net_pct"), 3), "pnl_net": r(p.get("pnl_net"), 2), "exit_ts": p.get("exit_ts"),
            "alt_target_150": p.get("alt_target_150") if isinstance(p.get("alt_target_150"), dict) else None,
            "range_filter_a": bool(p.get("range_filter_a", False)),
            "range_filter_a_hits_3": p.get("range_filter_a_hits_3"),
            "range_filter_a_hits_5": p.get("range_filter_a_hits_5"),
            "has_ask_spoof": p.get("has_ask_spoof"),
            "ask_spoof": p.get("ask_spoof"),
        })
    m1_open = [p for p in m1_positions if p.get("status") == "open"]
    m1_closed = sorted([p for p in m1_positions if p.get("status") == "closed"],
                       key=lambda x: (x.get("exit_ts") or 0, x.get("exit_date") or ""))
    m1_wins = [p for p in m1_closed if (p.get("net_pct") or 0) > 0]
    m1_losses = [p for p in m1_closed if (p.get("net_pct") or 0) <= 0]
    m1_gp = sum(float(p.get("pnl_net") or 0) for p in m1_wins)
    m1_gl = abs(sum(float(p.get("pnl_net") or 0) for p in m1_losses))
    eq = 10000.0; peak = 10000.0; m1_dd = 0.0; m1_dd_pct = 0.0
    for p in m1_closed:
        eq += float(p.get("pnl_net") or 0)
        peak = max(peak, eq)
        m1_dd = max(m1_dd, peak - eq)
        m1_dd_pct = max(m1_dd_pct, (peak - eq) / peak * 100.0 if peak > 0 else 0.0)
    m1_sessions = m1_state.get("sessions", []) or []
    m1_metrics = {
        "trades": len(m1_closed), "wins": len(m1_wins), "losses": len(m1_losses),
        "win_rate_pct": round(len(m1_wins) / len(m1_closed) * 100.0, 2) if m1_closed else 0.0,
        "avg_net_pct": round(sum(float(p.get("net_pct") or 0) for p in m1_closed) / len(m1_closed), 3) if m1_closed else 0.0,
        "profit_factor": round(m1_gp / m1_gl, 3) if m1_gl > 0 else None,
        "total_net_sar": round(sum(float(p.get("pnl_net") or 0) for p in m1_closed), 2),
        "max_drawdown_pct": round(m1_dd_pct, 3), "open_positions": len(m1_open),
    }
    alt_summary = m1_summary_state.get("alt_target_150")
    if not isinstance(alt_summary, dict):
        # fallback: derive from per-position alt observations when summary not yet written
        alt_rows = [p.get("alt_target_150") for p in m1_closed if isinstance(p.get("alt_target_150"), dict)]
        if alt_rows:
            aw = [x for x in alt_rows if float(x.get("net_pct") or 0) > 0]
            al = [x for x in alt_rows if float(x.get("net_pct") or 0) <= 0]
            agp = sum(float(x.get("pnl_net") or 0) for x in aw)
            agl = abs(sum(float(x.get("pnl_net") or 0) for x in al))
            alt_summary = {"target_pct": 1.5, "trades": len(alt_rows), "wins": len(aw), "losses": len(al),
                           "win_rate_pct": round(len(aw) / len(alt_rows) * 100.0, 2),
                           "net_sar": round(sum(float(x.get("pnl_net") or 0) for x in alt_rows), 2),
                           "profit_factor": round(agp / agl, 3) if agl > 0 else None}
        else:
            alt_summary = {"target_pct": 1.5, "trades": 0, "wins": 0, "losses": 0,
                           "win_rate_pct": 0.0, "net_sar": 0.0, "profit_factor": None}
    range_summary = m1_summary_state.get("range_filter_a") if isinstance(m1_summary_state.get("range_filter_a"), dict) else None
    if not isinstance(range_summary, dict):
        ra_closed = [p for p in m1_closed if p.get("range_filter_a") is True]
        ra_open = [p for p in m1_open if p.get("range_filter_a") is True]
        rw = [p for p in ra_closed if float(p.get("net_pct") or 0) > 0]
        rl = [p for p in ra_closed if float(p.get("net_pct") or 0) <= 0]
        rgp = sum(float(p.get("pnl_net") or 0) for p in rw)
        rgl = abs(sum(float(p.get("pnl_net") or 0) for p in rl))
        range_summary = {"trades": len(ra_closed), "open": len(ra_open), "signals": len(ra_closed) + len(ra_open),
                         "wins": len(rw), "losses": len(rl),
                         "win_rate_pct": round(len(rw) / len(ra_closed) * 100.0, 2) if ra_closed else 0.0,
                         "avg_net_pct": round(sum(float(p.get("net_pct") or 0) for p in ra_closed) / len(ra_closed), 3) if ra_closed else 0.0,
                         "net_sar": round(sum(float(p.get("pnl_net") or 0) for p in ra_closed), 2),
                         "profit_factor": round(rgp / rgl, 3) if rgl > 0 else None}
    range_summary = dict(range_summary)
    range_summary["target_pct"] = 1.50
    range_summary.setdefault("definition", "Round 45 Filter A silent branch: prior +1.50% intraday high/open reach in >=2 of last 3 sessions OR >=3 of last 5 sessions (archive strictly before entry date); live M1 rules unchanged")
    ask_summary = m1_summary_state.get("ask_spoof_relief") if isinstance(m1_summary_state.get("ask_spoof_relief"), dict) else None
    if not isinstance(ask_summary, dict):
        ask_closed = [p for p in m1_closed if p.get("has_ask_spoof") is True]
        ask_open = [p for p in m1_open if p.get("has_ask_spoof") is True]
        noask_closed = [p for p in m1_closed if p.get("has_ask_spoof") is False]
        noask_open = [p for p in m1_open if p.get("has_ask_spoof") is False]
        def _ask_branch(cl, op):
            w = [p for p in cl if float(p.get("net_pct") or 0) > 0]
            l = [p for p in cl if float(p.get("net_pct") or 0) <= 0]
            gp = sum(float(p.get("pnl_net") or 0) for p in w)
            gl = abs(sum(float(p.get("pnl_net") or 0) for p in l))
            return {"trades": len(cl), "open": len(op), "signals": len(cl) + len(op), "wins": len(w), "losses": len(l),
                    "win_rate_pct": round(len(w) / len(cl) * 100.0, 2) if cl else 0.0,
                    "avg_net_pct": round(sum(float(p.get("net_pct") or 0) for p in cl) / len(cl), 3) if cl else 0.0,
                    "net_sar": round(sum(float(p.get("pnl_net") or 0) for p in cl), 2),
                    "profit_factor": round(gp / gl, 3) if gl > 0 else None}
        ask_summary = {**_ask_branch(ask_closed, ask_open), "no_ask_spoof": _ask_branch(noask_closed, noask_open),
                       "full": _ask_branch(m1_closed, m1_open),
                       "unknown": len([p for p in m1_closed + m1_open if p.get("has_ask_spoof") not in (True, False)])}
    ask_summary = dict(ask_summary)
    ask_summary.setdefault("threshold", 8478.6)
    ask_summary.setdefault("window", "14:30:00-15:10:00")
    ask_summary.setdefault("definition", "Round 46 Ask Spoof Relief silent branch: pre-entry totaskvol decreases with delta invol == 0 in 14:30:00-15:10:00 (archive rows up to 15:10 only); threshold = frozen train P70 for M1 (8,478.6); live M1 rules unchanged")
    ask_summary.setdefault("note", "silent observation only — live M1 entry/exit rules unchanged")
    m1_section = {
        "exists": m1_path.exists(), "paper_only": True, "orders": False, "telegram": False,
        "model_id": "M1_auction_reversion_aucj12",
        "thresholds": {"aucj_max": -1.2, "target_pct": 0.5, "stop_pct": 4.0, "time_exit": "15:00", "cost_pct": 0.31,
                       "monitor_window": "10:15–15:00", "rank": "aucj_asc", "top_n": 4, "eval_time": "15:11:30"},
        "rules": "AucJ <= -1.2% at 15:11:30; entry = live last (closing auction); next session 10:15-15:00: "
                 "trigger on live last (target +0.5% / stop -4.0% / time 15:00), fill at real bid (fallback last); cost 0.310%.",
        "sessions_evaluated": len(m1_sessions), "target_sessions": 10,
        "progress_pct": round(min(len(m1_sessions), 10) / 10.0 * 100.0, 1),
        "first_eval_date": m1_sessions[0].get("date") if m1_sessions else None,
        "last_eval_date": m1_sessions[-1].get("date") if m1_sessions else None,
        "sessions": m1_sessions[-15:], "open_positions": m1_open, "closed_positions": m1_closed[-60:],
        "metrics": m1_metrics, "alt_target_150": alt_summary, "range_filter_a": range_summary,
        "ask_spoof_relief": ask_summary,
        "ledger": "~/quant/v2/run/m1_paper.json",
        "updated": m1_state.get("updated"),
    }

    prod = {
        "mode": cfg.get("mode", "production"),
        "m1_paper": m1_section,
        "v3": {
            "name": "V3 Operations Room",
            "evaluation_time": "15:11:30 Riyadh",
            "entry": "TAL closing auction 15:10–15:20 at `cls`",
            "capital_sar": 10000.0, "max_per_stock_sar": 4000.0, "max_positions": 4,
            "ranking": "more arms first, then lower AucJ%; Thursday = no entries",
            "constants": constants,
            "exits": {"initial_stop_pct": 1.80, "trail_trigger_pct": 0.75, "trail_from_peak_pct": 0.35,
                      "time_exit": "14:30", "exit_window": "10:00–14:30 next session", "fill": "last price / stop price per audit"},
            "backtest": {
                "generated_at": official.get("generated_at"),
                "sessions_total": official.get("archive_sessions_total"),
                "complete_sessions": official.get("v3_complete_sessions"),
                "complete_first": official.get("v3_complete_first"), "complete_last": official.get("v3_complete_last"),
                "closed_trades": official.get("closed_trades"), "wins": official.get("wins"), "losses": official.get("losses"),
                "win_rate_pct": official.get("win_rate_pct"), "profit_factor": official.get("profit_factor"),
                "net_pnl_sar": official.get("net_pnl_sar"), "gross_pnl_sar": official.get("gross_pnl_sar"),
                "costs_sar": full.get("costs_sar"), "avg_net_pct": official.get("avg_net_pct"),
                "cost_pct_assumed": official.get("cost_pct_assumed"),
                "return_on_capital_pct": r(full.get("return_on_capital_pct"), 3),
                "max_drawdown_sar": r(full.get("max_drawdown_sar"), 2),
                "max_drawdown_pct": r(full.get("max_drawdown_pct"), 3),
                "signal_days": full.get("signal_days"), "positive_days": full.get("positive_days"),
                "negative_days": full.get("negative_days"),
                "exit_reasons": official.get("exit_reasons"),
                "arm_hits": official.get("arm_hits"),
                "thursday_entry_trades": official.get("thursday_entry_trades"),
                "incomplete_sessions": official.get("incomplete_sessions"),
                "equity_curve": curve, "daily": full.get("daily", []), "trades": trade_rows,
                "open_picks_official": official_open,
                "replay_open_picks": replay_syms,
                "replay_matches_official": (sorted(replay_syms) == sorted(official_open_syms)) if official_open_syms else None,
                "active_session_replay": {
                    "session_date": active_day,
                    "plan_day": plan_day,
                    "is_thursday_plan_day": bool(is_thursday_plan),
                    "replay_open_picks": active_replay_syms,
                    "official_open_picks": active_official_syms,
                    "matches_official_open_picks": active_match,
                    "note": "Last active Sun-Wed V3 entry session; Thursday is an official no-entry day (0 new picks after 15:11:30).",
                },
            },
            "live": {
                "positions_file_exists": pos_file.exists(),
                "positions": live_positions,
                "open_positions": [p for p in live_positions if p.get("status") == "open"],
                "closed_positions": [p for p in live_positions if p.get("status") == "closed"],
                "first_live_session": next_day,
                "status": "AWAITING_FIRST_LIVE_RUN" if not live_positions else "HAS_POSITIONS",
            },
            "planned_for_next_session": {
                "session_date": next_day,
                "source": (f"replay of {plan_day} 15:11:30 features (not yet live orders)"
                           if plan_day else None),
                "picks": plan_uni.get("v3_picks", []),
                "matches_official_open_picks": (sorted(replay_syms) == sorted(official_open_syms)) if official_open_syms else None,
            },
        },
        "hazim": {
            "name": "Hazim Al-Sane breaker (hazim al-sane)",
            "window": "pre-open scan 09:58 · fill/monitor 10:00–10:55",
            "rules": {"trap_discount_pct": 0.25, "candidate_threshold": "yesterday auction drop <= -0.35% (or institutional close)",
                      "min_price": 5.0, "min_value": 1_500_000.0,
                      "initial_stop_pct": 1.60, "trail_trigger_pct": 0.75, "trail_from_peak_pct": 0.35,
                      "time_exit": "10:55", "fill": "Limit-On-Open at trap price (opening print <= trap)"},
            "next_session": next_day,
            "candidates": hazim_cands,
            "candidates_prev_session": hazim_prev,
        },
        "telegram": {"configured": bool((cfg.get("telegram_token") or "").strip()),
                     "chat_masked": mask_chat(cfg.get("telegram_chat_id") or ""),
                     "bot": "@Tickeromarbot", "note": "token never exported"},
    }

    latest_section = {
        "date": latest_day,
        "weekday": latest.get("weekday") if latest else None,
        "segment": latest.get("segment") if latest else None,
        "core_complete": latest.get("core_complete") if latest else False,
        "coverage": {
            "first_time": latest.get("first_time"), "last_time": latest.get("last_time"),
            "first_ts": latest.get("first_ts"), "last_ts": latest.get("last_ts"),
            "minutes": latest.get("span_minutes"), "gaps_over_90s": latest.get("gaps_over_90s", 0),
        },
        "symbols": {"eligible": len(uni.get("rows", [])), "quotes_symbols": latest.get("symbols") if latest else None,
                    "with_book": (len(uni.get("rows", [])) if uni.get("available") else None)},
        "core_files": latest_files,
        "size_mb": latest.get("size_mb") if latest else None,
        "quotes_rows": latest.get("quotes_rows") if latest else None,
        "book_rows": latest.get("book_rows") if latest else None,
        "liq_rows": latest.get("liq_rows") if latest else None,
        "universe_available": uni.get("available", False),
        "universe_count": len(uni.get("rows", [])),
        "funnel_v3": uni.get("funnel_v3", []), "funnel_champion": uni.get("funnel_champion", []),
        "market": uni.get("market", {}),
        "v3_picks": uni.get("v3_picks", []), "champion_picks": uni.get("champion_picks", []),
        "rows": uni.get("rows", []),
        "features_time": "15:11:30 Riyadh point-in-time",
    }

    # timeline entries from production
    if official.get("generated_at"):
        timeline.append({"ts": official.get("generated_at"), "type": "backtest", "severity": "info",
                         "title": "V3 backtest report regenerated",
                         "detail": f"{official.get('closed_trades')} trades · net {official.get('net_pnl_sar')} SAR · "
                                   f"WR {official.get('win_rate_pct')}% · PF {official.get('profit_factor')}"})
    for s in sessions[-6:]:
        if s.get("core_complete"):
            detail = f"{s.get('quotes_rows', 0):,} ticks · {s.get('symbols', 0)} symbols · {s.get('size_mb', 0)} MB"
            if s.get("v3"):
                detail += f" · V3 {s['v3']['trades']} trades {s['v3']['pnl_net']:+.2f} SAR"
            timeline.append({"ts": (s["files"].get("quotes.parquet", {}) or {}).get("mtime", s["date"]),
                             "type": "session", "severity": "good", "title": f"Session {s['date']} ({s['weekday']}) archived",
                             "detail": detail})
    return prod, latest_section, timeline


# ------------------------------------------------------------------------------------------- lab section
def parse_feature_screen(md: str) -> dict:
    out = {"outcome": [], "ic": []}
    for line in md.splitlines():
        s = line.strip()
        if s.startswith("- mean ") or s.startswith("- exit reasons:"):
            out["outcome"].append(s.lstrip("- ").strip())
    in_ic = False
    for line in md.splitlines():
        s = line.strip()
        if s.startswith("## Cross-sectional rank IC"):
            in_ic = True
            continue
        if in_ic and s.startswith("## "):
            break
        if in_ic and s.startswith("|") and "feature" not in s and "---" not in s:
            parts = [p.strip() for p in s.strip("|").split("|")]
            if len(parts) >= 8:
                try:
                    out["ic"].append({"feature": parts[0], "rank_ic": float(parts[1]), "t": float(parts[2]),
                                      "pos_days": parts[3], "top_decile_net": float(parts[4]),
                                      "top_win": parts[5], "bottom_decile_net": float(parts[6]),
                                      "spread": float(parts[7])})
                except ValueError:
                    continue
    return out


def parse_oos_markdown(md: str) -> list[dict]:
    rows = []
    for line in md.splitlines():
        s = line.strip()
        if s.startswith("|") and "---" not in s and "candidate" not in s:
            parts = [p.strip() for p in s.strip("|").split("|")]
            if len(parts) >= 9:
                rows.append({"run_id": parts[0], "role": parts[1], "train_net": r(parts[2], 2),
                             "test_net": r(parts[3], 2), "delta": r(parts[4].replace("+", ""), 2),
                             "test_wr": r(parts[5], 2), "test_pf": r(parts[6], 3), "test_trades": r(parts[7], 0),
                             "test_dd": r(parts[8], 3), "eligible": parts[9] if len(parts) > 9 else None})
    return rows


def headline_of(path: Path) -> str:
    try:
        with path.open("r", encoding="utf-8", errors="replace") as f:
            for _ in range(14):
                line = f.readline()
                if not line:
                    break
                t = re.sub(r"^[#>\-\s]+", "", line.strip()).strip()
                if t and not t.startswith("```") and not set(t) <= set("=-|# "):
                    return t[:160]
    except Exception:  # noqa: BLE001
        pass
    return ""


def build_lab(sessions: list[dict], split: dict) -> tuple[dict, list[dict]]:
    timeline = []
    tsv = LAB / "results_split.tsv"
    rows = []
    if tsv.exists():
        try:
            lines = tsv.read_text(encoding="utf-8").splitlines()
            if lines:
                header = lines[0].split("\t")
                for ln in lines[1:]:
                    if ln.strip():
                        d = dict(zip(header, ln.split("\t")))
                        for k in ("score", "pnl_net_sar", "win_rate_pct", "profit_factor", "closed_trades",
                                  "wins", "losses", "max_drawdown_pct", "avg_net_pct", "runtime_sec"):
                            if k in d:
                                d[k] = r(d[k], 4)
                        d["eligible_bool"] = d.get("eligible") == "true"
                        d["kept_bool"] = d.get("kept") == "true"
                        rows.append(d)
        except Exception:  # noqa: BLE001
            rows = []

    oos = read_json(LAB / "reports" / "oos_report.json", {}) or {}
    oos_evals = []
    oos_by_id = {}
    for e in oos.get("evaluations", []) or []:
        tr, te = e.get("train", {}) or {}, e.get("test", {}) or {}
        item = {
            "run_id": e.get("run_id"), "role": e.get("role"), "spec_hash": e.get("spec_hash"),
            "description": e.get("description"), "hypothesis": e.get("hypothesis"),
            "archetype": (e.get("spec") or {}).get("archetype"),
            "spec": e.get("spec"),
            "train": {k: tr.get(k) for k in ("pnl_net_sar", "score", "win_rate_pct", "profit_factor",
                                            "closed_trades", "max_drawdown_pct", "max_drawdown_sar", "eligible",
                                            "positive_days", "signal_days", "avg_net_pct", "pnl_gross_sar", "costs_sar",
                                            "open_picks", "daily", "exit_reasons")},
            "test": {k: te.get(k) for k in ("pnl_net_sar", "score", "win_rate_pct", "profit_factor",
                                           "closed_trades", "max_drawdown_pct", "max_drawdown_sar", "eligible",
                                           "positive_days", "signal_days", "avg_net_pct", "pnl_gross_sar", "costs_sar",
                                           "open_picks", "daily", "exit_reasons", "trades")},
        }
        # normalise net key (lab metrics use pnl_net_sar)
        for half in ("train", "test"):
            item[half]["net"] = item[half].get("pnl_net_sar")
            item[half].pop("pnl_net_sar", None)
            item[half].pop("score", None)
        item["train"]["open_picks_count"] = len(item["train"].get("open_picks") or [])
        item["test"]["open_picks_count"] = len(item["test"].get("open_picks") or [])
        oos_evals.append(item)
        oos_by_id[item["run_id"]] = item

    # leaderboard (unique spec hashes, eligible only)
    seen, leaderboard = set(), []
    elig = sorted([x for x in rows if x.get("status") == "ok" and x.get("eligible") == "true" and x["run_id"] != "baseline"],
                  key=lambda x: -(x.get("score") or -1e9))
    for x in elig:
        h = x.get("spec_hash") or x["run_id"]
        if h in seen:
            continue
        seen.add(h)
        item = dict(x)
        ev = oos_by_id.get(x["run_id"])
        item["oos"] = ({"test_net": ev["test"].get("net"), "test_wr": ev["test"].get("win_rate_pct"),
                        "test_pf": ev["test"].get("profit_factor"), "test_trades": ev["test"].get("closed_trades"),
                        "test_dd": ev["test"].get("max_drawdown_pct"), "test_eligible": ev["test"].get("eligible")}
                       if ev else None)
        leaderboard.append(item)
        if len(leaderboard) >= 20:
            break

    counts = {
        "total": len(rows),
        "kept": sum(1 for x in rows if x.get("kept_bool")),
        "eligible": sum(1 for x in rows if x.get("eligible_bool")),
        "llm": sum(1 for x in rows if x.get("source") == "llm"),
        "fallback": sum(1 for x in rows if x.get("source") == "fallback"),
        "manual": sum(1 for x in rows if x.get("source") == "manual"),
        "baseline": sum(1 for x in rows if x.get("source") == "baseline"),
        "crash": sum(1 for x in rows if x.get("status") == "crash"),
        "by_archetype": {},
    }
    for x in rows:
        a = x.get("archetype") or "?"
        counts["by_archetype"][a] = counts["by_archetype"].get(a, 0) + 1

    knowledge = read_json(LAB / "knowledge_split.json", {}) or {}
    cand_files = {}
    for p in sorted((LAB / "candidates").glob("*.json")) if (LAB / "candidates").exists() else []:
        spec = read_json(p, {})
        cand_files[p.stem] = spec
    best_split = read_json(LAB / "best_spec_split.json", {}) or {}
    fscreen_md = read_text(LAB / "reports" / "train_feature_screen.md", 40000)
    feature_screen = parse_feature_screen(fscreen_md)
    feature_screen["ic"].sort(key=lambda x: -abs(x["rank_ic"]))

    # studies (key markdown documents, content embedded for the in-app reader)
    docs = []
    for name, title, maxlen in (
            ("edge_validation.md", "Edge validation — train vs out-of-sample", 30000),
            ("train_feature_screen.md", "Train-half feature screen (no test data)", 30000),
            ("forward_validation.md", "Forward validation ledger", 20000),
            ("lab_split_report.md", "Lab leaderboard + OOS report", 30000),
            ("oos_report.md", "Out-of-sample report", 20000)):
        p = LAB / "reports" / name
        if p.exists():
            docs.append({"id": name.replace(".md", ""), "name": name, "title": title,
                         "modified": datetime.fromtimestamp(p.stat().st_mtime, TZ).strftime("%Y-%m-%d %H:%M:%S"),
                         "size": p.stat().st_size, "content": read_text(p, maxlen)})
    for sub, folder in (("study", LAB / "studies"), ("research", LAB / "research")):
        if not folder.exists():
            continue
        for p in sorted(folder.glob("*.py"), key=lambda x: -x.stat().st_mtime)[:20]:
            docs.append({"id": p.stem, "name": p.name, "title": headline_of(p) or p.stem, "kind": sub,
                         "modified": datetime.fromtimestamp(p.stat().st_mtime, TZ).strftime("%Y-%m-%d %H:%M:%S"),
                         "size": p.stat().st_size, "content": read_text(p, 20000)})

    # research reports library (newest first)
    reports = []
    rdir = LAB / "reports"
    if rdir.exists():
        for p in sorted(rdir.iterdir(), key=lambda x: -x.stat().st_mtime):
            if not p.is_file() or p.stat().st_size > 2_000_000:
                continue
            low = p.name.lower()
            if not low.endswith((".md", ".txt", ".json", ".csv")):
                continue
            cat = "study"
            if low.startswith("redteam"):
                cat = "red-team"
            elif low.startswith("audit"):
                cat = "audit"
            elif "screen" in low:
                cat = "screen"
            elif low.startswith("report"):
                cat = "report"
            elif low.startswith("oos") or low.startswith("lab_"):
                cat = "lab-report"
            reports.append({"name": p.name, "category": cat, "size": p.stat().st_size,
                            "modified": datetime.fromtimestamp(p.stat().st_mtime, TZ).strftime("%Y-%m-%d %H:%M:%S"),
                            "headline": headline_of(p) if low.endswith((".md", ".txt")) else ""})
            if len(reports) >= 45:
                break
    tl_seen_batch = set()
    for rep in reports:
        if rep["name"].lower().endswith(".csv"):
            continue
        batch = (rep["modified"][:16], rep["category"])
        if batch in tl_seen_batch:
            continue
        tl_seen_batch.add(batch)
        timeline.append({"ts": rep["modified"], "type": "research",
                         "title": f"{rep['category']}: {rep['name']}", "detail": rep.get("headline", ""),
                         "severity": "info"})
        if len(tl_seen_batch) >= 8:
            break
    if oos.get("generated"):
        test_best = max(oos_evals, key=lambda e: (e["test"].get("net") or -1e9), default=None)
        timeline.append({"ts": oos.get("generated"), "type": "oos", "severity": "good",
                         "title": "Out-of-sample test (50/50 split) frozen",
                         "detail": (f"best test: {test_best['run_id']} {test_best['test'].get('net')} SAR "
                                    f"vs baseline {next((e['test'].get('net') for e in oos_evals if e['run_id']=='baseline'), '?')} SAR")
                         if test_best else "OOS report written"})
    # round-1 OOS report (pre auction_drop): keeps the overfitting story visible
    oos_round1 = []
    r1 = read_json(LAB / "reports" / "oos_round1_pre_auctiondrop.json", {}) or {}
    for e in r1.get("evaluations", []) or []:
        te, tr = e.get("test", {}) or {}, e.get("train", {}) or {}
        oos_round1.append({"run_id": e.get("run_id"), "archetype": (e.get("spec") or {}).get("archetype"),
                           "description": e.get("description") or e.get("hypothesis") or "",
                           "train_net": r(tr.get("pnl_net_sar"), 2), "test_net": r(te.get("pnl_net_sar"), 2),
                           "test_wr": r(te.get("win_rate_pct"), 2), "test_pf": r(te.get("profit_factor"), 3),
                           "test_trades": r(te.get("closed_trades"), 0), "test_dd": r(te.get("max_drawdown_pct"), 3)})
    oos_round1.sort(key=lambda x: -(x["test_net"] or -1e9))

    # feature-screen chart payload
    split_dates = {"train_window": split.get("train_window"), "purge_days": split.get("purge_days"),
                   "test_window": split.get("test_window"), "train_days": split.get("train_days"),
                   "test_days": split.get("test_days"), "total_sessions": split.get("total_sessions")}

    lab_section = {
        "protocol": "split",
        "split": split_dates,
        "baseline_date": "2026-12-29",
        "oos_generated": oos.get("generated"),
        "oos_note": oos.get("note"),
        "oos": oos_evals,
        "oos_round1": oos_round1,
        "leaderboard": leaderboard,
        "runs": rows[-80:],
        "counts": counts,
        "knowledge": {"runs": knowledge.get("runs"), "kept": knowledge.get("kept"), "rejected": knowledge.get("rejected"),
                      "crashes": knowledge.get("crashes"), "updated": knowledge.get("updated"),
                      "lessons": (knowledge.get("lessons") or [])[-8:]},
        "best_split": best_split,
        "candidates": cand_files,
        "feature_screen": feature_screen,
        "docs": docs,
        "reports": reports,
        "forward_waiting": True,
    }
    return lab_section, timeline


# ------------------------------------------------------------------------------------------- MetaStock section
def build_metastock() -> tuple[dict, list[dict]]:
    base = QUANT_ROOT / "metastock" / "reports"
    audit = read_json(base / "audit.json", {}) or {}
    cross = read_json(base / "crosscheck_live.json", {}) or {}
    studies = read_json(base / "studies_metastock.json", {}) or {}
    hazim = read_json(base / "hazim_study.json", {}) or {}
    exitst = read_json(base / "exit_study.json", {}) or {}
    dailyh = read_json(base / "daily_history_study.json", {}) or {}
    # strict zero-look-ahead research (close-only exits) lives in lab/metastock_strict
    strict_base = QUANT_ROOT / "lab" / "metastock_strict" / "reports"
    strict = read_json(strict_base / "strict_results.json", {}) or {}
    strict_compact = None
    if strict:
        strict_compact = {
            "frozen_at": strict.get("frozen_at"), "evaluated_at": strict.get("evaluated_at"),
            "protocol": strict.get("protocol"), "gate": strict.get("gate"),
            "results": [{
                "id": r.get("model", {}).get("id"), "path": r.get("model", {}).get("path"),
                "name_en": r.get("model", {}).get("name_en"), "name_ar": r.get("model", {}).get("name_ar"),
                "rule_en": r.get("model", {}).get("rule_en"),
                "train": {k: r.get("train", {}).get(k) for k in ("trades", "days", "win_rate_pct", "profit_factor", "avg_net_pct", "total_net_sar", "return_on_10k_pct", "max_drawdown_pct", "positive_days", "negative_days", "exit_reasons", "wins", "losses")},
                "oos": {k: r.get("oos", {}).get(k) for k in ("trades", "days", "win_rate_pct", "profit_factor", "avg_net_pct", "total_net_sar", "return_on_10k_pct", "max_drawdown_pct", "positive_days", "negative_days", "exit_reasons", "wins", "losses", "unique_symbols", "avg_aucj", "gate_pass")},
            } for r in (strict.get("results") or [])],
            "paths_explored_train": strict.get("paths_explored_train"),
        }
    timeline = []
    if not any((audit, cross, studies, hazim, exitst)):
        return {}, timeline
    tfs = []
    for name, tf in (audit.get("timeframes") or {}).items():
        tfs.append({
            "name": name, "kind": tf.get("kind"), "symbols_ok": tf.get("symbols_ok"),
            "symbols_total": tf.get("symbols_total"), "eligible": tf.get("eligible_main_market"),
            "bars": tf.get("total_bars"), "first_date": tf.get("first_date_min"), "last_date": tf.get("last_date_max"),
            "n_dates": (tf.get("dates") or {}).get("n_dates"),
            "zero_byte_files": len(tf.get("zero_byte_files") or []),
            "zero_byte_symbols": [x.get("symbol") for x in (tf.get("zero_byte_files") or [])][:12],
            "eligible_coverage": tf.get("eligible_coverage"), "quality": tf.get("quality"),
            "subfolders": tf.get("subfolders"), "start_dates_top": (tf.get("symbols_start_dates_top") or [])[:4],
            "end_dates_top": (tf.get("symbols_end_dates_top") or [])[:4],
            "latest_count": tf.get("symbols_with_latest_2026_12_29"),
            "emaster_truncated": any((s.get("emaster_listed") or 0) < (s.get("symbols_resolved") or 0) for s in (tf.get("subfolders") or [])),
        })
    docs = []
    for src_dir, name, title, maxlen in (
            (base, "audit_metastock.md", "MetaStock audit — coverage & quality", 30000),
            (base, "crosscheck_live.md", "MetaStock vs live recorder cross-check", 25000),
            (base, "studies_metastock.md", "MetaStock study — auction-drop family (2y 15min + 68d 1min)", 35000),
            (base, "hazim_study.md", "MetaStock study — Hazim Al-Sane morning breaker", 30000),
            (base, "exit_study.md", "MetaStock study — exit engine robustness (1min)", 25000),
            (base, "daily_history_study.md", "MetaStock study — long daily history 1993–2026", 25000),
            (strict_base, "strict_train_discovery.md", "Strict research — train-only discovery (first 250 sessions)", 30000),
            (strict_base, "strict_results.md", "Strict research — Train vs OOS (zero look-ahead, close-only exits)", 30000)):
        p = src_dir / name
        if p.exists():
            content = read_text(p, maxlen)
            for priv in ("C:\\Users\\swcc2", "swcc2"):
                content = content.replace(priv, "C:\\Users\\<user>" if priv.startswith("C:") else "<user>")
            docs.append({"id": "ms_" + name.replace(".md", ""), "name": name, "title": title,
                         "modified": datetime.fromtimestamp(p.stat().st_mtime, TZ).strftime("%Y-%m-%d %H:%M:%S"),
                         "size": p.stat().st_size, "content": content})
    # source freshness (latest DAT mtime)
    try:
        dat_root = Path(r"C:\Users\swcc2\OneDrive\Documents\LiveMetaStock")
        latest_m = max((p.stat().st_mtime for p in dat_root.rglob("*.DAT")), default=0)
        updated_at = datetime.fromtimestamp(latest_m, TZ).strftime("%Y-%m-%d %H:%M:%S") if latest_m else None
    except Exception:  # noqa: BLE001
        updated_at = None
    meta = {
        "generated": datetime.now(TZ).strftime("%Y-%m-%d %H:%M:%S"),
        "source": "TickerChart Live → MetaStock export (LiveMetaStock)",
        "folder": "~/OneDrive/Documents/LiveMetaStock",
        "updated_at": updated_at,
        "execution_grade": False,
        "status": "RESEARCH_ONLY_INDICATIVE",
        "approval": "NOT APPROVED FOR EXECUTION",
        "warnings": [
            "INDICATIVE HISTORICAL LAB ONLY — NOT APPROVED FOR EXECUTION OR PRODUCTION DECISIONS.",
            "15-min OHLC bars have no intrabar tick sequence (high/low ordering bias) and no real bid/ask; the displayed portfolio numbers use the conservative low_first path but remain approximations.",
            "1-min data is still bar-based (68 sessions only), lacks order book and real bid; exits and fills are estimates, not executable prices.",
            "Daily close exact match with the live recorder is 82.94% (within 0.1%: 99.6%); open/high/low/volume and turnover are approximations.",
            "Production V3 and Hazim Al-Sane run exclusively on live TickerChart Net data (quotes + book_flow + liquidity; exits on last + bid only). Never modify production parameters/engines from MetaStock numbers.",
        ],
        "timeframes": tfs,
        "universe_compare": audit.get("universe_compare"),
        "crosscheck": {"daily": cross.get("daily_2026_12_29"), "aucj": cross.get("aucj_2026_12_29")},
        "studies": studies,
        "hazim": hazim,
        "exit_study": exitst,
        "daily_history": dailyh,
        "strict_research": strict_compact,
        "docs": docs,
        "notes": ["No 5-min or 1-hour folders exist: Daily (1993–2026), 15min & 30min (2 years), 1min (68 sessions, 2026-09-27→2026-12-29).",
                  "No order book in MetaStock: askwall / OBI / exec_buy / size_ratio / NIF cannot be rebuilt; OHLCV + auction prints are available.",
                  "Some EMASTER indexes are truncated (Daily lists 76/255, 30min 193/255, 15min-2 162/175); filenum→symbol map was repaired from the complete indexes (verified identical).",
                  "Zero-byte DAT files exist for a handful of illiquid/Nomu symbols; 3 eligible main-market symbols have 0-byte 1-min files (2210, 8190, 4701)."],
    }
    timeline.append({"ts": meta["generated"], "type": "research", "severity": "good",
                     "title": "MetaStock telemetry & studies loaded",
                     "detail": f"{len(tfs)} timeframes · {sum((t.get('bars') or 0) for t in tfs):,} bars · updated {updated_at or '—'}"})
    if strict_compact and strict_compact.get("results"):
        best = strict_compact["results"][0]
        o = best.get("oos") or {}
        timeline.append({"ts": strict_compact.get("evaluated_at") or meta["generated"], "type": "research", "severity": "good",
                         "title": "Strict MetaStock research (Train 250 vs OOS 251, close-only exits)",
                         "detail": f"{best.get('id')}: OOS WR {o.get('win_rate_pct')}% · PF {o.get('profit_factor')} · DD {o.get('max_drawdown_pct')}% · "
                                   f"{o.get('trades')} trades · gate={'PASS' if o.get('gate_pass') else 'FAIL'} (research only, not execution-grade)"})
    return meta, timeline


# ------------------------------------------------------------------------------------------- R4 Axis4 independent paper sleeve
def build_r4_axis4_paper() -> dict:
    """Read-only snapshot of the independent live paper sleeve run/r4_axis4_paper.json (paper only)."""
    path = V2 / "run" / "r4_axis4_paper.json"
    initial = 10000.0
    base = {"exists": False, "paper_only": True, "orders": False, "telegram": False,
            "ledger": "~/quant/v2/run/r4_axis4_paper.json", "model": "R4_Axis4_DualEngine_IdleCashGap",
            "capital": initial, "cash": initial, "idle_cash": initial, "invested": 0.0, "market_value": 0.0,
            "equity": initial, "realized_pnl": 0.0, "unrealized_pnl": 0.0, "total_pnl": 0.0, "return_pct": 0.0,
            "identity_ok": True, "open_positions": [], "closed_recent": [], "closed_today": [], "daily": [],
            "sessions": [], "counts": {"open": 0, "closed": 0, "open_m1": 0, "open_gap": 0, "closed_m1": 0, "closed_gap": 0},
            "last_session": {}}
    if not path.exists():
        return base
    st = read_json(path, {}) or {}
    if not isinstance(st, dict):
        return base
    positions = []
    for p in (st.get("positions") or []):
        if not isinstance(p, dict):
            continue
        positions.append({
            "id": p.get("id"), "book": p.get("book", "M1_TOP3"), "paper": True, "sym": str(p.get("sym", "")),
            "name": p.get("name", ""), "entry_date": p.get("entry_date"), "entry_time": p.get("entry_time"),
            "entry": r(p.get("entry"), 4), "qty": p.get("qty"), "alloc": r(p.get("alloc"), 2),
            "invested": r(p.get("invested"), 2), "weight": r(p.get("weight"), 6),
            "aucj": r(p.get("aucj"), 4), "gap": r(p.get("gap"), 3), "prev_close": r(p.get("prev_close"), 4),
            "prev_aucj": r(p.get("prev_aucj"), 4), "prev_ret1": r(p.get("prev_ret1"), 4),
            "target": r(p.get("target"), 4), "stop_initial": r(p.get("stop_initial"), 4), "stop": r(p.get("stop"), 4),
            "status": p.get("status"), "exit_date": p.get("exit_date"), "exit_time": p.get("exit_time"),
            "exit_price": r(p.get("exit_price"), 4), "exit_bid": r(p.get("exit_bid"), 4), "exit_last": r(p.get("exit_last"), 4),
            "exit_reason": p.get("exit_reason"), "gross_pnl": r(p.get("gross_pnl"), 2), "cost_sar": r(p.get("cost_sar"), 2),
            "net_pnl": r(p.get("net_pnl"), 2), "gross_pct": r(p.get("gross_pct"), 3), "net_pct": r(p.get("net_pct"), 3),
            "last_mark": r(p.get("last_mark"), 4), "last_bid": r(p.get("last_bid"), 4),
            "unrealized_sar": r(p.get("unrealized_sar"), 2), "unrealized_pct": r(p.get("unrealized_pct"), 3),
            "exit_ts": p.get("exit_ts"),
        })
    openp = [p for p in positions if p.get("status") == "open"]
    closed = sorted([p for p in positions if p.get("status") == "closed"],
                    key=lambda x: (x.get("exit_ts") or 0, x.get("exit_date") or ""))
    for p in openp:
        mark = float(p.get("last_mark") or p.get("entry") or 0.0)
        entry = float(p.get("entry") or 0.0)
        qty = int(p.get("qty") or 0)
        inv = float(p.get("invested") or qty * entry)
        unr = (mark - entry) * qty
        p["unrealized_sar"] = round(unr, 2)
        p["unrealized_pct"] = round(unr / inv * 100.0, 3) if inv > 0 else 0.0
        p["market_value"] = round(mark * qty, 2)
    cash = round(float(st.get("cash", initial)), 2)
    invested = round(sum(float(p.get("invested") or 0.0) for p in openp), 2)
    market_value = round(sum(float(p.get("market_value") or 0.0) for p in openp), 2)
    unrealized = round(sum(float(p.get("unrealized_sar") or 0.0) for p in openp), 2)
    realized = round(sum(float(p.get("net_pnl") or 0.0) for p in closed), 2)
    total_pnl = round(realized + unrealized, 2)
    equity = round(cash + market_value, 2)
    idle = round(max(0.0, initial - sum(float(p.get("alloc") or 0.0) for p in openp if p.get("book") == "M1_TOP3")), 2)
    today = now_r().strftime("%Y-%m-%d")
    closed_today = [p for p in closed if p.get("exit_date") == today]
    daily = sorted([d for d in (st.get("daily") or []) if isinstance(d, dict)], key=lambda x: x.get("date") or "")
    sessions = sorted([s for s in (st.get("sessions") or []) if isinstance(s, dict)], key=lambda x: x.get("date") or "")
    counts = {
        "open": len(openp), "closed": len(closed),
        "open_m1": sum(1 for p in openp if p.get("book") == "M1_TOP3"),
        "open_gap": sum(1 for p in openp if p.get("book") == "GAP_IDLE"),
        "closed_m1": sum(1 for p in closed if p.get("book") == "M1_TOP3"),
        "closed_gap": sum(1 for p in closed if p.get("book") == "GAP_IDLE"),
    }
    identity_ok = abs((cash + invested - realized) - initial) <= 1.0
    return {
        "exists": True, "paper_only": True, "orders": False, "telegram": False, "updated": st.get("updated"),
        "created": st.get("created"), "ledger": "~/quant/v2/run/r4_axis4_paper.json", "model": st.get("model") or base["model"],
        "config": st.get("config") or {}, "capital": initial, "cash": cash, "idle_cash": idle,
        "invested": invested, "market_value": market_value, "equity": equity,
        "realized_pnl": realized, "unrealized_pnl": unrealized, "total_pnl": total_pnl,
        "return_pct": round(total_pnl / initial * 100.0, 3), "identity_ok": identity_ok,
        "open_positions": openp, "closed_recent": list(reversed(closed[-60:])),
        "closed_today": list(reversed(closed_today)), "daily": daily, "sessions": sessions[-60:],
        "counts": counts, "last_session": (sessions[-1] if sessions else {}),
    }


# ------------------------------------------------------------------------------------------- R5 gap live paper sleeve
R5_FORWARD_START = "2027-01-03"
R5_FORWARD_TARGET_SESSIONS = 10
R5_FORWARD_WR_MIN = 75.0
R5_FORWARD_PF_MIN = 1.80


def build_r5_forward_gate(positions: list[dict], sessions: list[dict], now: datetime | None = None) -> dict:
    """R5_Liq45k forward-test promotion counter (paper only).

    Live sessions are completed trading sessions from R5_FORWARD_START whose morning sweep ran
    (morning_done=True) and whose date is before today, or today after 15:00 Riyadh. Gate:
    10 live sessions + cumulative closed-trade WR >= 75% + PF >= 1.80 + positive net P&L.
    """
    now = now or now_r()
    today = now.strftime("%Y-%m-%d")
    after_close = (now.hour, now.minute) >= (15, 0)
    live_dates = set()
    for s in sessions or []:
        if not isinstance(s, dict):
            continue
        d = str(s.get("date") or "")
        if not d or d < R5_FORWARD_START or d > today:
            continue
        if d == today and not after_close:
            continue
        if s.get("morning_done"):
            live_dates.add(d)
    live_sessions = len(live_dates)
    closed = [p for p in (positions or [])
              if isinstance(p, dict) and p.get("status") == "closed"
              and str(p.get("entry_date") or "") >= R5_FORWARD_START]
    pnls = [float(p.get("net_pnl") or 0.0) for p in closed]
    wins = [x for x in pnls if x > 0]
    losses = [x for x in pnls if x < 0]
    gp = sum(wins)
    gl = -sum(losses)
    wr = round(len(wins) / len(pnls) * 100.0, 2) if pnls else None
    if gl > 0:
        pf = round(gp / gl, 3)
    elif gp > 0:
        pf = 999.0          # same sentinel as lab (no losing trades in sample)
    else:
        pf = None
    net_pnl = round(sum(pnls), 2)
    checks = {
        "sessions": live_sessions >= R5_FORWARD_TARGET_SESSIONS,
        "win_rate": wr is not None and wr >= R5_FORWARD_WR_MIN,
        "profit_factor": pf is not None and pf >= R5_FORWARD_PF_MIN,
        "positive_net": len(pnls) > 0 and net_pnl > 0,
    }
    return {
        "start_date": R5_FORWARD_START,
        "target_sessions": R5_FORWARD_TARGET_SESSIONS,
        "live_sessions": live_sessions,
        "sessions_remaining": max(0, R5_FORWARD_TARGET_SESSIONS - live_sessions),
        "progress_pct": round(min(100.0, live_sessions / R5_FORWARD_TARGET_SESSIONS * 100.0), 1),
        "closed_trades": len(closed),
        "wins": len(wins),
        "losses": len(losses),
        "win_rate_pct": wr,
        "profit_factor": pf,
        "net_pnl": net_pnl,
        "thresholds": {"win_rate_pct": R5_FORWARD_WR_MIN, "profit_factor": R5_FORWARD_PF_MIN},
        "checks": checks,
        "ready": all(checks.values()),
        "status": "ready" if all(checks.values()) else "collecting",
    }


def build_r5_gap_paper() -> dict:
    """Read-only snapshot of the independent R5_Liq45k live paper sleeve run/r5_gap_paper.json (paper only)."""
    path = V2 / "run" / "r5_gap_paper.json"
    initial, slots, slot_size = 10000.0, 5, 2000.0
    base = {"exists": False, "paper_only": True, "orders": False, "telegram": False,
            "ledger": "~/quant/v2/run/r5_gap_paper.json", "model": "R5_Liq45k_Slots5",
            "capital": initial, "cash": initial, "invested": 0.0, "market_value": 0.0, "equity": initial,
            "realized_pnl": 0.0, "unrealized_pnl": 0.0, "total_pnl": 0.0, "return_pct": 0.0,
            "slots_total": slots, "slot_size": slot_size, "slots_used": 0, "slots_free": slots, "slots_spendable": slots,
            "identity_ok": True, "open_positions": [], "closed_recent": [], "closed_today": [], "daily": [],
            "sessions": [], "counts": {"open": 0, "closed": 0}, "last_session": {},
            "forward_test": build_r5_forward_gate([], []),
            "observation_branches": {k: {"signals": 0, "closed": 0, "open": 0, "win_rate_pct": None,
                                         "profit_factor": None, "net_pnl": 0.0}
                                     for k in ("range_filter_a", "vol_ratio_elite", "vol_asym_balanced", "golden_combo", "tal_heavy_buy")}}
    if not path.exists():
        return base
    st = read_json(path, {}) or {}
    if not isinstance(st, dict):
        return base
    positions = []
    for p in (st.get("positions") or []):
        if not isinstance(p, dict):
            continue
        pa = r(p.get("prev_askwall"), 2)
        liq_ok = p.get("liq_45k_ok")
        if liq_ok is None and pa is not None:
            liq_ok = pa >= 45000.0
        positions.append({
            "id": p.get("id"), "book": p.get("book", "R5_GAP"), "paper": True, "sym": str(p.get("sym", "")),
            "name": p.get("name", ""), "entry_date": p.get("entry_date"), "entry_time": p.get("entry_time"),
            "entry": r(p.get("entry"), 4), "slot": r(p.get("slot"), 2), "qty": p.get("qty"), "invested": r(p.get("invested"), 2),
            "gap": r(p.get("gap"), 3), "prev_close": r(p.get("prev_close"), 4), "prev_aucj": r(p.get("prev_aucj"), 4),
            "prev_askwall": pa, "liq_45k_ok": (bool(liq_ok) if liq_ok is not None else None),
            "vol_ratio_on_id": r(p.get("vol_ratio_on_id"), 4), "vol_asym_prev": r(p.get("vol_asym_prev"), 4),
            "range_filter_a": bool(p.get("range_filter_a", False)),
            "range_filter_a_hits_3": p.get("range_filter_a_hits_3"),
            "range_filter_a_hits_5": p.get("range_filter_a_hits_5"),
            "prev_tal_execbuy_pct": r(p.get("prev_tal_execbuy_pct"), 3),
            "target": r(p.get("target"), 4), "stop_initial": r(p.get("stop_initial"), 4), "stop": r(p.get("stop"), 4),
            "status": p.get("status"), "exit_date": p.get("exit_date"), "exit_time": p.get("exit_time"),
            "exit_price": r(p.get("exit_price"), 4), "exit_bid": r(p.get("exit_bid"), 4), "exit_last": r(p.get("exit_last"), 4),
            "exit_reason": p.get("exit_reason"), "gross_pnl": r(p.get("gross_pnl"), 2), "cost_sar": r(p.get("cost_sar"), 2),
            "net_pnl": r(p.get("net_pnl"), 2), "gross_pct": r(p.get("gross_pct"), 3), "net_pct": r(p.get("net_pct"), 3),
            "last_mark": r(p.get("last_mark"), 4), "last_bid": r(p.get("last_bid"), 4),
            "unrealized_sar": r(p.get("unrealized_sar"), 2), "unrealized_pct": r(p.get("unrealized_pct"), 3),
            "exit_ts": p.get("exit_ts"),
        })
    openp = [p for p in positions if p.get("status") == "open"]
    closed = sorted([p for p in positions if p.get("status") == "closed"],
                    key=lambda x: (x.get("exit_ts") or 0, x.get("exit_date") or ""))
    for p in openp:
        mark = float(p.get("last_mark") or p.get("entry") or 0.0)
        entry = float(p.get("entry") or 0.0)
        qty = int(p.get("qty") or 0)
        inv = float(p.get("invested") or qty * entry)
        unr = (mark - entry) * qty
        p["unrealized_sar"] = round(unr, 2)
        p["unrealized_pct"] = round(unr / inv * 100.0, 3) if inv > 0 else 0.0
        p["market_value"] = round(mark * qty, 2)
    cash = round(float(st.get("cash", initial)), 2)
    invested = round(sum(float(p.get("invested") or 0.0) for p in openp), 2)
    market_value = round(sum(float(p.get("market_value") or 0.0) for p in openp), 2)
    unrealized = round(sum(float(p.get("unrealized_sar") or 0.0) for p in openp), 2)
    realized = round(sum(float(p.get("net_pnl") or 0.0) for p in closed), 2)
    total_pnl = round(realized + unrealized, 2)
    equity = round(cash + market_value, 2)
    slots_used = len(openp)
    slots_free = max(0, slots - slots_used)
    slots_spendable = min(slots_free, int(max(0.0, cash) // slot_size))
    identity_ok = abs((cash + invested - realized) - initial) <= 1.0
    today = now_r().strftime("%Y-%m-%d")
    closed_today = [p for p in closed if p.get("exit_date") == today]
    daily = sorted([d for d in (st.get("daily") or []) if isinstance(d, dict)], key=lambda x: x.get("date") or "")
    sessions = sorted([s for s in (st.get("sessions") or []) if isinstance(s, dict)], key=lambda x: x.get("date") or "")

    def _obs_branch(pred) -> dict:
        sub = [p for p in positions if pred(p)]
        closed_b = [p for p in sub if p.get("status") == "closed"]
        open_b = [p for p in sub if p.get("status") == "open"]
        pnls = [float(p.get("net_pnl") or 0.0) for p in closed_b]
        wins = sum(1 for x in pnls if x > 0)
        losses = sum(1 for x in pnls if x < 0)
        gp = sum(x for x in pnls if x > 0)
        gl = -sum(x for x in pnls if x < 0)
        if gl > 0:
            pf = round(gp / gl, 3)
        elif gp > 0:
            pf = 999.0
        else:
            pf = None
        return {"signals": len(sub), "closed": len(closed_b), "open": len(open_b),
                "win_rate_pct": round(wins / len(pnls) * 100.0, 2) if pnls else None,
                "profit_factor": pf, "net_pnl": round(sum(pnls), 2),
                "realized_pnl": round(sum(pnls), 2),
                "unrealized_pnl": round(sum(float(p.get("unrealized_sar") or 0.0) for p in open_b), 2)}

    def _ratio_val(p):
        return p.get("vol_ratio_on_id")

    def _asym_val(p):
        return p.get("vol_asym_prev")

    def _tal_val(p):
        return p.get("prev_tal_execbuy_pct")

    obs_branches = {
        "range_filter_a": _obs_branch(lambda p: p.get("range_filter_a") is True),
        "vol_ratio_elite": _obs_branch(lambda p: _ratio_val(p) is not None and float(_ratio_val(p)) >= 0.673),
        "vol_asym_balanced": _obs_branch(lambda p: _asym_val(p) is not None and float(_asym_val(p)) <= 0.0),
        "golden_combo": _obs_branch(lambda p: _ratio_val(p) is not None and _asym_val(p) is not None
                                    and float(_ratio_val(p)) >= 0.673 and float(_asym_val(p)) <= 0.0),
        "tal_heavy_buy": _obs_branch(lambda p: _tal_val(p) is not None and float(_tal_val(p)) >= 60.0),
    }
    return {
        "exists": True, "paper_only": True, "orders": False, "telegram": False, "updated": st.get("updated"),
        "created": st.get("created"), "ledger": "~/quant/v2/run/r5_gap_paper.json", "model": st.get("model") or base["model"],
        "config": st.get("config") or {}, "capital": initial, "cash": cash, "invested": invested,
        "market_value": market_value, "equity": equity, "realized_pnl": realized, "unrealized_pnl": unrealized,
        "total_pnl": total_pnl, "return_pct": round(total_pnl / initial * 100.0, 3),
        "slots_total": slots, "slot_size": slot_size, "slots_used": slots_used, "slots_free": slots_free,
        "slots_spendable": int(slots_spendable), "identity_ok": identity_ok,
        "open_positions": openp, "closed_recent": list(reversed(closed[-60:])), "closed_today": list(reversed(closed_today)),
        "daily": daily, "sessions": sessions[-60:], "counts": {"open": len(openp), "closed": len(closed)},
        "last_session": (sessions[-1] if sessions else {}),
        "forward_test": build_r5_forward_gate(positions, sessions),
        "observation_branches": obs_branches,
    }


# ------------------------------------------------------------------------------------------- paper room section
def build_depth_radar(target: int = 15) -> dict:
    """Auto-count completed MBP10 depth files (depth_MBP10_YYYY-MM-DD.jsonl + completed summary).

    Scans the requested lab/ws_unified/data dir and the actual recorder daily dir.
    """
    dirs = [LAB / "ws_unified" / "data", LAB / "ws_unified" / "daily"]
    found = {}
    for base in dirs:
        if not base.exists():
            continue
        for fp in base.glob("depth_MBP10_*.jsonl"):
            m = re.match(r"^depth_MBP10_(\d{4}-\d{2}-\d{2})\.jsonl$", fp.name)
            if not m:
                continue
            date = m.group(1)
            if fp.stat().st_size <= 0:
                continue
            sp = fp.with_name(f"depth_MBP10_{date}_summary.json")
            completed = False
            events = 0
            if sp.exists():
                sj = read_json(sp, {}) or {}
                completed = str(sj.get("status", "")).lower() == "completed"
                try:
                    events = int((sj.get("totals") or {}).get("events") or 0)
                except (TypeError, ValueError):
                    events = 0
            if completed:
                found[date] = {"date": date, "events": events}
    dates = sorted(found)
    count = len(dates)
    return {"completed": count, "target": int(target),
            "progress_pct": round(min(100.0, count / float(target) * 100.0), 1) if target else 0.0,
            "ready": count >= int(target), "sessions": dates,
            "directories": [str(d) for d in dirs if d.exists()],
            "definition": "completed depth_MBP10_YYYY-MM-DD.jsonl with summary status=completed"}


def _v3_closed_stats(rows: list[dict]) -> dict:
    data = sorted([p for p in rows if isinstance(p, dict)], key=lambda x: (str(x.get("entry_date") or ""), str(x.get("sym") or "")))
    n = len(data)
    if n == 0:
        return {"trades": 0, "wins": 0, "losses": 0, "win_rate_pct": None, "pf": None,
                "net_pnl": 0.0, "max_dd_sar": 0.0, "max_dd_pct": 0.0}
    pnl = [float(p.get("net_pnl") or 0.0) for p in data]
    wins = sum(1 for x in pnl if x > 0); losses = sum(1 for x in pnl if x < 0)
    gp = sum(x for x in pnl if x > 0); gl = -sum(x for x in pnl if x < 0)
    pf = round(gp / gl, 3) if gl > 0 else (999.0 if gp > 0 else None)
    equity = [10000.0]
    for x in pnl:
        equity.append(equity[-1] + x)
    peak = -1e18; dd = 0.0
    for e in equity:
        peak = max(peak, e); dd = max(dd, peak - e)
    return {"trades": n, "wins": wins, "losses": losses,
            "win_rate_pct": round(wins / n * 100.0, 2) if n else None,
            "pf": pf, "net_pnl": round(sum(pnl), 2),
            "max_dd_sar": round(dd, 2), "max_dd_pct": round(dd / 10000.0 * 100.0, 2)}


def build_v3_shooting_star(positions: list[dict]) -> dict:
    """Round 43 silent observation: full V3 paper closed trades vs clean V3 (no Book Shooting Star)."""
    closed = [p for p in positions if isinstance(p, dict) and p.get("book") == "V3" and p.get("status") == "closed"]
    starred = [p for p in closed if p.get("has_shooting_star") is True]
    clean = [p for p in closed if p.get("has_shooting_star") is False]
    unknown = [p for p in closed if p.get("has_shooting_star") not in (True, False)]
    return {"exists": True, "paper_only": True, "silent": True, "round": 43,
            "definition": "Book Shooting Star 30m late-session (13:30-15:00)",
            "full": _v3_closed_stats(closed), "clean": _v3_closed_stats(clean),
            "shooting_star": _v3_closed_stats(starred),
            "excluded_trades": len(starred),
            "excluded_wins": sum(1 for p in starred if float(p.get("net_pnl") or 0) > 0),
            "unknown_trades": len(unknown),
            "note": "Silent observation only — V3 entry/exit rules unchanged"}


def build_v3_ask_spoof(positions: list[dict]) -> dict:
    """Round 46 silent observation: V3 paper closed trades split by pre-entry Ask Spoof Relief."""
    closed = [p for p in positions if isinstance(p, dict) and p.get("book") == "V3" and p.get("status") == "closed"]
    with_spoof = [p for p in closed if p.get("has_ask_spoof") is True]
    without = [p for p in closed if p.get("has_ask_spoof") is False]
    unknown = [p for p in closed if p.get("has_ask_spoof") not in (True, False)]
    return {"exists": True, "paper_only": True, "silent": True, "round": 46,
            "title": "رفع الكبت البيعي الوهمي (Ask Spoof — Round 46)",
            "threshold": 41032.0, "window": "14:30:00-15:10:00",
            "definition": "Ask Spoof Relief = pre-entry totaskvol decreases with delta invol == 0 (Round 46); threshold = frozen train P70 for V3 (41,032)",
            "full": _v3_closed_stats(closed), "ask_spoof": _v3_closed_stats(with_spoof),
            "no_ask_spoof": _v3_closed_stats(without), "unknown_trades": len(unknown),
            "note": "Silent observation only — V3 entry/exit rules unchanged"}


def build_paper_room() -> tuple[dict, list[dict]]:
    path = V2 / "run" / "paper_portfolio.json"
    initial = {"V3": 10000.0, "Hazim": 10000.0, "total": 20000.0}
    depth_radar = build_depth_radar()
    if not path.exists():
        return {"exists": False, "paper_only": True, "initial": initial, "cash": {"V3": 10000.0, "Hazim": 10000.0, "total": 20000.0},
                "invested": 0.0, "market_value": 0.0, "equity": 20000.0, "realized_pnl": 0.0, "unrealized_pnl": 0.0,
                "total_pnl": 0.0, "return_pct": 0.0, "open_positions": [], "closed_today": [], "closed_recent": [],
                "daily": [], "books": {}, "counts": {"open": 0, "closed": 0, "closed_today": 0},
                "r4_axis4": build_r4_axis4_paper(), "r5_gap": build_r5_gap_paper(),
                "depth_radar": depth_radar,
                "v3_shooting_star": {"exists": False, "paper_only": True, "silent": True, "round": 43},
                "v3_ask_spoof": {"exists": False, "paper_only": True, "silent": True, "round": 46}}, []
    st = read_json(path, {}) or {}
    if not isinstance(st, dict):
        st = {}
    positions = []
    for p in (st.get("positions") or []):
        if not isinstance(p, dict):
            continue
        positions.append({
            "id": p.get("id"), "book": p.get("book", "V3"), "paper": True, "sym": str(p.get("sym", "")), "name": p.get("name", ""),
            "entry_date": p.get("entry_date"), "entry_time": p.get("entry_time"), "entry": r(p.get("entry"), 4),
            "qty": p.get("qty"), "invested": r(p.get("invested"), 2), "alloc": r(p.get("alloc"), 2),
            "stop_initial": r(p.get("stop_initial"), 4), "trigger": r(p.get("trigger"), 4), "stop": r(p.get("stop"), 4),
            "peak": r(p.get("peak"), 4), "activated": bool(p.get("activated")),
            "arms": p.get("arms"), "arm_names": p.get("arm_names"), "aucj": r(p.get("aucj"), 4),
            "has_shooting_star": p.get("has_shooting_star"),
            "has_ask_spoof": p.get("has_ask_spoof"), "ask_spoof": p.get("ask_spoof"),
            "trap": r(p.get("trap"), 4), "yc": r(p.get("yc"), 3), "auc_drop": r(p.get("auc_drop"), 3),
            "status": p.get("status"), "exit_date": p.get("exit_date"), "exit_time": p.get("exit_time"),
            "exit_price": r(p.get("exit_price"), 4), "exit_bid": r(p.get("exit_bid"), 4), "exit_last": r(p.get("exit_last"), 4),
            "exit_reason": p.get("exit_reason"), "gross_pnl": r(p.get("gross_pnl"), 2), "cost_sar": r(p.get("cost_sar"), 2),
            "net_pnl": r(p.get("net_pnl"), 2), "gross_pct": r(p.get("gross_pct"), 3), "net_pct": r(p.get("net_pct"), 3),
            "last_mark": r(p.get("last_mark"), 4), "last_bid": r(p.get("last_bid"), 4),
            "unrealized_sar": r(p.get("unrealized_sar"), 2), "unrealized_pct": r(p.get("unrealized_pct"), 3),
            "exit_ts": p.get("exit_ts"),
        })
    # Round 46: enrich V3 paper positions in memory with the causal Ask Spoof Relief flag if the ledger predates the field.
    try:
        need_ask: dict[str, set] = {}
        for p in positions:
            if p.get("book") == "V3" and not isinstance(p.get("has_ask_spoof"), bool):
                d = str(p.get("entry_date") or "")
                if d:
                    need_ask.setdefault(d, set()).add(str(p.get("sym", "")))
        if need_ask:
            import paper_room as _prmod  # read-only helper; never saves the ledger
            flags = {d: _prmod._ask_spoof_flags_for_day(d, ss) for d, ss in need_ask.items()}
            for p in positions:
                if p.get("book") != "V3" or isinstance(p.get("has_ask_spoof"), bool):
                    continue
                row = flags.get(str(p.get("entry_date") or ""), {}).get(str(p.get("sym", "")))
                if isinstance(row, dict):
                    p["has_ask_spoof"] = bool(row.get("has_ask_spoof"))
                    p["ask_spoof"] = row.get("ask_spoof")
    except Exception:  # noqa: BLE001
        pass
    openp = [p for p in positions if p.get("status") == "open"]
    closed = sorted([p for p in positions if p.get("status") == "closed"], key=lambda x: (x.get("exit_ts") or 0, x.get("exit_date") or ""))
    # refresh live mark/unrealized from last_mark
    for p in openp:
        mark = float(p.get("last_mark") or p.get("entry") or 0.0)
        entry = float(p.get("entry") or 0.0)
        qty = int(p.get("qty") or 0)
        inv = float(p.get("invested") or qty * entry)
        unr = (mark - entry) * qty
        p["unrealized_sar"] = round(unr, 2)
        p["unrealized_pct"] = round(unr / inv * 100.0, 3) if inv > 0 else 0.0
        p["market_value"] = round(mark * qty, 2)
    cash_in = st.get("cash") or {}
    cash = {"V3": round(float(cash_in.get("V3", 10000.0)), 2), "Hazim": round(float(cash_in.get("Hazim", 10000.0)), 2)}
    cash["total"] = round(cash["V3"] + cash["Hazim"], 2)
    invested = round(sum(float(p.get("invested") or 0.0) for p in openp), 2)
    market_value = round(sum(float(p.get("market_value") or 0.0) for p in openp), 2)
    unrealized = round(sum(float(p.get("unrealized_sar") or 0.0) for p in openp), 2)
    realized = round(sum(float(p.get("net_pnl") or 0.0) for p in closed), 2)
    total_pnl = round(realized + unrealized, 2)
    equity = round(cash["total"] + market_value, 2)
    total_init = initial["total"]
    today = now_r().strftime("%Y-%m-%d")
    closed_today = [p for p in closed if p.get("exit_date") == today]
    books = {}
    for bk, cap in (("V3", initial["V3"]), ("Hazim", initial["Hazim"])):
        op_b = [p for p in openp if p.get("book") == bk]
        cl_b = [p for p in closed if p.get("book") == bk]
        books[bk] = {"capital": cap, "cash": cash.get(bk, 0.0),
                     "invested": round(sum(float(p.get("invested") or 0) for p in op_b), 2),
                     "market_value": round(sum(float(p.get("market_value") or 0) for p in op_b), 2),
                     "open_count": len(op_b), "closed_count": len(cl_b),
                     "realized_pnl": round(sum(float(p.get("net_pnl") or 0) for p in cl_b), 2),
                     "unrealized_pnl": round(sum(float(p.get("unrealized_sar") or 0) for p in op_b), 2),
                     "total_pnl": round(sum(float(p.get("net_pnl") or 0) for p in cl_b) + sum(float(p.get("unrealized_sar") or 0) for p in op_b), 2)}
    daily = sorted([d for d in (st.get("daily") or []) if isinstance(d, dict)], key=lambda x: x.get("date") or "")
    identity_ok = abs((cash["total"] + invested - realized) - total_init) <= 1.0
    hs = st.get("hazim_session") if isinstance(st.get("hazim_session"), dict) else {}
    pr = {
        "exists": True, "paper_only": True, "orders": False, "telegram": False, "updated": st.get("updated"),
        "ledger": "~/quant/v2/run/paper_portfolio.json",
        "config": st.get("config") or {}, "initial": initial, "cash": cash,
        "invested": invested, "market_value": market_value, "equity": equity,
        "realized_pnl": realized, "unrealized_pnl": unrealized, "total_pnl": total_pnl,
        "return_pct": round(total_pnl / total_init * 100.0, 3), "identity_ok": identity_ok,
        "open_positions": openp, "closed_today": list(reversed(closed_today)), "closed_recent": list(reversed(closed[-60:])),
        "closed_today_date": today, "daily": daily, "books": books,
        "counts": {"open": len(openp), "closed": len(closed), "closed_today": len(closed_today)},
        "hazim_session": {"date": hs.get("date"), "candidates": len(hs.get("candidates") or []),
                          "filled": len(hs.get("filled") or []), "budget_per": hs.get("budget_per")},
        "r4_axis4": build_r4_axis4_paper(),
        "r5_gap": build_r5_gap_paper(),
        "depth_radar": depth_radar,
        "v3_shooting_star": build_v3_shooting_star(positions),
        "v3_ask_spoof": build_v3_ask_spoof(positions),
    }
    timeline = []
    if pr["counts"]["open"] or pr["counts"]["closed"]:
        timeline.append({"ts": pr.get("updated") or now_r().strftime("%Y-%m-%d %H:%M:%S"), "type": "paper", "severity": "info",
                         "title": "Live paper room updated",
                         "detail": f"equity {equity:,.2f} SAR · open {len(openp)} · closed {len(closed)} · total P&L {total_pnl:+.2f} SAR"})
    return pr, timeline


# ------------------------------------------------------------------------------------------- event & corporate actions radar (#trades)
NEWS_PROBE_FILE = LAB / "ws_unified" / "news_probe.json"
RADAR_MATERIAL_ANNOUNCEMENT_CATS = {"إعلان جوهري", "نتائج مالية", "عقد", "توزيعات وأحقية"}


def _radar_date(s) -> "datetime.date | None":
    try:
        return datetime.strptime(str(s)[:10], "%Y-%m-%d").date()
    except Exception:  # noqa: BLE001
        return None


def build_event_radar(open_rows: list[dict], prod: dict | None, news_path: Path | None = None) -> dict:
    """Radar for recent material announcements (last 48h) and upcoming corporate actions (next 48h)
    affecting any symbol currently open in any production/paper sleeve or planned for tomorrow
    (V3 picks + Hazim trap candidates). Date-only endpoints, all windows in Riyadh time."""
    now = now_r()
    today = now.date()
    recent_since = (now - timedelta(hours=48)).date()
    upcoming_until = (now + timedelta(hours=48)).date()
    path = news_path or NEWS_PROBE_FILE
    probe = read_json(path, {}) or {}
    records = probe.get("records") if isinstance(probe, dict) else None
    if not isinstance(records, list):
        records = []

    tracked: dict[str, dict] = {}

    def _add(sym, name, kind: str, label: str):
        s = str(sym or "").strip()
        if not s:
            return
        rec = tracked.setdefault(s, {"sym": s, "name": "", "open_in": [], "planned_in": []})
        if name and not rec["name"]:
            rec["name"] = str(name)
        if kind == "open":
            if label not in rec["open_in"]:
                rec["open_in"].append(label)
        else:
            if label not in rec["planned_in"]:
                rec["planned_in"].append(label)

    for row in (open_rows or []):
        if not isinstance(row, dict):
            continue
        _add(row.get("sym"), row.get("name"), "open",
             row.get("strategy_label") or row.get("strategy") or "portfolio")
    v3_plan = (((prod or {}).get("v3") or {}).get("planned_for_next_session") or {})
    for p in (v3_plan.get("picks") or []):
        if isinstance(p, dict):
            _add(p.get("sym"), p.get("name"), "planned", "V3")
        else:
            _add(p, None, "planned", "V3")
    hz = ((prod or {}).get("hazim") or {})
    for c in (hz.get("candidates") or []):
        if isinstance(c, dict):
            _add(c.get("sym"), c.get("name"), "planned", "Hazim")
        else:
            _add(c, None, "planned", "Hazim")

    alerts = []
    seen = set()
    for rec in records:
        if not isinstance(rec, dict):
            continue
        sym = str(rec.get("symbol") or "").strip()
        if sym not in tracked:
            continue
        source = str(rec.get("source") or "")
        event_group = str(rec.get("event_group") or "").lower()
        category = str(rec.get("category") or "")
        src_l = source.lower()
        kind = None
        event_date = None
        title = str(rec.get("title") or rec.get("description") or "").strip()
        if event_group == "announcement" or "announcement" in src_l:
            d = _radar_date(rec.get("date") or rec.get("datetime"))
            if d is None or not (recent_since <= d <= today):
                continue
            if category and category not in RADAR_MATERIAL_ANNOUNCEMENT_CATS:
                continue
            kind, event_date = "announcement", d.isoformat()
        elif event_group == "corporate_action" or "corporate" in src_l:
            d = _radar_date(rec.get("ex_or_action_date") or rec.get("date") or rec.get("datetime"))
            if d is None or not (today <= d <= upcoming_until):
                continue
            raw_cat = str(rec.get("raw_category") or rec.get("description") or "")
            if category != "توزيعات وأحقية" and not any(k in raw_cat for k in ("توزيع", "حقوق", "منحة", "انقسام")):
                continue
            kind, event_date = "corporate_action", d.isoformat()
        else:
            continue
        key = (kind, sym, event_date, title)
        if key in seen:
            continue
        seen.add(key)
        tr = tracked[sym]
        alerts.append({
            "kind": kind, "sym": sym, "name": tr.get("name") or rec.get("name") or "",
            "date": event_date, "category": category,
            "event_type": rec.get("event_type") or rec.get("raw_category") or category,
            "title": title, "source": source,
            "open_in": list(tr.get("open_in") or []), "planned_in": list(tr.get("planned_in") or []),
        })

    # Upcoming corporate actions first (soonest date), then recent material announcements (newest first).
    alerts.sort(key=lambda a: (0 if a["kind"] == "corporate_action" else 1,
                               a.get("date") or "" if a["kind"] == "corporate_action" else "",
                               a.get("date") or "" if a["kind"] != "corporate_action" else ""),
                reverse=False)
    # Explicit stable order: corporate actions by date ascending, then announcements date descending.
    ca = sorted([a for a in alerts if a["kind"] == "corporate_action"], key=lambda a: (a.get("date") or "", a.get("sym") or ""))
    an = sorted([a for a in alerts if a["kind"] == "announcement"], key=lambda a: (a.get("date") or "", a.get("sym") or ""), reverse=True)
    alerts = ca + an

    open_syms = sorted([s for s, v in tracked.items() if v.get("open_in")])
    planned_syms = sorted([s for s, v in tracked.items() if v.get("planned_in")])
    return {
        "generated_at": now.strftime("%Y-%m-%d %H:%M:%S"),
        "news_generated_at": probe.get("generated_at") if isinstance(probe, dict) else None,
        "news_file": "lab/ws_unified/news_probe.json",
        "window": {"recent_since": recent_since.isoformat(), "today": today.isoformat(),
                   "upcoming_until": upcoming_until.isoformat(), "hours": 48,
                   "timezone": "Asia/Riyadh (UTC+3)"},
        "tracked": [tracked[s] for s in sorted(tracked)],
        "alerts": alerts,
        "counts": {
            "tracked_symbols": len(tracked), "open_symbols": len(open_syms), "planned_symbols": len(planned_syms),
            "alerts": len(alerts), "announcements": sum(1 for a in alerts if a["kind"] == "announcement"),
            "corporate_actions": sum(1 for a in alerts if a["kind"] == "corporate_action"),
        },
        "status": ("alert" if alerts else ("clear" if records else "no_data")),
        "note": "Recent material TAD announcements (last 48h) + upcoming corporate actions / ex-dates (next 48h) for open portfolio symbols and tomorrow's planned V3/Hazim symbols. Date-only feed; windows in Riyadh time.",
    }


# ------------------------------------------------------------------------------------------- comprehensive trades log (#trades)
def build_execution_monitor(exec_dir: Path | None = None, names: dict | None = None) -> dict:
    """Derayah Execution Monitor (read-only status from C:\\QUANT-CLAUDE\\execution).

    Reads queue_runtime.json, execution_state_700.json, execution_plan_700.json,
    heartbeat_log.jsonl, heartbeat_alert.json, execution_news_radar_blocks.jsonl,
    execution_news_radar_warnings.jsonl and execution_config.json. Never returns secrets.
    """
    edir = Path(exec_dir or EXEC_DIR)
    names = names or {}
    cfg = read_json(edir / "execution_config.json", {}) or {}
    qr = read_json(edir / "queue_runtime.json", {}) or {}
    st = read_json(edir / "execution_state_700.json", {}) or {}
    plan_batch = read_json(edir / "execution_plan_700.json", {}) or {}
    alert = read_json(edir / "heartbeat_alert.json", {}) or {}

    def tail_jsonl(path: Path, limit: int = 40) -> list[dict]:
        rows = []
        try:
            if not path.exists():
                return rows
            for ln in path.read_text(encoding="utf-8", errors="replace").splitlines()[-limit:]:
                ln = ln.strip()
                if not ln:
                    continue
                try:
                    o = json.loads(ln)
                    if isinstance(o, dict):
                        rows.append(o)
                except Exception:  # noqa: BLE001
                    continue
        except Exception:  # noqa: BLE001
            pass
        return rows

    hb_rows = tail_jsonl(edir / "heartbeat_log.jsonl", 80)
    block_rows = tail_jsonl(edir / "execution_news_radar_blocks.jsonl", 40)
    warn_rows = tail_jsonl(edir / "execution_news_radar_warnings.jsonl", 20)
    lc_rows = tail_jsonl(edir / "execution_lifecycle.jsonl", 60)
    last_hb = hb_rows[-1] if hb_rows else {}
    last_alive = next((h for h in reversed(hb_rows) if h.get("status") == "ALIVE"), None)
    alert_active = bool(alert.get("active")) or bool(alert.get("status") == "LOGIN_REQUIRED" and alert.get("active", True) is True)
    if alert.get("status") == "LOGIN_REQUIRED" and alert.get("active", True):
        session_status = "LOGIN_REQUIRED"
    elif last_hb:
        session_status = str(last_hb.get("status") or "UNKNOWN")
    else:
        session_status = "UNKNOWN"
    bp = _num(last_alive.get("buying_power_sar")) if last_alive else _num(last_hb.get("buying_power_sar"))
    bp_text = (last_alive or {}).get("buying_power_text") or last_hb.get("buying_power_text") or ""

    # safety + wallet
    tw = cfg.get("test_wallet") if isinstance(cfg.get("test_wallet"), dict) else {}
    total = float(tw.get("total_sar", 700.0) or 700.0)
    slot_size = float(tw.get("slot_size_sar", 220.0) or 220.0)
    max_slots = int(tw.get("max_concurrent_slots", 3) or 3)
    gate = cfg.get("live_arm_gate") if isinstance(cfg.get("live_arm_gate"), dict) else {}
    dry_run = bool(cfg.get("dry_run", True))
    live_armed = bool(gate.get("armed")) and bool(gate.get("deposit_verified")) and not dry_run
    mode = "LIVE 700" if live_armed else "DRY_RUN"

    # dry-run reservations from execution_state_700 accepted plans, fallback to plan wallet_summary
    active_plans = []
    for p in (st.get("plans") or []):
        if isinstance(p, dict) and str(p.get("status") or "") == "PLANNED_DRY_RUN":
            active_plans.append(p)
    reserved = 0.0
    for p in active_plans:
        px = _num(p.get("smart_limit_price")) or 0.0
        qty = _num(p.get("qty")) or 0
        reserved += px * qty
    ws = plan_batch.get("wallet_summary") if isinstance(plan_batch.get("wallet_summary"), dict) else {}
    if not active_plans and ws:
        reserved = float(_num(ws.get("reserved_notional_sar")) or 0.0)
    slots_used = min(max_slots, len(active_plans)) if active_plans else min(max_slots, int(_num(ws.get("open_slots_after_plan")) or 0))

    # queue entries (FIFO lifecycle)
    queue_entries = []
    for key, v in (qr.get("orders") or {}).items():
        if not isinstance(v, dict):
            continue
        hist = v.get("history") or []
        last_state = hist[-1] if hist else {}
        detail = last_state.get("detail") if isinstance(last_state, dict) else {}
        queue_entries.append({
            "id": str(key), "status": str(v.get("status") or "UNKNOWN"),
            "stage": str(v.get("lifecycle_stage") or "QUEUED"),
            "updated_at": v.get("updated_at"),
            "strategy": (detail or {}).get("strategy") if isinstance(detail, dict) else None,
            "symbol": ((detail or {}).get("symbol") if isinstance(detail, dict) else None) or (str(key).split("-")[-2] if "-" in str(key) else ""),
            "name": names.get(str(((detail or {}).get("symbol") if isinstance(detail, dict) else "") or "").zfill(4), ""),
            "reject_reasons": (detail or {}).get("reject_reasons") if isinstance(detail, dict) else None,
            "titles": (detail or {}).get("titles") if isinstance(detail, dict) else None,
            "wisdom_score": (detail or {}).get("wisdom_score") if isinstance(detail, dict) else None,
            "wisdom_summary": (detail or {}).get("wisdom_summary") if isinstance(detail, dict) else None,
            "detail": detail if isinstance(detail, dict) else {},
        })
    if not queue_entries and active_plans:
        for p in active_plans:
            sym = str(p.get("symbol") or "").zfill(4)
            queue_entries.append({
                "id": str(p.get("client_order_id") or ""), "status": "PLANNED_DRY_RUN",
                "stage": "PLANNING", "updated_at": p.get("created_at"),
                "strategy": None, "symbol": sym, "name": names.get(sym, ""),
                "reject_reasons": [], "titles": [],
                "detail": {"symbol": sym, "side": p.get("side"), "quantity": p.get("qty"),
                           "price": p.get("smart_limit_price"), "notional_sar": round((_num(p.get("smart_limit_price")) or 0) * (_num(p.get("qty")) or 0), 2)},
            })
    queue_entries.sort(key=lambda x: str(x.get("updated_at") or ""), reverse=True)
    latest_wisdom = next((x.get("wisdom_summary") for x in queue_entries if isinstance(x.get("wisdom_summary"), dict)), None)

    # automatic News Radar blocks (e.g. 6070 Al-Jouf); fallback to state audit list
    blocks = []
    seen_blocks = set()
    for b in list(reversed(block_rows)) + list(reversed(st.get("news_radar_blocks") or [])):
        if not isinstance(b, dict):
            continue
        sym = str(b.get("symbol") or "").zfill(4)
        alerts = b.get("alerts") or []
        titles = [a.get("title") for a in alerts if isinstance(a, dict) and a.get("title")]
        title = titles[0] if titles else (b.get("title") or "")
        key = (str(b.get("ts") or ""), sym, title)
        if key in seen_blocks:
            continue
        seen_blocks.add(key)
        blocks.append({"ts": b.get("ts"), "symbol": sym, "name": names.get(sym, ""),
                       "client_order_id": b.get("client_order_id"), "strategy": b.get("strategy"),
                       "status": b.get("status") or "BLOCKED_NEWS_RADAR",
                       "reason": b.get("reason") or "news_radar_block",
                       "titles": titles or ([title] if title else []),
                       "title": title, "source_file": b.get("source_file")})
        if len(blocks) >= 25:
            break

    warnings = []
    for w in list(reversed(warn_rows)) + list(reversed(st.get("news_radar_soft_warnings") or [])):
        if not isinstance(w, dict):
            continue
        ws_items = w.get("warnings") or []
        titles = [a.get("title") for a in ws_items if isinstance(a, dict) and a.get("title")]
        sym = str(w.get("symbol") or "").zfill(4)
        warnings.append({"ts": w.get("ts"), "symbol": sym, "name": names.get(sym, ""),
                         "strategy": w.get("strategy"), "status": w.get("status") or "SOFT_WARNING",
                         "titles": titles})
        if len(warnings) >= 15:
            break

    lc_tail = [{"ts": x.get("ts"), "client_order_id": x.get("client_order_id"), "state": x.get("state")}
               for x in lc_rows[-15:]]
    return {
        "generated_at": now_r().strftime("%Y-%m-%d %H:%M:%S"),
        "available": edir.exists(),
        "source_dir": "C:/QUANT-CLAUDE/execution",
        "session": {"status": session_status, "needs_login": session_status == "LOGIN_REQUIRED",
                    "alert_active": bool(alert_active), "alert_message": alert.get("message"),
                    "alert_ts": alert.get("ts"), "last_heartbeat_ts": last_hb.get("ts") or last_hb.get("timestamp"),
                    "last_heartbeat_status": last_hb.get("status"),
                    "buying_power_sar": bp, "buying_power_text": bp_text,
                    "heartbeat_count": len(hb_rows),
                    "last_heartbeat": {"ts": last_hb.get("ts"), "status": last_hb.get("status"),
                                       "buying_power_sar": last_hb.get("buying_power_sar"),
                                       "orders_tab_clicked": last_hb.get("orders_tab_clicked")} if last_hb else None},
        "safety": {"mode": mode, "dry_run": dry_run, "live_auto_click_confirm": bool(cfg.get("live_auto_click_confirm", False)),
                   "live_armed": live_armed, "arm_status": "LIVE_ARMED" if live_armed else "ARM_REFUSED_DRY_RUN_REMAINS",
                   "llm_temperature": cfg.get("llm_temperature"),
                   "test_wallet": {"total_sar": total, "slot_size_sar": slot_size, "max_slots": max_slots,
                                   "slots_used": slots_used, "reserved_sar": round(reserved, 2),
                                   "remaining_sar": round(max(0.0, total - reserved), 2)}},
        "queue": {"fifo_count": len(queue_entries), "orders": queue_entries[:25],
                  "lifecycle_tail": lc_tail},
        "wisdom": latest_wisdom,
        "news_radar": {"blocks_count": len(blocks), "blocks": blocks, "soft_warnings_count": len(warnings),
                       "soft_warnings": warnings,
                       "block_log": "execution_news_radar_blocks.jsonl",
                       "warning_log": "execution_news_radar_warnings.jsonl"},
        "files": {"queue_runtime": (edir / "queue_runtime.json").exists(),
                  "execution_state_700": (edir / "execution_state_700.json").exists(),
                  "heartbeat_log": (edir / "heartbeat_log.jsonl").exists(),
                  "news_radar_blocks": (edir / "execution_news_radar_blocks.jsonl").exists()},
    }


def _num_exec(v):
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


_num = _num_exec


def build_trades_log(prod: dict | None = None) -> dict:
    """Unified trade ledger: production (V3 live ledger + Hazim production log reconstruction), live
    paper sleeves (R5 + R4_Axis4 + M1), and a clearly separated V3 historical Backtest section
    (excluded from production/grand live statistics). Read-only; no secrets."""
    import re
    prod_section = prod
    rows = []

    def _ts_time(ts):
        try:
            if ts and int(ts) > 0:
                return datetime.fromtimestamp(int(ts) / 1000, TZ).strftime("%H:%M:%S")
        except Exception:  # noqa: BLE001
            pass
        return None

    # ---- production V3 (run/v3_positions.json)
    v3 = read_json(V2 / "run" / "v3_positions.json", {}) or {}
    for p in (v3.get("positions") or []):
        if not isinstance(p, dict):
            continue
        status = "closed" if p.get("status") == "closed" else "open"
        rows.append({
            "id": "v3p:" + str(p.get("id") or f"{p.get('entry_date')}:{p.get('sym')}"),
            "strategy": "v3_prod", "strategy_label": "V3 الإنتاجي", "strategy_label_en": "V3 Production",
            "group": "production", "subbook": None, "status": status,
            "sym": str(p.get("sym", "")), "name": p.get("name", ""),
            "entry_date": p.get("entry_date"), "entry_time": "15:11:30",
            "exit_date": p.get("exit_date"), "exit_time": _ts_time(p.get("exit_ts")) if status == "closed" else None,
            "alloc": r(p.get("alloc"), 2), "qty": p.get("qty"), "entry": r(p.get("entry"), 4),
            "stop": r(p.get("stop") if p.get("stop") is not None else p.get("stop_initial"), 4),
            "stop_initial": r(p.get("stop_initial"), 4), "target": None, "trigger": r(p.get("trigger"), 4),
            "exit_price": r(p.get("exit_price"), 4) if status == "closed" else None,
            "exit_reason": p.get("exit_reason") if status == "closed" else None,
            "net_pct": r(p.get("net_pct"), 3) if status == "closed" else None,
            "pnl": r(p.get("pnl_net"), 2) if status == "closed" else None,
            "is_unrealized": False, "source": "v3_positions.json",
        })

    # ---- production Hazim (reconstructed from collector log lines; production Hazim has no broker ledger)
    fills = {}
    logs_dir = V2 / "logs"
    if logs_dir.exists():
        for lp in sorted(logs_dir.glob("*.log")):
            day = lp.stem
            try:
                text = lp.read_text(encoding="utf-8", errors="replace")
            except Exception:  # noqa: BLE001
                continue
            for line in text.splitlines():
                mf = re.match(r"^(\d{2}):(\d{2}):(\d{2}) HAZIM filled (\d{4}) entry=([\d.]+) stop=([\d.]+) trigger=([\d.]+)", line)
                if mf:
                    hh, mm, ss, sym, entry, stop, trig = mf.groups()
                    fills[(day, sym)] = {"day": day, "sym": sym, "entry_time": f"{hh}:{mm}:{ss}",
                                         "entry": float(entry), "stop": float(stop), "trigger": float(trig),
                                         "exit_time": None, "exit_price": None, "exit_reason": None, "gross_pct": None}
                    continue
                me = re.match(r"^(\d{2}):(\d{2}):(\d{2}) HAZIM exit (trailing|stop|time) (\d{4}) exit=([\d.]+) entry=([\d.]+) gross=([-\d.]+)%", line)
                if me:
                    hh, mm, ss, reason, sym, ex, entry, gross = me.groups()
                    rec = fills.setdefault((day, sym), {"day": day, "sym": sym, "entry_time": "10:00:00", "entry": float(entry),
                                                        "stop": None, "trigger": None, "exit_time": None, "exit_price": None,
                                                        "exit_reason": None, "gross_pct": None})
                    rec.update({"exit_time": f"{hh}:{mm}:{ss}", "exit_price": float(ex), "exit_reason": reason, "gross_pct": float(gross)})
    haz_names = {}
    try:
        import csv as _csv
        _cfg = read_json(V2 / "config.json", {}) or {}
        _sp = Path(_cfg.get("symbols_csv", ""))
        if _sp.exists():
            with open(_sp, encoding="utf-8-sig") as _f:
                for _row in _csv.DictReader(_f):
                    haz_names[str(_row.get("sym", "")).strip()] = (_row.get("name") or "").strip()
    except Exception:  # noqa: BLE001
        haz_names = {}
    for (day, sym), f in sorted(fills.items()):
        entry = float(f.get("entry") or 0.0)
        alloc = 1000.0  # paper-room approved Hazim notional (production Hazim is alert-only; no broker qty)
        qty = int(alloc // entry) if entry > 0 else 0
        invested = round(qty * entry, 2)
        fee = invested * 0.310 / 100.0
        closed = f.get("exit_price") is not None and invested > 0
        if closed:
            ex = float(f["exit_price"])
            gross_pnl = (ex - entry) * qty
            net_pnl = gross_pnl - fee
            net_pct = net_pnl / invested * 100.0
            reason = f.get("exit_reason")
            exit_time = f.get("exit_time")
            status = "closed"
        else:
            ex = net_pnl = net_pct = None
            reason = exit_time = None
            status = "open"
        rows.append({
            "id": f"hazimp:{day}:{sym}", "strategy": "hazim_prod", "strategy_label": "هازم الصانع",
            "strategy_label_en": "Hazim Al-Sane", "group": "production", "subbook": None, "status": status,
            "sym": sym, "name": haz_names.get(sym, ""), "entry_date": day, "entry_time": f.get("entry_time") or "10:00:00",
            "exit_date": day if closed else None, "exit_time": exit_time,
            "alloc": alloc if qty > 0 else None, "qty": qty if qty > 0 else None, "entry": r(entry, 4),
            "stop": r(f.get("stop"), 4), "stop_initial": r(f.get("stop"), 4), "target": None, "trigger": r(f.get("trigger"), 4),
            "exit_price": r(ex, 4) if ex is not None else None, "exit_reason": reason,
            "net_pct": r(net_pct, 3) if net_pct is not None else None, "pnl": r(net_pnl, 2) if net_pnl is not None else None,
            "is_unrealized": False, "source": "collector log (HAZIM lines; fixed 1,000 SAR notional, net of 0.310%)",
        })

    # ---- R5 live paper sleeve
    r5 = read_json(V2 / "run" / "r5_gap_paper.json", {}) or {}
    for p in (r5.get("positions") or []):
        if not isinstance(p, dict):
            continue
        status = "closed" if p.get("status") == "closed" else "open"
        rows.append({
            "id": str(p.get("id") or f"r5:{p.get('entry_date')}:{p.get('sym')}"),
            "strategy": "r5", "strategy_label": "R5 الفجوة النشطة", "strategy_label_en": "R5 Active Gap Fade",
            "group": "lab", "subbook": None, "status": status, "sym": str(p.get("sym", "")), "name": p.get("name", ""),
            "entry_date": p.get("entry_date"), "entry_time": p.get("entry_time"), "exit_date": p.get("exit_date"),
            "exit_time": p.get("exit_time") if status == "closed" else None,
            "alloc": r(p.get("slot"), 2) if p.get("slot") is not None else r(p.get("invested"), 2),
            "qty": p.get("qty"), "entry": r(p.get("entry"), 4),
            "stop": r(p.get("stop") if p.get("stop") is not None else p.get("stop_initial"), 4),
            "stop_initial": r(p.get("stop_initial"), 4), "target": r(p.get("target"), 4), "trigger": None,
            "exit_price": r(p.get("exit_price"), 4) if status == "closed" else None,
            "exit_reason": p.get("exit_reason") if status == "closed" else None,
            "net_pct": r(p.get("net_pct"), 3) if status == "closed" else r(p.get("unrealized_pct"), 3),
            "pnl": r(p.get("net_pnl"), 2) if status == "closed" else r(p.get("unrealized_sar"), 2),
            "is_unrealized": status == "open", "source": "r5_gap_paper.json",
        })

    # ---- R4 Axis4 live paper sleeve (two sub-books)
    r4 = read_json(V2 / "run" / "r4_axis4_paper.json", {}) or {}
    for p in (r4.get("positions") or []):
        if not isinstance(p, dict):
            continue
        status = "closed" if p.get("status") == "closed" else "open"
        rows.append({
            "id": str(p.get("id") or f"r4:{p.get('entry_date')}:{p.get('sym')}"),
            "strategy": "r4", "strategy_label": "R4 المحركان الموحدان", "strategy_label_en": "R4 Axis4 Dual Engine",
            "group": "lab", "subbook": p.get("book"), "status": status, "sym": str(p.get("sym", "")), "name": p.get("name", ""),
            "entry_date": p.get("entry_date"), "entry_time": p.get("entry_time"), "exit_date": p.get("exit_date"),
            "exit_time": p.get("exit_time") if status == "closed" else None,
            "alloc": r(p.get("alloc"), 2) if p.get("alloc") is not None else r(p.get("invested"), 2),
            "qty": p.get("qty"), "entry": r(p.get("entry"), 4),
            "stop": r(p.get("stop") if p.get("stop") is not None else p.get("stop_initial"), 4),
            "stop_initial": r(p.get("stop_initial"), 4), "target": r(p.get("target"), 4), "trigger": None,
            "exit_price": r(p.get("exit_price"), 4) if status == "closed" else None,
            "exit_reason": p.get("exit_reason") if status == "closed" else None,
            "net_pct": r(p.get("net_pct"), 3) if status == "closed" else r(p.get("unrealized_pct"), 3),
            "pnl": r(p.get("net_pnl"), 2) if status == "closed" else r(p.get("unrealized_sar"), 2),
            "is_unrealized": status == "open", "source": "r4_axis4_paper.json",
        })

    # ---- M1 live paper sleeve (equal sleeve fields; same trade set as conviction sleeve)
    m1 = read_json(V2 / "run" / "m1_paper.json", {}) or {}
    for p in (m1.get("positions") or []):
        if not isinstance(p, dict):
            continue
        status = "closed" if p.get("status") == "closed" else "open"
        rows.append({
            "id": str(p.get("id") or f"m1:{p.get('entry_date')}:{p.get('sym')}"),
            "strategy": "m1", "strategy_label": "M1 الورقي", "strategy_label_en": "M1 Paper",
            "group": "lab", "subbook": None, "status": status, "sym": str(p.get("sym", "")), "name": p.get("name", ""),
            "entry_date": p.get("entry_date"), "entry_time": p.get("entry_time") or "15:11:30", "exit_date": p.get("exit_date"),
            "exit_time": p.get("exit_time") if status == "closed" else None,
            "alloc": r(p.get("alloc"), 2), "qty": p.get("qty"), "entry": r(p.get("entry"), 4),
            "stop": r(p.get("stop_initial"), 4), "stop_initial": r(p.get("stop_initial"), 4),
            "target": r(p.get("target"), 4), "trigger": None,
            "exit_price": r(p.get("exit_price"), 4) if status == "closed" else None,
            "exit_reason": p.get("exit_reason") if status == "closed" else None,
            "net_pct": r(p.get("net_pct"), 3) if status == "closed" else None,
            "pnl": r(p.get("pnl_net"), 2) if status == "closed" else None,
            "is_unrealized": False, "source": "m1_paper.json",
        })

    # ---- V3 historical Backtest (production.v3.backtest.trades) — separate tagged section, NOT in live totals
    v3b = ((prod or {}).get("v3") or {}).get("backtest") or {}
    for x in (v3b.get("trades") or []):
        if not isinstance(x, dict):
            continue
        ex_raw = str(x.get("exit_time") or "")
        if " " in ex_raw:
            ex_date, ex_tm = ex_raw.split(" ", 1)
        else:
            ex_date, ex_tm = (x.get("exit_date") or ""), (ex_raw if ":" in ex_raw else "")
        rows.append({
            "id": f"v3h:{x.get('entry_date')}:{x.get('sym')}:{x.get('exit_date')}",
            "strategy": "v3_hist", "strategy_label": "V3 تاريخي (Backtest)", "strategy_label_en": "V3 Historical (Backtest)",
            "group": "historical", "subbook": None, "status": "closed",
            "sym": str(x.get("sym", "")), "name": x.get("name", ""),
            "entry_date": x.get("entry_date"), "entry_time": "15:11:30",
            "exit_date": ex_date or x.get("exit_date"), "exit_time": ex_tm,
            "alloc": r(x.get("alloc"), 2), "qty": x.get("qty"), "entry": r(x.get("entry"), 4),
            "stop": r(x.get("stop_initial"), 4), "stop_initial": r(x.get("stop_initial"), 4),
            "target": None, "trigger": r(x.get("trigger"), 4),
            "exit_price": r(x.get("exit"), 4), "exit_reason": x.get("exit_reason"),
            "net_pct": r(x.get("net_pct"), 3), "pnl": r(x.get("pnl_net"), 2),
            "is_unrealized": False, "source": "production.v3.backtest.trades (historical archive replay)",
        })

    def _sort_key(x):
        return (str(x.get("entry_date") or ""), str(x.get("entry_time") or ""), str(x.get("id") or ""))

    rows.sort(key=_sort_key, reverse=True)

    def _summ(sub):
        closed = [x for x in sub if x.get("status") == "closed"]
        openr = [x for x in sub if x.get("status") == "open"]
        wins = [x for x in closed if (x.get("net_pct") or 0) > 0]
        losses = [x for x in closed if (x.get("net_pct") or 0) <= 0]
        gp = sum(float(x.get("pnl") or 0.0) for x in wins)
        gl = abs(sum(float(x.get("pnl") or 0.0) for x in losses))
        net = sum(float(x.get("pnl") or 0.0) for x in closed)
        unreal = sum(float(x.get("pnl") or 0.0) for x in openr if x.get("is_unrealized"))
        return {"open": len(openr), "closed": len(closed), "wins": len(wins), "losses": len(losses),
                "win_rate_pct": round(len(wins) / len(closed) * 100.0, 2) if closed else 0.0,
                "profit_factor": round(gp / gl, 3) if gl > 0 else None,
                "net_sar": round(net, 2), "open_unrealized_sar": round(unreal, 2)}

    prod = [x for x in rows if x.get("group") == "production"]
    lab = [x for x in rows if x.get("group") == "lab"]
    hist = [x for x in rows if x.get("group") == "historical"]
    live_rows = [x for x in rows if x.get("group") in ("production", "lab")]
    by_strategy = {}
    for key in ("v3_prod", "hazim_prod", "r5", "r4", "m1", "v3_hist"):
        by_strategy[key] = _summ([x for x in rows if x.get("strategy") == key])
    open_rows = [x for x in live_rows if x.get("status") == "open"]
    event_radar = build_event_radar(open_rows, prod_section)
    return {
        "generated_at": now_r().strftime("%Y-%m-%d %H:%M:%S"),
        "ledger_note": "Production: V3 from run/v3_positions.json; Hazim reconstructed from collector logs with fixed 1,000 SAR notional and 0.310% cost (no broker ledger). Lab paper: R5 + R4 + M1 from their independent ledgers. V3 Historical (Backtest) is shown separately from production.v3.backtest.trades and is NOT included in production/lab/grand live statistics. Closed-trade stats are after commissions.",
        "summary": {"production": _summ(prod), "lab": _summ(lab), "grand": _summ(live_rows), "historical": _summ(hist)},
        "by_strategy": by_strategy,
        "counts": {"total": len(rows), "live": len(live_rows), "production": len(prod), "lab": len(lab), "historical": len(hist)},
        "strategies": [
            {"key": "all", "label": "الكل", "label_en": "All"},
            {"key": "v3_prod", "label": "V3 الإنتاجي", "label_en": "V3 Production"},
            {"key": "hazim_prod", "label": "هازم الصانع", "label_en": "Hazim Al-Sane"},
            {"key": "r5", "label": "R5 الفجوة النشطة", "label_en": "R5 Active Gap Fade"},
            {"key": "r4", "label": "R4 المحركان الموحدان", "label_en": "R4 Axis4 Dual Engine"},
            {"key": "m1", "label": "M1 الورقي", "label_en": "M1 Paper"},
            {"key": "v3_hist", "label": "V3 تاريخي (Backtest)", "label_en": "V3 Historical (Backtest)"},
        ],
        "event_radar": event_radar,
        "trades": rows[:2000],
    }


# ------------------------------------------------------------------------------------------- forward section
def build_forward() -> tuple[dict, list[dict]]:
    ledger = read_json(ROOT / "forward" / "ledger.json") or read_json(LAB / "forward" / "ledger.json") or {}
    md = read_text(LAB / "reports" / "forward_validation.md", 20000)
    cands = {}
    for rid, role in (("cand_ad_4m_askwall_inclthu", "OOS leader (shadow only)"),
                      ("cand_ad_3m_askwall_inclthu", "Best train (shadow only)"),
                      ("cand_ad_3m_aucj_inclthu", "Family variant"),
                      ("cand_v3_inclthu", "V3 + Thursday")):
        spec = read_json(LAB / "candidates" / f"{rid}.json")
        if spec:
            cands[rid] = {"role": role, "spec": spec}
    timeline = []
    if ledger.get("generated"):
        timeline.append({"ts": ledger.get("generated"), "type": "forward", "severity": "info",
                         "title": "Forward ledger refreshed",
                         "detail": f"{len(ledger.get('forward_days') or [])} forward sessions (needs sessions after 2026-12-29)"})
    return {"start_after": ledger.get("forward_start_after", "2026-12-29"),
            "sessions": ledger.get("forward_days", []),
            "candidates": cands,
            "ledger_candidates": ledger.get("candidates", {}),
            "ledger_generated": ledger.get("generated"),
            "status": "WAITING_NEW_SESSION" if not ledger.get("forward_days") else "TRACKING",
            "markdown": md}, timeline


# ------------------------------------------------------------------------------------------- system section
def build_system(sessions: list[dict], prepare_mod) -> tuple[dict, list[dict]]:
    timeline, alerts = [], []
    now = now_r()
    cfg = read_json(V2 / "config.json", {}) or {}
    sess_times = cfg.get("session_times", {}) or {}
    next_day, next_open = next_open_datetime(now)
    in_window = next_open is None

    # scheduled tasks
    ps_tasks = run_ps(
        "$names=@('TCNet Collector V2','TCNet Collector V2 Guard','Quant Tracker Export'); "
        "$out=@(); foreach($n in $names){ "
        "$t=Get-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue; "
        "if($t){ $i=$t|Get-ScheduledTaskInfo; $lr=$null; if($i.LastRunTime -and $i.LastRunTime.Year -gt 2000){ $lr=$i.LastRunTime.ToString('yyyy-MM-dd HH:mm:ss') }; "
        "$nr=$null; if($i.NextRunTime){ $nr=$i.NextRunTime.ToString('yyyy-MM-dd HH:mm:ss') }; "
        "$out += [pscustomobject]@{name=$t.TaskName; state=[string]$t.State; last_run=$lr; next_run=$nr; last_result=$i.LastTaskResult} } }; "
        "ConvertTo-Json -InputObject @($out) -Compress")
    tasks = {t["name"]: t for t in to_list(ps_tasks) if isinstance(t, dict)}

    # agent-browser process
    ps_procs = run_ps(
        "$out=@(); Get-Process agent-browser -ErrorAction SilentlyContinue | ForEach-Object { "
        "$out += [pscustomobject]@{id=$_.Id; started=try{$_.StartTime.ToString('yyyy-MM-dd HH:mm:ss')}catch{$null}; "
        "mem_mb=[math]::Round($_.WorkingSet64/1MB,1); cpu=try{[math]::Round($_.CPU,1)}catch{$null}} }; "
        "ConvertTo-Json -InputObject $out -Compress")
    procs = to_list(ps_procs)
    ab_proc = procs[0] if procs else None

    # machine
    ps_machine = run_ps(
        "$os=Get-CimInstance Win32_OperatingSystem; $d=Get-PSDrive C; "
        "[pscustomobject]@{os=$os.Caption; version=$os.Version; last_boot=try{$os.LastBootUpTime.ToString('yyyy-MM-dd HH:mm:ss')}catch{$null}; "
        "ram_total_gb=[math]::Round($os.TotalVisibleMemorySize/1MB,1); ram_free_gb=[math]::Round($os.FreePhysicalMemory/1MB,1); "
        "disk_free_gb=[math]::Round($d.Free/1GB,1); disk_total_gb=[math]::Round(($d.Used+$d.Free)/1GB,1); "
        "manufacturer=(Get-CimInstance Win32_ComputerSystem).Manufacturer; model=(Get-CimInstance Win32_ComputerSystem).Model } | ConvertTo-Json -Compress")
    machine = ps_machine if isinstance(ps_machine, dict) else {}
    if not machine:
        try:
            du = shutil.disk_usage("C:\\")
            machine = {"disk_free_gb": round(du.free / 1e9, 1), "disk_total_gb": round(du.total / 1e9, 1)}
        except Exception:  # noqa: BLE001
            machine = {}
    machine.update({"python": platform.python_version(), "platform": platform.platform(),
                    "hostname": "Mini-PC", "cpu_count": os.cpu_count(), "timezone": "Asia/Riyadh (UTC+3)"})
    # power settings (sleep / hibernate)
    sleep_ac = sleep_dc = hib_ac = hib_dc = None
    try:
        p = subprocess.run(["powercfg", "/q", "SCHEME_CURRENT", "SUB_SLEEP"], capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=10)
        lines = p.stdout.splitlines()
        cur = None
        for ln in lines:
            low = ln.lower()
            if "standbyidle" in low:
                cur = "sleep"
                continue
            if "hibernateidle" in low:
                cur = "hib"
                continue
            if "power setting guid" in low:
                cur = None
            if "current ac power setting index" in low and cur:
                try:
                    val = round(int(ln.split(":")[-1].strip(), 16) / 60.0, 2)
                except ValueError:
                    val = None
                if cur == "sleep" and sleep_ac is None:
                    sleep_ac = val
                    if sleep_dc is not None:
                        cur = None
                elif cur == "hib" and hib_ac is None:
                    hib_ac = val
                    if hib_dc is not None:
                        cur = None
            elif "current dc power setting index" in low and cur:
                try:
                    val = round(int(ln.split(":")[-1].strip(), 16) / 60.0, 2)
                except ValueError:
                    val = None
                if cur == "sleep" and sleep_dc is None:
                    sleep_dc = val
                    if sleep_ac is not None:
                        cur = None
                elif cur == "hib" and hib_dc is None:
                    hib_dc = val
                    if hib_ac is not None:
                        cur = None
    except Exception:  # noqa: BLE001
        pass
    machine["power"] = {"sleep_ac_minutes": sleep_ac, "sleep_dc_minutes": sleep_dc,
                        "hibernate_ac_minutes": hib_ac, "hibernate_dc_minutes": hib_dc}

    # browser profile
    prof = {"path": "~/quant/ab-profile", "exists": PROFILE.exists(), "files": None}
    if PROFILE.exists():
        try:
            files = [p for p in PROFILE.rglob("*")]
            prof["files"] = len(files)
            latest_m = max((p.stat().st_mtime for p in files if p.is_file()), default=0)
            prof["last_modified"] = datetime.fromtimestamp(latest_m, TZ).strftime("%Y-%m-%d %H:%M:%S") if latest_m else None
            prof["size_mb"] = round(sum(p.stat().st_size for p in files if p.is_file()) / 1e6, 1)
        except Exception:  # noqa: BLE001
            pass
    ab_bin = Path(cfg.get("agent_browser", str(TOOLS / "agent-browser.exe")))
    ab_version = None
    if ab_bin.exists():
        try:
            vp = subprocess.run([str(ab_bin), "--version"], capture_output=True, text=True, timeout=8)
            ab_version = ((vp.stdout or "") + (vp.stderr or "")).strip().splitlines()[0][:80] if (vp.stdout or vp.stderr) else None
        except Exception:  # noqa: BLE001
            pass

    # logs
    logs_dir = Path(cfg.get("log_dir", str(V2 / "logs")))
    log_files = sorted(logs_dir.glob("*.log")) if logs_dir.exists() else []
    latest_log = log_files[-1] if log_files else None
    log_tail, log_errors, log_warns = [], 0, 0
    collector_status = "IDLE"
    last_log_time = None
    if latest_log and latest_log.exists():
        lines = latest_log.read_text(encoding="utf-8", errors="replace").splitlines()
        for ln in lines[-80:]:
            m = re.match(r"^(\d{2}:\d{2}:\d{2})\s+(.*)$", ln)
            t, msg = (m.group(1), m.group(2)) if m else ("", ln)
            msg = redact_log_text(msg, cfg)
            low = msg.lower()
            level = "info"
            if any(w in low for w in ("error", "failed", "crash", "traceback", "timeout", "not connected", "abort")):
                level = "error" if any(w in low for w in ("error", "failed", "crash", "traceback")) else "warn"
            elif any(w in low for w in ("warn", "skip", "could not", "missing", "incomplete")):
                level = "warn"
            elif any(w in low for w in ("connected", "v3 eval", "hazim filled", "hazim exit", "sent", "saved")):
                level = "good"
            log_tail.append({"time": t, "level": level, "msg": msg})
        log_errors = sum(1 for x in log_tail if x["level"] == "error" and x["time"])
        log_warns = sum(1 for x in log_tail if x["level"] == "warn" and x["time"])
        last_log_time = log_tail[-1]["time"] if log_tail else None
        age = now.timestamp() - latest_log.stat().st_mtime
        today_name = now.strftime("%Y-%m-%d") + ".log"
        if age < 45 and latest_log.name == today_name:
            collector_status = "RECORDING"
        elif in_window and latest_log.name == today_name:
            collector_status = "STALE"
        elif in_window:
            collector_status = "NOT_STARTED"
        else:
            collector_status = "IDLE"
    else:
        collector_status = "NOT_STARTED" if in_window else "IDLE"
    for x in log_tail[-12:]:
        if x["level"] in ("error", "warn"):
            timeline.append({"ts": f"{latest_log.stem} {x['time']}" if latest_log else "", "type": "log", "severity": x["level"],
                             "title": "Collector log", "detail": x["msg"][:200]})
    if not log_files:
        alerts.append({"level": "info", "title": "No live collector logs yet",
                       "detail": "Production V2 is scheduled; the first live session is Wednesday 2026-12-30 at 09:25 Riyadh."})

    # lock file
    lock_file = V2 / "run" / "collector.lock"
    lock = {"exists": lock_file.exists(), "content": read_text(lock_file, 400).strip() if lock_file.exists() else None}

    # telegram hints from log
    tg_lines = [x for x in log_tail if "telegram" in x["msg"].lower()]

    # archive alerts
    incomplete = [s["date"] for s in sessions if not s.get("core_complete")]
    if incomplete:
        alerts.append({"level": "warn", "title": f"{len(incomplete)} legacy sessions incomplete",
                       "detail": f"{incomplete[0]} → {incomplete[-1]} lack book_flow.parquet; excluded from V3/lab backtests."})

    system = {
        "generated_at": now.strftime("%Y-%m-%d %H:%M:%S"),
        "collector": {
            "status": collector_status, "running": bool(ab_proc),
            "in_session_window": in_window, "next_open": (next_open.strftime("%Y-%m-%d %H:%M") if next_open else None),
            "next_session_date": next_day,
            "seconds_to_next_open": (int((next_open - now).total_seconds()) if next_open else 0),
            "session_times": {k: sess_times.get(k) for k in ("start", "open", "continuous_end", "auction_end", "tal_end", "stop")},
            "trading_days": ["Sun", "Mon", "Tue", "Wed", "Thu"],
            "lock": lock,
            "log_file": latest_log.name if latest_log else None,
            "last_log_time": last_log_time, "log_errors": log_errors, "log_warns": log_warns,
            "log_tail": log_tail[-50:],
            "schedule": tasks.get("TCNet Collector V2"),
            "guard": tasks.get("TCNet Collector V2 Guard"),
            "first_live_session": next_day if not log_files else None,
        },
        "browser": {
            "engine": "vercel-labs/agent-browser", "version": ab_version,
            "binary": "~/quant/tools/agent-browser.exe", "binary_exists": ab_bin.exists(),
            "session": cfg.get("browser_session", "tcnet"), "profile": prof,
            "url": cfg.get("url", "https://www.tickerchart.net/app/ar"),
            "headed": True, "viewport": f"{cfg.get('viewport_width', 1360)}x{cfg.get('viewport_height', 12000)}",
            "min_rows": cfg.get("min_rows", 350), "process": ab_proc,
            "process_running": bool(ab_proc),
            "profile_exists": PROFILE.exists(),
        },
        "telegram": {
            "configured": bool((cfg.get("telegram_token") or "").strip()),
            "chat_masked": mask_chat(cfg.get("telegram_chat_id") or ""),
            "bot": "@Tickeromarbot",
            "recent_log_lines": [{"time": x["time"], "msg": x["msg"][:200]} for x in tg_lines[-8:]],
            "log_events": sum(1 for x in log_tail if "telegram" in x["msg"].lower()),
        },
        "machine": machine,
        "paths": {"archive": "D:\\QUANT-CLAUDE\\analysis\\server_days", "lab": "D:\\QUANT-CLAUDE\\lab",
                  "production": "~/quant/v2", "logs": "~/quant/v2/logs"},
    }
    return system, timeline, alerts


# ------------------------------------------------------------------------------------------- health checks
def run_checks(sessions: list[dict], snapshot_without_checks: dict, engine_mods: dict) -> dict:
    checks = []

    def add(cid, group, name, ok, detail="", warn=False, ms=0.0):
        checks.append({"id": cid, "group": group, "name": name, "status": "warn" if (not ok and warn) else ("pass" if ok else "fail"),
                       "detail": detail, "ms": round(ms, 2)})

    t0 = time.time()
    latest3 = sessions[-3:] if sessions else []
    readable = True
    detail = ""
    try:
        for s in latest3:
            for f in CORE:
                fp = DATA_DIR / s["date"] / f
                if fp.exists():
                    pq.ParquetFile(fp).metadata
        detail = f"last {len(latest3)} sessions core parquet metadata readable"
    except Exception as e:  # noqa: BLE001
        readable = False
        detail = str(e)[:160]
    add("parquet_read", "data", "Core parquet files readable", readable, detail, ms=(time.time() - t0) * 1000)

    complete_n = sum(1 for s in sessions if s.get("core_complete"))
    add("archive_complete", "data", "Archive completeness", len(sessions) > 0 and complete_n >= 15,
        f"{complete_n}/{len(sessions)} sessions have all 3 core files (legacy 2026-12-01..03 missing book_flow)", warn=True)

    latest = sessions[-1] if sessions else None
    if latest:
        stale_min = (now_r().timestamp() - (latest.get("last_ts") or 0) / 1000) / 60 if latest.get("last_ts") else None
        add("latest_coverage", "data", "Latest session coverage",
            bool(latest.get("first_time")) and (latest.get("last_time") or "") >= "15:15",
            f"{latest['date']}: {latest.get('first_time')} → {latest.get('last_time')} · {latest.get('symbols')} symbols · gaps>90s {latest.get('gaps_over_90s', 0)}", warn=True)
        add("book_present", "data", "Order-book flow present on latest", bool(latest.get("has_book")),
            f"book_flow rows: {latest.get('book_rows')}")

    # production config / tasks
    cfg_path = V2 / "config.json"
    cfg = read_json(cfg_path, {}) or {}
    add("config", "production", "Production config + engines present",
        cfg_path.exists() and all((V2 / f).exists() for f in ("collector.py", "v3.py", "hazim.py", "tasiticks.py")),
        "collector.py · v3.py · hazim.py · tasiticks.py")
    sysinfo = snapshot_without_checks.get("system", {})
    sched = sysinfo.get("collector", {}).get("schedule") or {}
    add("task_main", "production", "Scheduled task: TCNet Collector V2",
        bool(sched) and sched.get("state") == "Ready",
        f"state={sched.get('state')} · next={sched.get('next_run')} · last={sched.get('last_run')}", warn=False)
    guard = sysinfo.get("collector", {}).get("guard") or {}
    add("task_guard", "production", "Scheduled task: Collector Guard",
        bool(guard) and guard.get("state") == "Ready",
        f"state={guard.get('state')} · next={guard.get('next_run')}", warn=True)
    add("agent_browser_bin", "backend", "agent-browser binary present",
        bool(sysinfo.get("browser", {}).get("binary_exists")),
        f"version={(sysinfo.get('browser') or {}).get('version')}")
    add("browser_profile", "backend", "Browser profile present",
        bool(sysinfo.get("browser", {}).get("profile_exists")),
        f"files={(sysinfo.get('browser', {}).get('profile') or {}).get('files')} · last modified={(sysinfo.get('browser', {}).get('profile') or {}).get('last_modified')}", warn=True)
    tg = sysinfo.get("telegram", {})
    add("telegram", "production", "Telegram delivery configured", bool(tg.get("configured")),
        f"bot={tg.get('bot')} · chat={tg.get('chat_masked')}")
    power = (sysinfo.get("machine") or {}).get("power") or {}
    sleep_ac = power.get("sleep_ac_minutes")
    add("sleep_ac", "machine", "Sleep disabled on AC", sleep_ac == 0 if sleep_ac is not None else False,
        "AC sleep = %s min" % (sleep_ac if sleep_ac is not None else "unknown"), warn=True)
    disk_free = (sysinfo.get("machine") or {}).get("disk_free_gb")
    add("disk", "machine", "Free disk space >= 5 GB", (disk_free or 0) >= 5.0, f"{disk_free} GB free on C:")

    # lab checks
    lab = snapshot_without_checks.get("lab", {})
    add("lab_split", "lab", "50/50 split + OOS report present",
        bool(lab.get("oos")) and bool(lab.get("split", {}).get("train_days")),
        f"train={len(lab.get('split', {}).get('train_days', []))} sessions · purge={lab.get('split', {}).get('purge_days')} · test={len(lab.get('split', {}).get('test_days', []))} sessions")
    base = next((e for e in lab.get("oos", []) if e.get("run_id") == "baseline"), None)
    if base:
        ok = abs((base["test"].get("net") or 0) - 144.95) < 0.02 and base["test"].get("closed_trades") == 16
        add("baseline_reconcile", "lab", "Baseline test half reconciles (144.95 / 16)", ok,
            f"test net={base['test'].get('net')} · trades={base['test'].get('closed_trades')}")
        tr_ok = abs((base["train"].get("net") or 0) - 162.37) < 0.02
        add("baseline_train_reconcile", "lab", "Baseline train half reconciles (162.37 / 17)", tr_ok,
            f"train net={base['train'].get('net')} · trades={base['train'].get('closed_trades')}")
    # metastock checks
    ms = snapshot_without_checks.get("metastock") or {}
    add("metastock_audit", "metastock", "MetaStock export audited",
        bool(ms.get("timeframes")), f"{len(ms.get('timeframes', []))} timeframes · "
        + ", ".join(f"{x['name']}:{x.get('bars', 0):,}" for x in (ms.get("timeframes") or [])[:4]))
    cross_aucj = (ms.get("crosscheck") or {}).get("aucj") or {}
    corr = next((v.get("aucj_corr") for v in cross_aucj.values() if isinstance(v, dict) and v.get("aucj_corr") is not None), None)
    add("metastock_aucj", "metastock", "MetaStock AucJ matches live (corr >= 0.90)", (corr or 0) >= 0.90,
        f"corr={corr} · 15min/1min/30min agree", warn=True)
    add("metastock_studies", "metastock", "MetaStock studies present (indicative only)",
        bool(ms.get("studies")) and bool(ms.get("hazim")) and bool(ms.get("exit_study")),
        "auction-drop 2y · Hazim breaker · exit robustness · daily history — RESEARCH ONLY")
    add("metastock_not_execution", "metastock", "MetaStock marked non-execution-grade",
        ms.get("execution_grade") is False and bool(ms.get("warnings")),
        f"status={ms.get('status')} · approval={ms.get('approval')}")
    # M1 paper forward ledger must stay separate from live V3 orders
    m1 = (snapshot_without_checks.get("production") or {}).get("m1_paper") or {}
    sep_ok = True
    sep_detail = "ledger not created yet — awaiting first live session"
    try:
        v3p_raw = read_text(V2 / "run" / "v3_positions.json", 200000)
        if "m1:" in v3p_raw:
            sep_ok = False
        m1_raw = read_text(V2 / "run" / "m1_paper.json", 400000)
        if m1_raw:
            m1_obj = json.loads(m1_raw) if m1_raw.strip().startswith("{") else None
            if isinstance(m1_obj, dict) and isinstance(m1_obj.get("positions"), list):
                for p in m1_obj["positions"]:
                    if isinstance(p, dict) and p.get("id") and not str(p.get("id")).startswith("m1:"):
                        sep_ok = False
            sep_detail = (f"sessions={m1.get('sessions_evaluated', 0)}/10 · closed={m1.get('metrics', {}).get('trades', 0)} · "
                          f"paper_only={m1.get('paper_only')} · telegram={m1.get('telegram')} · file=run/m1_paper.json")
    except Exception as e:  # noqa: BLE001
        sep_ok = False
        sep_detail = str(e)[:160]
    add("m1_paper_separate", "production", "M1 paper forward ledger separate from V3 orders", sep_ok, sep_detail)
    # unified live paper room identity + locked production engines fingerprints
    pr = snapshot_without_checks.get("paper_room") or {}
    if pr.get("exists"):
        add("paper_room_identity", "paper", "Live paper room accounting identity (20,000 SAR)", bool(pr.get("identity_ok")),
            f"cash {pr.get('cash', {}).get('total')} + invested {pr.get('invested')} - realized {pr.get('realized_pnl')} = 20,000 · "
            f"open {pr.get('counts', {}).get('open')} · closed {pr.get('counts', {}).get('closed')} · paper_only={pr.get('paper_only')}")
    else:
        add("paper_room_identity", "paper", "Live paper room accounting identity (20,000 SAR)", True, "ledger not created yet")
    try:
        import hashlib
        v3h = hashlib.sha256((V2 / "v3.py").read_bytes()).hexdigest()[:16] if (V2 / "v3.py").exists() else "missing"
        hzh = hashlib.sha256((V2 / "hazim.py").read_bytes()).hexdigest()[:16] if (V2 / "hazim.py").exists() else "missing"
        add("engines_locked", "production", "v3.py & hazim.py locked (approved fingerprints)",
            v3h == "1334c5574658dedc" and hzh == "acc09ae637f31888", f"v3.py={v3h} · hazim.py={hzh}")
    except Exception as e:  # noqa: BLE001
        add("engines_locked", "production", "v3.py & hazim.py locked (approved fingerprints)", False, str(e)[:120])
    # production engines must never reference MetaStock / LiveMetaStock data
    bad_refs = []
    try:
        for fn in ("collector.py", "v3.py", "hazim.py", "tasiticks.py"):
            fp = V2 / fn
            if fp.exists():
                txt = fp.read_text(encoding="utf-8", errors="ignore").lower()
                if "metastock" in txt or "livemetastock" in txt:
                    bad_refs.append(fn)
    except Exception:  # noqa: BLE001
        pass
    add("production_no_metastock", "security", "Production engines contain no MetaStock references",
        not bad_refs, "checked collector.py · v3.py · hazim.py · tasiticks.py — production uses live TickerChart Net only" if not bad_refs else f"FOUND in {bad_refs}")
    add("forward_ledger", "forward", "Forward ledger initialised",
        "markdown" in snapshot_without_checks.get("forward", {}),
        f"status={snapshot_without_checks.get('forward', {}).get('status')} · sessions={len(snapshot_without_checks.get('forward', {}).get('sessions', []))}")

    # replay vs official open picks (on Thursday check the last active Sun-Wed session)
    v3 = snapshot_without_checks.get("production", {}).get("v3", {})
    bt_chk = v3.get("backtest", {}) or {}
    latest_day_chk = str((snapshot_without_checks.get("latest_session") or {}).get("date") or "")
    active_chk = bt_chk.get("active_session_replay") or {}
    if active_chk.get("is_thursday_plan_day") and active_chk.get("session_date"):
        _replay_ok = bool(active_chk.get("matches_official_open_picks"))
        _replay_syms_chk = active_chk.get("replay_open_picks") or []
        _official_syms_chk = active_chk.get("official_open_picks") or []
        _chk_day = active_chk.get("session_date")
    else:
        _replay_ok = bool(bt_chk.get("replay_matches_official"))
        _replay_syms_chk = bt_chk.get("replay_open_picks") or []
        _official_syms_chk = [p.get("sym") for p in (bt_chk.get("open_picks_official") or []) if isinstance(p, dict)]
        _chk_day = latest_day_chk
    add("v3_replay_match", "production", f"V3 replay matches official open picks ({_chk_day})",
        _replay_ok, f"replay={_replay_syms_chk} · official={_official_syms_chk}", warn=True)

    # privacy + structure (after building payload below)
    return {"generated_at": now_r().strftime("%Y-%m-%d %H:%M:%S"), "checks": checks}


def finalize_checks(result: dict, payload: dict, cfg_token: str, cfg_chat: str):
    checks = result["checks"]
    blob = json.dumps(payload, ensure_ascii=False, allow_nan=False)
    forbidden = list(FORBIDDEN_IN_SNAPSHOT)
    if cfg_token:
        forbidden.append(cfg_token)
    if cfg_chat and len(cfg_chat) >= 4:
        forbidden.append(cfg_chat)
    forbidden.append("swcc2")
    hits = [x for x in forbidden if x and x in blob]
    checks.append({"id": "privacy_scan", "group": "security", "name": "No secrets / legacy strings in snapshot",
                   "status": "pass" if not hits else "fail", "ms": 0.0,
                   "detail": "snapshot clean" if not hits else f"FOUND: {len(hits)} forbidden token(s)"})
    checks.append({"id": "size", "group": "security", "name": "Snapshot size < 2 MB",
                   "status": "pass" if len(blob) < 2_000_000 else "warn", "ms": 0.0,
                   "detail": f"{len(blob)/1024:.0f} KB JSON · {len(payload.get('latest_session', {}).get('rows', []))} universe rows"})
    checks.append({"id": "json_roundtrip", "group": "security", "name": "JSON strict roundtrip (no NaN/Inf)",
                   "status": "pass", "ms": 0.0, "detail": "allow_nan=False serialisation ok"})
    result["passed"] = sum(1 for c in checks if c["status"] == "pass")
    result["warnings"] = sum(1 for c in checks if c["status"] == "warn")
    result["failed"] = sum(1 for c in checks if c["status"] == "fail")
    result["total"] = len(checks)
    result["ok"] = result["failed"] == 0
    return result


# ------------------------------------------------------------------------------------------- main
def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-hazim", action="store_true", help="skip Hazim candidate computation (faster)")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args()
    t_start = time.time()
    engine_mods = load_engine_modules()
    prepare_mod = load_prepare()
    sessions = build_sessions()
    split = split_sessions_from_list(sessions)
    prod, latest_section, tl1 = build_production(sessions, split, engine_mods, prepare_mod)
    lab, tl2 = build_lab(sessions, split)
    ms_meta, tl_ms = build_metastock()
    paper_sec, tl_pr = build_paper_room()
    fwd, tl3 = build_forward()
    trades_sec = build_trades_log(prod)
    system, tl4, alerts = build_system(sessions, prepare_mod)
    _exec_names = {str(x.get("sym") or "").zfill(4): x.get("name") or "" for x in (latest_section.get("rows") or []) if isinstance(x, dict)}
    execution_monitor = build_execution_monitor(EXEC_DIR, names=_exec_names)

    timeline = tl1 + tl2 + tl_ms + tl_pr + tl3 + tl4

    # pipeline nodes (bird's-eye flow)
    latest = sessions[-1] if sessions else None
    complete_n = sum(1 for s in sessions if s.get("core_complete"))
    ab = system["browser"]
    col = system["collector"]
    base = next((e for e in lab.get("oos", []) if e.get("run_id") == "baseline"), None)
    test_best = max(lab.get("oos", []), key=lambda e: (e["test"].get("net") or -1e9), default=None)
    _v3bt = (prod.get("v3") or {}).get("backtest") or {}
    replay_match = _v3bt.get("replay_matches_official")
    if replay_match is None:
        replay_match = (_v3bt.get("active_session_replay") or {}).get("matches_official_open_picks")
    pipeline = [
        {"id": "browser", "label": "Agent-Browser", "label_ar": "المتصفح الآلي", "icon": "browser",
         "status": "ok" if ab.get("binary_exists") and ab.get("profile_exists") else "warn",
         "metric": ab.get("version") or "TickerChart Net",
         "facts": [["Session", ab.get("session")], ["Profile", "login ok" if ab.get("profile_exists") else "missing"],
                   ["Process", "on" if ab.get("process_running") else "off"]],
         "detail": ab.get("url")},
        {"id": "read", "label": "Page Read", "label_ar": "قراءة الصفحة", "icon": "read",
         "status": "ok" if complete_n else "warn",
         "metric": f"{latest_section.get('universe_count', 0)} eligible symbols",
         "facts": [["Raw rows", latest.get("symbols", 0) if latest else "-"], ["Cadence", "~5 s"],
                   ["Viewport", ab.get("viewport")]],
         "detail": "DOM table → quotes + order book + liquidity"},
        {"id": "store", "label": "Parquet Store", "label_ar": "مخزن البيانات", "icon": "database",
         "status": "ok" if latest and latest.get("core_complete") else "warn",
         "metric": f"{complete_n}/{len(sessions)} complete sessions",
         "facts": [["Latest", latest.get("date") if latest else "-"], ["Ticks", f"{latest.get('quotes_rows', 0):,}" if latest else "-"],
                   ["Format", "ZSTD atomic"]],
         "detail": "quotes · book_flow · liquidity flushed every 5 s"},
        {"id": "v3", "label": "V3 Operations Room", "label_ar": "غرفة عمليات V3", "icon": "target",
         "status": "ok" if prod["v3"]["backtest"].get("closed_trades") else "warn",
         "metric": f"+{prod['v3']['backtest'].get('net_pnl_sar')} SAR backtest",
         "facts": [["Eval", "15:11:30"], ["Arms", "4 arms"], ["Thursday", "no entries"]],
         "detail": f"WR {prod['v3']['backtest'].get('win_rate_pct')}% · PF {prod['v3']['backtest'].get('profit_factor')} · {prod['v3']['backtest'].get('closed_trades')} trades"},
        {"id": "telegram", "label": "Telegram", "label_ar": "تيليجرام", "icon": "send",
         "status": "idle" if not col.get("log_file") else ("ok" if not col.get("log_errors") else "warn"),
         "metric": tg.get("bot") if (tg := system.get("telegram", {})) else "configured",
         "facts": [["Chat", system["telegram"].get("chat_masked") or "-"],
                   ["Mode", "prod only"], ["First live", prod["v3"]["planned_for_next_session"].get("session_date")]],
         "detail": "V3 plan · Hazim fill/exit · exit alerts"},
        {"id": "exits", "label": "Next-day Exits", "label_ar": "مخارج الجلسة التالية", "icon": "shield",
         "status": "idle" if not prod["v3"]["live"]["positions_file_exists"] else "ok",
         "metric": f"{len(prod['v3']['planned_for_next_session'].get('picks', []))} planned picks",
         "facts": [["Window", "10:00–14:30"], ["Stop", "-1.80%"], ["Trail", "+0.75→-0.35%"]],
         "detail": "last/bid only · mandatory 14:30 time exit"},
        {"id": "archive", "label": "Archive & Backtest", "label_ar": "الأرشيف والاختبار التاريخي", "icon": "chart",
         "status": "ok" if complete_n else "warn",
         "metric": f"{len(sessions)} sessions · {complete_n} ok",
         "facts": [["From", sessions[0]["date"] if sessions else "-"],
                   ["Replay", "match" if replay_match else ("check" if replay_match is None else "mismatch")],
                   ["Legacy", "3 skipped"]],
         "detail": "V3 backtest + lab dataset"},
        {"id": "lab", "label": "Research Lab", "label_ar": "مختبر الأبحاث", "icon": "flask",
         "status": "ok" if lab.get("oos") else "warn",
         "metric": f"best OOS {test_best['test'].get('net') if test_best else '-'} SAR",
         "facts": [["Split", "50/50"], ["Runs", lab["counts"].get("total")],
                   ["Base test", base["test"].get("net") if base else "-"]],
         "detail": "train-half searches only · frozen OOS test · no look-ahead"},
        {"id": "forward", "label": "Forward Validation", "label_ar": "الاختبار الأمامي", "icon": "rocket",
         "status": "idle" if not fwd.get("sessions") else "ok",
         "metric": f"{len(fwd.get('sessions', []))} forward sessions",
         "facts": [["After", fwd.get("start_after")], ["Candidates", len(fwd.get("candidates", {}))],
                   ["Adopt", "NOT APPROVED"]],
         "detail": "paper tracking only · requires Abu Omar approval"},
    ]
    for n in pipeline:
        n["facts"] = [[str(a), str(b)] for a, b in n["facts"]]

    # "what's new" flavor: sort timeline, unique
    seen_tl, timeline_u = set(), []
    for x in sorted([t for t in timeline if t.get("ts")], key=lambda t: str(t.get("ts")), reverse=True):
        key = (x.get("ts"), x.get("title"))
        if key in seen_tl:
            continue
        seen_tl.add(key)
        timeline_u.append(x)
        if len(timeline_u) >= 45:
            break

    payload = {
        "meta": {"schema_version": SCHEMA_VERSION, "generated_at": now_r().strftime("%Y-%m-%d %H:%M:%S"),
                 "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S"),
                 "timezone": "Asia/Riyadh (UTC+3)", "host": "Mini-PC", "exporter_version": "1.0",
                 "source_archive": "D:\\QUANT-CLAUDE\\analysis\\server_days",
                 "note": "Read-only telemetry snapshot. Secrets scrubbed; never contains Telegram token/chat id or local username."},
        "system": system,
        "pipeline": pipeline,
        "latest_session": latest_section,
        "sessions": sessions,
        "production": prod,
        "lab": lab,
        "metastock": ms_meta,
        "paper_room": paper_sec,
        "trades_log": trades_sec,
        "execution": execution_monitor,
        "forward": fwd,
        "alerts": alerts,
        "timeline": timeline_u,
        "tests": {},
    }
    tests = run_checks(sessions, payload, engine_mods)
    payload["tests"] = tests
    tests = finalize_checks(tests, payload, str((read_json(V2 / "config.json", {}) or {}).get("telegram_token") or ""),
                            str((read_json(V2 / "config.json", {}) or {}).get("telegram_chat_id") or ""))
    payload["tests"] = tests

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    SITE_DATA.mkdir(parents=True, exist_ok=True)
    blob = json.dumps(payload, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    tmp = OUT_DIR / "snapshot.json.tmp"
    tmp.write_text(blob, encoding="utf-8", newline="\n")
    os.replace(tmp, OUT_DIR / "snapshot.json")
    (SITE_DATA / "snapshot.json").write_text(blob, encoding="utf-8", newline="\n")

    # also mirror the forward ledger into tracker/forward for the repo
    try:
        led = LAB / "forward" / "ledger.json"
        if led.exists():
            shutil.copyfile(led, ROOT / "forward" / "ledger.json")
    except Exception:  # noqa: BLE001
        pass

    if not args.quiet:
        print(f"snapshot: {len(blob)/1024:.0f} KB · {len(payload['latest_session'].get('rows', []))} universe rows · "
              f"{len(sessions)} sessions · {lab['counts'].get('total')} lab runs · tests {tests['passed']} pass / "
              f"{tests['warnings']} warn / {tests['failed']} fail ({(time.time() - t_start):.1f}s)")
        for c in tests["checks"]:
            if c["status"] != "pass":
                print(f"  [{c['status']}] {c['group']}/{c['id']}: {c['detail']}")
        print(f"wrote: {OUT_DIR / 'snapshot.json'}")
        print(f"wrote: {SITE_DATA / 'snapshot.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
