"""Static QA tests for the public dashboard assets (run in GitHub Actions, no data needed)."""
from __future__ import annotations

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "docs"   # GitHub Pages "docs folder" layout: Settings -> Pages -> main /docs


class TestSiteAssets(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = (SITE / "index.html").read_text(encoding="utf-8")
        cls.app = (SITE / "app.js").read_text(encoding="utf-8")
        cls.charts = (SITE / "charts.js").read_text(encoding="utf-8")
        cls.styles = (SITE / "styles.css").read_text(encoding="utf-8")
        cls.config = (SITE / "config.js").read_text(encoding="utf-8")

    def test_required_assets_exist(self):
        for name in ("index.html", "app.js", "charts.js", "styles.css", "config.js", ".nojekyll"):
            self.assertTrue((SITE / name).exists(), f"missing docs/{name}")

    def test_index_wires_scripts_and_meta(self):
        for needle in ('charset="utf-8"', 'name="viewport"', "styles.css", "config.js", "charts.js", "app.js", "i-bolt"):
            self.assertIn(needle, self.index)
        # no external JS/CSS/font dependencies (privacy + offline-friendly, no CDN)
        externals = re.findall(r'<(?:script|link)[^>]+(?:src|href)="(https?://[^"]+)"', self.index)
        self.assertEqual(externals, [], f"unexpected external assets: {externals}")

    def test_i18n_dictionary_complete(self):
        m_ar = re.search(r"ar: \{(.*?)\n    \},\n    en: \{", self.app, re.S)
        m_en = re.search(r"en: \{(.*?)\n    \}\n  \};", self.app, re.S)
        self.assertIsNotNone(m_ar, "ar dictionary not found")
        self.assertIsNotNone(m_en, "en dictionary not found")
        ar = set(re.findall(r'(?:^|\s)"?([A-Za-z_][A-Za-z0-9_]*)"?:\s*"', m_ar.group(1)))
        en = set(re.findall(r'(?:^|\s)"?([A-Za-z_][A-Za-z0-9_]*)"?:\s*"', m_en.group(1)))
        used = {k for k in re.findall(r'\bt\("([A-Za-z0-9_]+)"', self.app) if not k.endswith("_")}
        missing_ar = sorted(used - ar)
        missing_en = sorted(used - en)
        self.assertEqual(missing_ar, [], f"keys missing from ar: {missing_ar}")
        self.assertEqual(missing_en, [], f"keys missing from en: {missing_en}")
        self.assertGreater(len(ar), 250)
        self.assertEqual(ar - {"distribution"}, en - {"distribution"})

    def test_config_contract(self):
        for key in ("dataRepo", "publicRepo", "allowedUsers", "dataPath", "tokenUrl", "refreshSeconds", "pagesUrl"):
            self.assertIn(key + ":", self.config, f"config.js missing key {key}")
        self.assertIn("personal-access-tokens/new", self.config)
        # never ship a real token in the public repo
        self.assertNotRegex(self.config, r"github_pat_[A-Za-z0-9_]{20,}")
        self.assertNotRegex(self.config, r"ghp_[A-Za-z0-9]{20,}")

    def test_no_secrets_or_private_paths_in_public_files(self):
        blob = self.index + self.app + self.charts + self.styles + self.config
        self.assertNotIn("swcc2", blob)
        self.assertNotIn("telegram_token", blob.replace("token_name", ""))
        self.assertNotRegex(blob, r"9164801999")  # bot token prefix must never appear

    def test_github_api_only_endpoint(self):
        urls = set(re.findall(r"https://[a-zA-Z0-9.\-]+", self.app))
        allowed = {"https://api.github.com", "https://github.com", "https://github.com/settings/personal-access-tokens",
                   "https://github.com/settings/personal-access-tokens/new"}
        extra = {u for u in urls if u not in allowed and not u.startswith("https://github.com/")}
        self.assertEqual(extra, set(), f"unexpected external origins in app.js: {extra}")

    def test_metastock_indicative_warning_present(self):
        # the MetaStock tab must carry an explicit non-execution warning and production-only rule
        self.assertIn("ms-warning", self.app)
        self.assertIn("msWarnTitle", self.app)
        self.assertIn("msWarnProduction", self.app)
        self.assertIn("RESEARCH ONLY · NOT FOR EXECUTION", self.app)
        self.assertIn(".ms-warning", self.styles)
        # production engines on this machine must not reference MetaStock data
        import os
        v2 = Path(os.environ.get("TC_V2_DIR", str(Path.home() / "quant" / "v2")))
        if v2.exists():
            for fn in ("collector.py", "v3.py", "hazim.py", "tasiticks.py"):
                p = v2 / fn
                if p.exists():
                    self.assertNotIn("metastock", p.read_text(encoding="utf-8", errors="ignore").lower(), f"{fn} references MetaStock")

    def test_r5_liq45k_card_and_readiness_ui(self):
        # R5_Liq45k card: Arabic title, readiness progress counter, auto-green gate text
        self.assertIn("R5 — ارتداد الفجوة عالي السيولة (Liq ≥ 45k)", self.app)
        self.assertIn("R5 — High-Liquidity Gap Fade (Liq ≥ 45k)", self.app)
        self.assertIn("✅ جاهز للترقية إلى الإنتاج الفعلي (تفعيل تيليجرام)", self.app)
        self.assertIn("✅ Ready to promote to live production (enable Telegram)", self.app)
        self.assertIn("forward_test", self.app)
        self.assertIn("r5-fwd", self.app)
        self.assertIn(".r5-fwd", self.styles)
        self.assertIn(".r5-fwd-meter", self.styles)
        self.assertIn("prev_askwall", self.app)
        self.assertIn("هدف +1.50%", self.app)
        self.assertIn("target +1.50%", self.app)
        # Round 22 silent observation branches row inside the R5 card
        for needle in ("النخبة الليلية (vol_ratio ≥ 0.673)", "المتوازنة (vol_asym ≤ 0)",
                       "الدمج الذهبي (كلاهما معاً)", "Overnight elite (vol_ratio ≥ 0.673)",
                       "Balanced (vol_asym ≤ 0)", "Golden combo (both)"):
            self.assertIn(needle, self.app)
        for needle in ("observation_branches", "r5-obs", "golden_combo", "vol_asym_balanced", "vol_ratio_elite", "tal_heavy_buy"):
            self.assertIn(needle, self.app)
        self.assertIn("مفارقة TAL الأمس (ExecBuy ≥ 60%)", self.app)
        self.assertIn("Yesterday TAL paradox (ExecBuy ≥ 60%)", self.app)
        self.assertIn(".r5-obs", self.styles)
        self.assertIn(".r5-obs-grid", self.styles)
        # Depth L6..L20 radar card
        self.assertIn("رادار عمق الـ 20 أمراً (L6..L20)", self.app)
        self.assertIn("✅ اكتملت 15 جلسة عمق — جاهز لاختبار استراتيجية L6..L20", self.app)
        self.assertIn("depthRadarHtml", self.app)
        self.assertIn(".depth-radar", self.styles)
        self.assertIn(".depth-radar-meter", self.styles)
        # M1 card: silent +1.50% alternative target comparison box
        self.assertIn("رصد الهدف البديل +1.50% (Round 31 — مقارنة صامتة)", self.app)
        self.assertIn("Alternative +1.50% target monitor (Round 31 — silent comparison)", self.app)
        self.assertIn("alt_target_150", self.app)
        self.assertIn(".m1-alt", self.styles)
        self.assertIn(".m1-alt-grid", self.styles)

    def test_execution_monitor_card_ui(self):
        # Derayah Execution Monitor card: exact Arabic/English titles, required status fields, CSS classes
        for needle in (
            "مراقب وكيل التنفيذ — دراية أونلاين (Derayah Execution Monitor)",
            "Derayah Execution Monitor — Derayah Online Agent Monitor",
            "executionMonitorHtml", "execMonSession", "execMonSafety", "execMonLoginReq",
            "execMonBuyingPower", "execMonSlots", "execMonReserved", "execMonFifo",
            "execMonBlocksTitle", "execMonWarningsTitle", "SOFT_WARNING",
            "execution_news_radar_blocks.jsonl", "heartbeat_log.jsonl", "queue_runtime.json", "execution_state_700.json",
        ):
            self.assertIn(needle, self.app)
        for needle in (".exec-monitor-card", ".exec-monitor-grid", ".exec-monitor-panel", ".exec-monitor-title", ".exec-monitor-alert"):
            self.assertIn(needle, self.styles)
        # Round 45 Filter A silent box + Market Wisdom column in execution monitor
        for needle in ("filterABoxHtml", "مدى قريب ساخن (Filter A — Round 45)", "Hot Short-Range (Filter A — Round 45)",
                       "filter-a-box", "execMonWisdom", "exec-monitor-wisdom"):
            self.assertIn(needle, self.app)
        for needle in (".filter-a-box", ".filter-a-grid", ".exec-monitor-wisdom"):
            self.assertIn(needle, self.styles)
        # Round 46 Ask Spoof Relief silent box (V3 paper + M1 paper cards)
        for needle in ("askSpoofBoxHtml", "رفع الكبت البيعي الوهمي (Ask Spoof — Round 46)",
                       "Ask Spoof Relief (Round 46)", "ask-spoof-box", "askSpoofWith", "askSpoofWithout"):
            self.assertIn(needle, self.app)
        for needle in (".ask-spoof-box", ".ask-spoof-grid", ".ask-spoof-col.with"):
            self.assertIn(needle, self.styles)

    def test_security_hygiene_in_frontend(self):
        # token kept in browser storage only; never appended to arbitrary URLs
        self.assertIn("localStorage", self.app)
        self.assertIn("sessionStorage", self.app)
        self.assertNotIn("document.cookie", self.app)
        self.assertNotIn("eval(", self.app)
        # markdown renderer escapes user/report content before injecting HTML
        self.assertIn("function mdInline", self.app)
        self.assertIn("esc(s)", self.app)


    def test_v3_shooting_star_box_ui(self):
        for needle in ("رصد درع الشهاب الدفتري (Round 43 — مقارنة صامتة)",
                       "V3 الكامل (الأصلي)", "V3 النظيف (بدون الشهاب الدفتري — Round 43)",
                       "Book Shooting Star shield monitor (Round 43 — silent comparison)",
                       "Full V3 (original)", "Clean V3 (no Book Shooting Star — Round 43)",
                       "v3SSBoxTitle", "v3_shooting_star", "v3-ss-box"):
            self.assertIn(needle, self.app)
        self.assertIn(".v3-ss-box", self.styles)
        self.assertIn(".v3-ss-grid", self.styles)


class TestWorkflowsAndDocs(unittest.TestCase):
    def test_workflows_present(self):
        wf = ROOT / ".github" / "workflows"
        health = (wf / "healthcheck.yml").read_text(encoding="utf-8")
        self.assertIn("schedule", health)
        self.assertIn("workflow_dispatch", health)
        for name in ("tests.yml", "deploy.yml"):
            p = wf / name
            if p.exists():
                self.assertIn("python -m unittest", p.read_text(encoding="utf-8"))

    def test_docs_folder_pages_layout(self):
        # GitHub Pages is served from main /docs; the built site must live there with no data committed
        self.assertTrue((SITE / "index.html").exists())
        tracked = []
        try:
            import subprocess
            p = subprocess.run(["git", "ls-files"], cwd=str(ROOT), capture_output=True, text=True, timeout=10)
            tracked = p.stdout.splitlines()
        except Exception:  # noqa: BLE001
            pass
        if tracked:
            self.assertIn("docs/index.html", tracked)
            self.assertNotIn("docs/data/snapshot.json", tracked)
            self.assertNotIn("data/snapshot.json", tracked)

    def test_gitignore_protects_data(self):
        gi = (ROOT / ".gitignore").read_text(encoding="utf-8")
        for pat in ("data/", "data_repo/", "docs/data/", "cache/"):
            self.assertIn(pat, gi)

    def test_readme_exists(self):
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        self.assertGreater(len(readme), 500)


if __name__ == "__main__":
    unittest.main()
