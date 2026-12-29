#!/usr/bin/env python
"""Publish the local snapshot to the PRIVATE data repo (only when content changed).

The data repo layout:
    data/snapshot.json
    forward/ledger.json

Volatile-only changes (generated_at, test timings) do NOT create a commit, so the
5-minute scheduler never spams the repo while the market is closed.
"""
from __future__ import annotations

import copy
import json
import shutil
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "data" / "snapshot.json"
REPO = Path(__file__).resolve().parents[2] / "tracker" / "data_repo"
if not (REPO / ".git").exists():
    REPO = ROOT / "data_repo"
GIT = r"C:\Program Files\Git\cmd\git.exe"
TZ = timezone(timedelta(hours=3))


def git(*args: str, check: bool = True) -> subprocess.CompletedProcess:
    exe = GIT if Path(GIT).exists() else "git"
    p = subprocess.run([exe, "-c", "user.name=Quant Tracker", "-c", "user.email=quant-tracker@users.noreply.github.com"] + list(args),
                       cwd=str(REPO), capture_output=True, text=True, encoding="utf-8", errors="replace")
    if check and p.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {p.stderr[-400:]}")
    return p


def strip_volatile(payload: dict) -> dict:
    """Remove fields that change on every export even when nothing operational changed."""
    d = copy.deepcopy(payload)
    meta = d.get("meta") or {}
    for k in ("generated_at", "generated_at_utc"):
        meta.pop(k, None)
    t = d.get("tests") or {}
    for k in ("generated_at", "passed", "warnings", "failed", "total", "ok"):
        t.pop(k, None)
    for c in t.get("checks", []) or []:
        c.pop("ms", None)
    sysi = d.get("system") or {}
    sysi.pop("generated_at", None)
    col = sysi.get("collector") or {}
    col.pop("seconds_to_next_open", None)
    mach = sysi.get("machine") or {}
    for k in ("ram_free_gb", "disk_free_gb"):
        mach.pop(k, None)
    proc = (sysi.get("browser") or {}).get("process") or {}
    for k in ("cpu", "mem_mb"):
        proc.pop(k, None)
    return d


def main() -> int:
    if not SRC.exists():
        print(f"missing {SRC}; run pipeline/export_dashboard.py first", file=sys.stderr)
        return 2
    if not (REPO / ".git").exists():
        print(f"data repo clone not found at {REPO} (skipping publish)", file=sys.stderr)
        return 3
    new = json.loads(SRC.read_text(encoding="utf-8"))
    target = REPO / "data" / "snapshot.json"
    target.parent.mkdir(parents=True, exist_ok=True)

    old = None
    if target.exists():
        try:
            old = json.loads(target.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            old = None
    if old is not None and strip_volatile(old) == strip_volatile(new):
        print("snapshot unchanged (content); no commit")
    else:
        tmp = target.with_name(target.name + ".tmp")
        shutil.copyfile(SRC, tmp)
        tmp.replace(target)
        print(f"updated {target.name} ({target.stat().st_size/1024:.0f} KB)")

    # forward ledger (mirror only when content changes; ignore the volatile 'generated' timestamp)
    led = ROOT / "forward" / "ledger.json"
    if led.exists():
        try:
            new_led = json.loads(led.read_text(encoding="utf-8"))
            ft = REPO / "forward" / "ledger.json"
            old_led = json.loads(ft.read_text(encoding="utf-8")) if ft.exists() else None
            a = {k: v for k, v in new_led.items() if k != "generated"}
            b = {k: v for k, v in (old_led or {}).items() if k != "generated"} if old_led is not None else None
            if b is None or a != b:
                ft.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(led, ft)
        except Exception as e:  # noqa: BLE001
            print("forward ledger mirror skipped:", e, file=sys.stderr)

    git("add", "-A")
    st = git("status", "--porcelain")
    if not st.stdout.strip():
        print("nothing to commit")
        return 0
    ts = datetime.now(TZ).strftime("%Y-%m-%d %H:%M")
    git("commit", "-m", f"snapshot {ts} Riyadh")
    p = git("push", "origin", "HEAD", check=False)
    if p.returncode != 0:
        # single-writer safety: rebase on remote and retry once
        git("pull", "--rebase", "origin", "main", check=False)
        p = git("push", "origin", "HEAD", check=False)
        if p.returncode != 0:
            print("PUSH FAILED:", p.stderr[-500:], file=sys.stderr)
            return 4
    print("pushed to private data repo")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
