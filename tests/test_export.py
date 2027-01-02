"""Snapshot consistency + privacy tests. Skipped automatically when data/snapshot.json is absent
(the public repo never stores the snapshot; these run on the Mini-PC after each export)."""
from __future__ import annotations

import json
import math
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SNAP = ROOT / "data" / "snapshot.json"
V2_CFG = Path.home() / "quant" / "v2" / "config.json"
FORBIDDEN = ["بلس 3", "بلس 2 متذبذب", "swcc2"]


def _walk_nan(o) -> bool:
    if isinstance(o, float):
        return not math.isfinite(o)
    if isinstance(o, dict):
        return any(_walk_nan(v) for v in o.values())
    if isinstance(o, list):
        return any(_walk_nan(v) for v in o)
    return False


@unittest.skipUnless(SNAP.exists(), "data/snapshot.json not present (public repo / test environment)")
class TestSnapshot(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw = SNAP.read_text(encoding="utf-8")
        cls.d = json.loads(cls.raw)

    def test_top_level_contract(self):
        for k in ("meta", "system", "pipeline", "latest_session", "sessions", "production", "lab", "forward", "alerts", "timeline", "tests"):
            self.assertIn(k, self.d)
        self.assertEqual(self.d["meta"]["schema_version"], 1)
        self.assertEqual(self.d["meta"]["timezone"], "Asia/Riyadh (UTC+3)")

    def test_pipeline_nine_nodes(self):
        p = self.d["pipeline"]
        self.assertEqual(len(p), 9)
        self.assertEqual([n["id"] for n in p], ["browser", "read", "store", "v3", "telegram", "exits", "archive", "lab", "forward"])
        for n in p:
            self.assertIn(n["status"], ("ok", "idle", "warn", "error"))
            self.assertTrue(n.get("metric"))
            self.assertTrue(n.get("facts"))

    def test_latest_session_universe(self):
        ls = self.d["latest_session"]
        self.assertEqual(ls["date"], self.d["sessions"][-1]["date"])
        rows = ls["rows"]
        self.assertGreaterEqual(len(rows), 150)
        syms = {r["sym"] for r in rows}
        self.assertEqual(len(syms), len(rows), "duplicate symbols in universe")
        for r in rows[:30]:
            self.assertRegex(r["sym"], r"^\d{4}$")
            self.assertNotIn(r["sym"][:3], ("433", "950", "960", "470"))
            for k in ("cls", "value", "aucj", "dayret", "obi", "exec_buy", "size_ratio"):
                self.assertIsNotNone(r[k], f"{r['sym']} missing {k}")
        # funnel must be monotonic non-increasing
        counts = [s["count"] for s in ls["funnel_v3"]]
        self.assertEqual(counts, sorted(counts, reverse=True))
        self.assertGreaterEqual(counts[0], counts[-1])

    def test_v3_replay_matches_official(self):
        import re
        from datetime import datetime
        p = self.d["production"]["v3"]
        planned = p["planned_for_next_session"]
        source = str(planned.get("source") or "")
        m = re.search(r"replay of (\d{4}-\d{2}-\d{2})", source)
        plan_day = m.group(1) if m else None
        is_thursday = False
        if plan_day:
            try:
                is_thursday = datetime.strptime(plan_day, "%Y-%m-%d").weekday() == 3  # Python: Thursday=3
            except ValueError:
                is_thursday = False
        if is_thursday:
            # Thursday is an official no-entry day for V3: zero new picks after 15:11:30.
            self.assertEqual(planned.get("picks") or [], [],
                             "Thursday must have zero new V3 picks (official no-entry day)")
            bt = p.get("backtest") or {}
            active = bt.get("active_session_replay") or {}
            self.assertTrue(active.get("is_thursday_plan_day"), "Thursday fallback metadata missing")
            active_day = active.get("session_date")
            self.assertIsNotNone(active_day, "last active Sun-Wed session missing for Thursday fallback")
            self.assertNotEqual(datetime.strptime(active_day, "%Y-%m-%d").weekday(), 3,
                                "active replay fallback must not be a Thursday")
            # it must be the last completed Sun-Wed session before the Thursday plan day
            earlier = [s["date"] for s in (self.d.get("sessions") or [])
                       if s.get("core_complete") and str(s.get("date")) < str(plan_day)
                       and datetime.strptime(str(s.get("date")), "%Y-%m-%d").weekday() != 3]
            self.assertEqual(active_day, max(earlier) if earlier else None)
            self.assertTrue(active.get("matches_official_open_picks"),
                            f"V3 replay picks differ from official open picks on last active session {active_day}")
            self.assertEqual(sorted(active.get("replay_open_picks") or []),
                             sorted(active.get("official_open_picks") or []))
            self.assertLessEqual(len(active.get("replay_open_picks") or []), 4)
            picks = planned.get("picks") or []
        else:
            self.assertTrue(planned.get("matches_official_open_picks"),
                            "V3 replay picks differ from the official backtest open picks")
            picks = planned.get("picks") or []
        self.assertLessEqual(len(picks), 4)
        for x in picks:
            self.assertLessEqual(x["alloc"], 4000.0 + 1e-6)
            self.assertGreaterEqual(x["qty"], 1)
            self.assertLess(x["stop_initial"], x["entry"])
            self.assertGreater(x["trigger"], x["entry"])

    def test_sessions_and_split(self):
        sessions = self.d["sessions"]
        self.assertGreaterEqual(len(sessions), 18)
        complete = [s for s in sessions if s.get("core_complete")]
        self.assertGreaterEqual(len(complete), 15)
        for s in sessions:
            self.assertIn("date", s)
            self.assertIn("files", s)
        sp = self.d["lab"]["split"]
        self.assertEqual(len(sp["train_days"]) + len(sp["purge_days"]) + len(sp["test_days"]), len(complete))
        self.assertEqual(len(sp["purge_days"]), 1)
        # no overlap between train and test
        self.assertFalse(set(sp["train_days"]) & set(sp["test_days"]))

    def test_oos_reconciliation(self):
        oos = {e["run_id"]: e for e in self.d["lab"]["oos"]}
        base = oos["baseline"]
        self.assertAlmostEqual(base["train"]["net"], 162.37, places=2)
        self.assertAlmostEqual(base["test"]["net"], 144.95, places=2)
        self.assertEqual(base["test"]["closed_trades"], 16)
        self.assertEqual(base["train"]["closed_trades"], 17)
        for rid in ("cand_ad_4m_askwall_inclthu", "cand_ad_3m_askwall_inclthu"):
            self.assertIn(rid, oos)
            self.assertTrue(oos[rid]["test"]["eligible"])
            self.assertGreater(oos[rid]["test"]["net"], base["test"]["net"])

    def test_research_counts(self):
        lab = self.d["lab"]
        self.assertGreaterEqual(lab["counts"]["total"], 45)
        self.assertGreaterEqual(lab["counts"]["kept"], 1)
        self.assertTrue(lab["oos_round1"], "round-1 OOS failures missing")
        self.assertGreaterEqual(len(lab["feature_screen"]["ic"]), 10)
        self.assertEqual(lab["feature_screen"]["ic"][0]["feature"], "aucj")

    def test_privacy_and_no_legacy_engine(self):
        forbidden = list(FORBIDDEN)
        if V2_CFG.exists():
            cfg = json.loads(V2_CFG.read_text(encoding="utf-8"))
            tok = (cfg.get("telegram_token") or "").strip()
            chat = (cfg.get("telegram_chat_id") or "").strip()
            if tok:
                forbidden.append(tok)
            if chat:
                forbidden.append(chat)
        for f in forbidden:
            self.assertNotIn(f, self.raw, "snapshot leaked a forbidden secret/legacy string")
        self.assertNotIn("telegram_token", self.raw)

    def test_metastock_is_non_execution_indicative(self):
        ms = self.d.get("metastock") or {}
        if not ms:
            self.skipTest("metastock section not present")
        self.assertIs(ms.get("execution_grade"), False)
        self.assertEqual(ms.get("status"), "RESEARCH_ONLY_INDICATIVE")
        self.assertIn("NOT APPROVED FOR EXECUTION", ms.get("approval", ""))
        self.assertGreaterEqual(len(ms.get("warnings") or []), 4)
        # production section must not embed MetaStock study numbers
        prod_blob = json.dumps(self.d.get("production") or {})
        self.assertNotIn("RESEARCH_ONLY_INDICATIVE", prod_blob)
        self.assertNotIn("metastock", prod_blob.lower())

    def test_m1_paper_forward_is_separate_and_paper_only(self):
        m = (self.d.get("production") or {}).get("m1_paper") or {}
        self.assertIs(m.get("paper_only"), True)
        self.assertIs(m.get("orders"), False)
        self.assertIs(m.get("telegram"), False)
        self.assertEqual(m.get("model_id"), "M1_auction_reversion_aucj12")
        self.assertEqual(m.get("thresholds", {}).get("aucj_max"), -1.2)
        # paper positions must never appear inside live V3 positions
        v3p = ((self.d.get("production") or {}).get("v3") or {}).get("live", {}).get("positions", [])
        for p in v3p:
            self.assertFalse(str(p.get("id", "")).startswith("m1:"), "M1 paper position leaked into V3 live positions")

    def test_r4_axis4_paper_sleeve_is_independent_and_paper_only(self):
        pr = self.d.get("paper_room") or {}
        r4 = pr.get("r4_axis4") or {}
        self.assertIs(r4.get("paper_only"), True)
        self.assertIs(r4.get("orders"), False)
        self.assertIs(r4.get("telegram"), False)
        self.assertEqual(float(r4.get("capital") or 0), 10000.0)
        self.assertEqual(r4.get("model"), "R4_Axis4_DualEngine_IdleCashGap")
        self.assertIn("r4_axis4_paper.json", str(r4.get("ledger") or ""))
        self.assertIs(r4.get("identity_ok"), True)
        for p in (r4.get("open_positions") or []):
            self.assertIn(p.get("book"), ("M1_TOP3", "GAP_IDLE"))
            self.assertFalse(str(p.get("id", "")).startswith("pv3:"), "R4 paper position leaked into V3 paper book")

    def test_r5_gap_paper_sleeve_is_independent_and_paper_only(self):
        pr = self.d.get("paper_room") or {}
        r5 = pr.get("r5_gap") or {}
        self.assertIs(r5.get("paper_only"), True)
        self.assertIs(r5.get("orders"), False)
        self.assertIs(r5.get("telegram"), False)
        self.assertEqual(float(r5.get("capital") or 0), 10000.0)
        self.assertEqual(r5.get("model"), "R5_Liq45k_Slots5")
        self.assertEqual(int(r5.get("slots_total") or 0), 5)
        self.assertEqual(float(r5.get("slot_size") or 0), 2000.0)
        self.assertIn("r5_gap_paper.json", str(r5.get("ledger") or ""))
        self.assertIs(r5.get("identity_ok"), True)
        self.assertIn("+1.50%", str(((r5.get("config") or {}).get("exits") or {}).get("target") or ""))
        # forward-test readiness counter (R5_Liq45k, start 2027-01-03, 10 sessions, WR>=75, PF>=1.80, net>0)
        ft = r5.get("forward_test") or {}
        self.assertEqual(ft.get("start_date"), "2027-01-03")
        self.assertEqual(int(ft.get("target_sessions") or 0), 10)
        self.assertEqual(int(ft.get("live_sessions") or 0) + int(ft.get("sessions_remaining") or 0), 10)
        self.assertEqual((ft.get("thresholds") or {}).get("win_rate_pct"), 75.0)
        self.assertEqual((ft.get("thresholds") or {}).get("profit_factor"), 1.80)
        self.assertEqual(set((ft.get("checks") or {}).keys()), {"sessions", "win_rate", "profit_factor", "positive_net"})
        self.assertIs(ft.get("ready"), all((ft.get("checks") or {}).values()))
        # Round 22 silent observation branches (no entry-rule change)
        obs = r5.get("observation_branches") or {}
        self.assertEqual(set(obs.keys()), {"range_filter_a", "vol_ratio_elite", "vol_asym_balanced", "golden_combo", "tal_heavy_buy"})
        for b in obs.values():
            for k in ("signals", "closed", "win_rate_pct", "profit_factor", "net_pnl"):
                self.assertIn(k, b)
        # Depth L6..L20 radar auto-count (data/daily dirs)
        dr = (self.d.get("paper_room") or {}).get("depth_radar") or {}
        self.assertEqual(int(dr.get("target") or 0), 15)
        self.assertGreaterEqual(int(dr.get("completed") or 0), 1)
        self.assertIs(dr.get("ready"), int(dr.get("completed") or 0) >= 15)
        self.assertIn("progress_pct", dr)
        for p in (r5.get("open_positions") or []):
            self.assertEqual(p.get("book"), "R5_GAP")
            self.assertEqual(p.get("liq_45k_ok"), True)
            self.assertGreaterEqual(float(p.get("prev_askwall") or 0), 45000.0)
            self.assertFalse(str(p.get("id", "")).startswith("pv3:"), "R5 paper position leaked into V3 paper book")
        for p in (r5.get("closed_recent") or []):
            self.assertEqual(p.get("liq_45k_ok"), True)
            self.assertGreaterEqual(float(p.get("prev_askwall") or 0), 45000.0)

    def test_m1_alt_target_150_observation_present(self):
        m1 = ((self.d.get("production") or {}).get("m1_paper") or {})
        alt = m1.get("alt_target_150") or {}
        for k in ("trades", "wins", "losses", "win_rate_pct", "net_sar", "profit_factor"):
            self.assertIn(k, alt)
        self.assertAlmostEqual(float(alt.get("target_pct") or 0.0), 1.5, places=3)
        # live M1 counter and rule thresholds untouched
        self.assertEqual(int(m1.get("target_sessions") or 0), 10)
        self.assertGreaterEqual(int(m1.get("sessions_evaluated") or 0), 2)
        self.assertEqual((m1.get("thresholds") or {}).get("target_pct"), 0.5)
        for p in (m1.get("closed_positions") or []):
            if p.get("alt_target_150") is not None:
                self.assertIn("exit_price", p["alt_target_150"])
                self.assertIn("net_pct", p["alt_target_150"])

    def test_trades_log_unified_summary_and_sources(self):
        tl = self.d.get("trades_log") or {}
        s = tl.get("summary") or {}
        for k in ("production", "lab", "grand", "historical"):
            self.assertIn(k, s)
            for f in ("open", "closed", "win_rate_pct", "profit_factor", "net_sar"):
                self.assertIn(f, s[k])
        self.assertEqual(s["grand"]["open"], s["production"]["open"] + s["lab"]["open"])
        self.assertEqual(s["grand"]["closed"], s["production"]["closed"] + s["lab"]["closed"])
        # historical V3 backtest is separate and excluded from live Grand Total
        self.assertEqual(s["historical"]["closed"], 37)
        self.assertEqual(s["historical"]["open"], 0)
        trades = tl.get("trades") or []
        self.assertGreaterEqual(len(trades), 47)
        keys = {t.get("strategy") for t in trades}
        self.assertTrue({"v3_prod", "hazim_prod", "m1", "v3_hist"} <= keys)
        self.assertEqual(sum(1 for t in trades if t.get("strategy") == "v3_hist"), 37)
        self.assertNotIn("v3_hist", {t.get("strategy") for t in trades if t.get("group") in ("production", "lab")})
        for k in ("v3_prod", "hazim_prod", "r5", "r4", "m1", "v3_hist"):
            self.assertIn(k, tl.get("by_strategy") or {})
        order = [(t.get("entry_date") or "", t.get("entry_time") or "") for t in trades]
        self.assertEqual(order, sorted(order, reverse=True))
        for t in trades:
            self.assertIn(t.get("status"), ("open", "closed"))
            self.assertIn(t.get("strategy"), ("v3_prod", "hazim_prod", "r5", "r4", "m1", "v3_hist"))
            if t.get("status") == "closed":
                self.assertIsNotNone(t.get("net_pct"))
                self.assertIsNotNone(t.get("pnl"))
        # Event & Corporate Actions Radar attached to #trades
        radar = tl.get("event_radar") or {}
        for k in ("generated_at", "window", "tracked", "alerts", "counts", "status"):
            self.assertIn(k, radar)
        self.assertIn(radar.get("status"), ("alert", "clear", "no_data"))
        self.assertEqual(radar["counts"]["alerts"], len(radar.get("alerts") or []))
        self.assertEqual(radar["counts"]["tracked_symbols"], len(radar.get("tracked") or []))
        for a in (radar.get("alerts") or []):
            self.assertIn(a.get("kind"), ("announcement", "corporate_action"))
            self.assertRegex(str(a.get("sym") or ""), r"^\d{4}$")
            self.assertRegex(str(a.get("date") or ""), r"^\d{4}-\d{2}-\d{2}$")
            self.assertTrue(a.get("title"))
            self.assertTrue((a.get("open_in") or a.get("planned_in")),
                            f"radar alert {a.get('sym')} is not tied to any open/planned symbol")

    def test_v3_shooting_star_silent_comparison(self):
        # Round 43 silent observation: V3 paper positions carry has_shooting_star bool and comparison summary
        pr = self.d.get("paper_room") or {}
        v3p = [p for p in (pr.get("closed_recent") or []) if p.get("book") == "V3"]
        self.assertTrue(v3p, "expected closed V3 paper positions")
        for p in v3p:
            self.assertIn(p.get("has_shooting_star"), (True, False))
        ss = pr.get("v3_shooting_star") or {}
        self.assertIs(ss.get("exists"), True)
        self.assertIs(ss.get("paper_only"), True)
        self.assertIs(ss.get("silent"), True)
        self.assertEqual(int(ss.get("round") or 0), 43)
        for k in ("full", "clean"):
            st = ss.get(k) or {}
            for f in ("trades", "wins", "losses", "win_rate_pct", "pf", "net_pnl", "max_dd_sar"):
                self.assertIn(f, st)
        self.assertEqual(ss["full"]["trades"], len(v3p))
        self.assertEqual(ss["clean"]["trades"] + int(ss.get("excluded_trades") or 0) + int(ss.get("unknown_trades") or 0), ss["full"]["trades"])
        self.assertIn("rules unchanged", str(ss.get("note") or ""))

    def test_tests_green_and_size(self):
        t = self.d["tests"]
        self.assertEqual(t["failed"], 0, f"failing checks: {[c['id'] for c in t['checks'] if c['status'] == 'fail']}")
        self.assertGreaterEqual(t["passed"], 15)
        self.assertLess(len(self.raw.encode("utf-8")), 2_000_000)

    def test_strict_json(self):
        self.assertFalse(_walk_nan(self.d))
        json.dumps(self.d, allow_nan=False)  # must not raise

    def test_execution_monitor_snapshot_contract(self):
        ex = self.d.get("execution") or {}
        for k in ("generated_at", "available", "session", "safety", "queue", "news_radar", "files"):
            self.assertIn(k, ex)
        ses = ex.get("session") or {}
        for k in ("status", "needs_login", "alert_active", "last_heartbeat_ts", "buying_power_sar", "heartbeat_count"):
            self.assertIn(k, ses)
        safe = ex.get("safety") or {}
        self.assertIn(safe.get("mode"), ("DRY_RUN", "LIVE 700"))
        self.assertIs(safe.get("dry_run"), True)
        self.assertIs(safe.get("live_auto_click_confirm"), False)
        tw = safe.get("test_wallet") or {}
        self.assertEqual(tw.get("total_sar"), 700.0)
        self.assertEqual(tw.get("slot_size_sar"), 220.0)
        self.assertEqual(tw.get("max_slots"), 3)
        self.assertLessEqual(int(tw.get("slots_used") or 0), 3)
        self.assertGreaterEqual(float(tw.get("reserved_sar") or 0.0), 0.0)
        self.assertIn("orders", ex.get("queue") or {})
        self.assertIn("blocks", ex.get("news_radar") or {})
        # execution monitor must never leak telegram secrets / local usernames
        blob = json.dumps(ex, ensure_ascii=False)
        self.assertNotIn("telegram_token", blob)
        self.assertNotIn("swcc2", blob)
        # Round 45 Filter A silent branch present in R5 + M1 cards data
        r5 = (self.d.get("paper_room") or {}).get("r5_gap") or {}
        self.assertIn("range_filter_a", r5.get("observation_branches") or {})
        m1 = ((self.d.get("production") or {}).get("m1_paper") or {})
        self.assertIn("range_filter_a", m1)
        self.assertEqual(m1["range_filter_a"].get("target_pct"), 1.5)
        self.assertIn("Filter A", m1["range_filter_a"].get("definition", ""))
        # Round 46 Ask Spoof Relief silent branch present in V3 paper + M1 paper data
        pr = self.d.get("paper_room") or {}
        v3ask = pr.get("v3_ask_spoof") or {}
        for k in ("exists", "full", "ask_spoof", "no_ask_spoof", "unknown_trades"):
            self.assertIn(k, v3ask)
        self.assertEqual(v3ask.get("round"), 46)
        self.assertEqual(v3ask["full"]["trades"], v3ask["ask_spoof"]["trades"] + v3ask["no_ask_spoof"]["trades"] + int(v3ask.get("unknown_trades") or 0))
        m1ask = m1.get("ask_spoof_relief") or {}
        for k in ("full", "no_ask_spoof", "threshold", "window", "definition"):
            self.assertIn(k, m1ask)
        self.assertAlmostEqual(float(m1ask.get("threshold") or 0.0), 8478.6, places=1)
        self.assertIn("Ask Spoof", m1ask.get("definition", ""))
        self.assertIn("has_ask_spoof", m1.get("closed_positions", [{}])[0])


class TestExecutionMonitorBuilder(unittest.TestCase):
    """Unit test for build_execution_monitor using a synthetic execution folder (no network)."""

    def test_build_execution_monitor_reads_files_and_blocks(self):
        import sys, tempfile
        sys.path.insert(0, str(ROOT / "pipeline"))
        import export_dashboard as ed
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)
            (p / "execution_config.json").write_text(json.dumps({
                "dry_run": True, "live_auto_click_confirm": False, "llm_temperature": 0.0,
                "test_wallet": {"total_sar": 700.0, "slot_size_sar": 220.0, "max_concurrent_slots": 3},
                "live_arm_gate": {"armed": False, "deposit_verified": False},
            }), encoding="utf-8")
            (p / "execution_state_700.json").write_text(json.dumps({
                "plans": [{"client_order_id": "X1", "symbol": "6012", "qty": 17, "smart_limit_price": 12.24,
                           "status": "PLANNED_DRY_RUN", "created_at": "2027-01-03T10:00:00+03:00"}],
                "news_radar_blocks": [],
            }), encoding="utf-8")
            (p / "queue_runtime.json").write_text(json.dumps({
                "orders": {"LIVE700-X": {"status": "DRY_RUN_STOPPED_BEFORE_FINAL_CONFIRM", "lifecycle_stage": "FILLING",
                                          "updated_at": "2027-01-03T10:00:01+03:00",
                                          "history": [{"state": "FILLING", "detail": {"symbol": "6012", "strategy": "هازم الصانع", "reject_reasons": [],
                                                                                      "wisdom_score": 75, "wisdom_summary": {"score": 75, "strategy": "R5_Liq45k", "symbol": "6012", "reasons": ["Round45 Filter_A hot 3/5-day range (+30)"]}}}]}}
            }), encoding="utf-8")
            (p / "heartbeat_log.jsonl").write_text(json.dumps({
                "ts": "2027-01-03T10:00:00+03:00", "status": "ALIVE", "buying_power_sar": 700.0,
                "buying_power_text": "700.00 ر.س", "orders_tab_clicked": True,
            }, ensure_ascii=False) + "\n", encoding="utf-8")
            (p / "heartbeat_alert.json").write_text(json.dumps({"active": False, "status": "ALIVE"}), encoding="utf-8")
            (p / "execution_news_radar_blocks.jsonl").write_text(json.dumps({
                "ts": "2027-01-03T10:05:00+03:00", "client_order_id": "B1", "strategy": "هازم الصانع",
                "symbol": "6070", "status": "BLOCKED_NEWS_RADAR", "reason": "news_radar_block",
                "alerts": [{"title": "اعلان شركة الجوف للتنمية الزراعية عن نشر نشرة إصدار الأسهم"}],
                "source_file": "news_probe.json",
            }, ensure_ascii=False) + "\n", encoding="utf-8")
            ex = ed.build_execution_monitor(p, names={"6070": "الجوف", "6012": "ريدان"})
            self.assertTrue(ex["available"])
            self.assertEqual(ex["session"]["status"], "ALIVE")
            self.assertEqual(ex["session"]["buying_power_sar"], 700.0)
            self.assertEqual(ex["safety"]["mode"], "DRY_RUN")
            self.assertEqual(ex["safety"]["test_wallet"]["slots_used"], 1)
            self.assertAlmostEqual(ex["safety"]["test_wallet"]["reserved_sar"], 208.08, places=2)
            self.assertEqual(ex["queue"]["fifo_count"], 1)
            self.assertEqual(ex["queue"]["orders"][0]["symbol"], "6012")
            self.assertEqual(ex["queue"]["orders"][0]["wisdom_score"], 75)
            self.assertEqual((ex.get("wisdom") or {}).get("score"), 75)
            self.assertIn("Filter_A", (ex.get("wisdom") or {}).get("reasons", [""])[0])
            self.assertEqual(ex["news_radar"]["blocks_count"], 1)
            blk = ex["news_radar"]["blocks"][0]
            self.assertEqual(blk["symbol"], "6070")
            self.assertEqual(blk["name"], "الجوف")
            self.assertIn("نشرة إصدار الأسهم", blk["title"])
            # LOGIN_REQUIRED alert overrides status
            (p / "heartbeat_alert.json").write_text(json.dumps({"active": True, "status": "LOGIN_REQUIRED",
                                                                 "message": "OTP required", "ts": "2027-01-03T10:10:00+03:00"}), encoding="utf-8")
            ex2 = ed.build_execution_monitor(p)
            self.assertEqual(ex2["session"]["status"], "LOGIN_REQUIRED")
            self.assertTrue(ex2["session"]["needs_login"])


if __name__ == "__main__":
    unittest.main()
