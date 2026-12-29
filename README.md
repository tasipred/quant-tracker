# Quant Command Center — لوحة المتابعة الشاملة

لوحة متابعة (Tracker) لكل ما يفعله نظام التداول الكمي، من **Agent-Browser** على TickerChart Net إلى **الإشارة النهائية**:
المجمع، ملفات Parquet، الاختبار التاريخي، الإنتاج (V3 + هازم)، مختبر الأبحاث (50/50)، الاختبار الأمامي، الفحوصات، وسجل GitHub Actions.

- **الواجهة:** موقع ثابت (HTML/CSS/JS بلا أي مكتبات خارجية) يُنشر على **GitHub Pages** عبر **GitHub Actions**.
- **البيانات:** لقطة `snapshot.json` تُنشر في **مستودع GitHub خاص منفصل**، والوصول إليها محميّ بتسجيل دخول GitHub (رمز وصول دقيق الصلاحية للقراءة فقط).
- **المستودع العام** يحتوي الكود فقط: لا أسرار، لا بيانات إشارات، لا رمز تيليجرام.

---

## 1) المعمارية

```
┌──────────────── Mini-PC (Windows, Riyadh) ────────────────┐        ┌──────── GitHub ────────┐
│ agent-browser ─► collector.py ─► server_days/*.parquet    │        │  quant-tracker (عام)   │
│        (V3 15:11:30 · Hazim 10:00–10:55 · Telegram)       │        │  docs/ + workflows     │
│                         │                                 │        │  GitHub Pages + Actions│
│ lab/ (50/50 split) ─────┤                                 │        └───────────▲────────────┘
│ forward/ledger.json ────┤                                 │                    │
│                         ▼                                 │                    │ static site
│        tracker/pipeline/export_dashboard.py               │                    │
│        (reads logs/parquet/reports/scheduler, scrubs)     │        ┌───────────┴────────────┐
│                         │                                 │        │ quant-tracker-data     │
│        tracker/data/snapshot.json  ── publish_data.py ────┼───────►│ (خاص) data/snapshot.json│
│        (local dev copy in docs/data, git-ignored)         │  git   │ forward/ledger.json    │
└───────────────────────────────────────────────────────────┘        └───────────▲────────────┘
                                                                                 │ GitHub API (Contents: Read)
                                                                     المتصفح: تسجيل دخول GitHub ← رمز دقيق
```

**مسار البيانات:**
1. `agent-browser` (ملف `ab-profile` المسجّل، جلسة `tcnet`) يقرأ صفحة TickerChart Net.
2. `collector.py` يكتب `quotes.parquet` / `book_flow.parquet` / `liquidity.parquet` (ZSTD، كتابة ذرية كل 5 ثوانٍ) + سجل يومي في `~/quant/v2/logs/YYYY-MM-DD.log`.
3. V3 يقيّم عند `15:11:30` ويرسل الخطة إلى تيليجرام؛ هازم يراقب الصباح `10:00–10:55`؛ المخارج تعمل `10:00–14:30`.
4. `tracker/pipeline/export_dashboard.py` يبني لقطة شاملة (JSON) من الأرشيف الأخير + تقارير الإنتاج + المختبر + الاختبار الأمامي + السجل + المهام المجدولة + الجهاز، مع حذف الأسرار واسم مستخدم Windows.
5. `tracker/pipeline/publish_data.py` يدفع اللقطة إلى مستودع البيانات الخاص **فقط عند تغيّر المحتوى** (التغييرات الطفيفة مثل وقت التوليد لا تُنشئ Commit).
6. GitHub Pages يقدّم الواجهة؛ المتصفح يقرأ اللقطة من GitHub API باستخدام رمز المستخدم (يبقى في المتصفح فقط).

---

## 2) ماذا تعرض اللوحة؟

| القسم | المحتوى |
|---|---|
| **النظرة العامة** | 6 مؤشرات رئيسية، لوحة خط الأنابيب (9 عقد: المتصفح ← القراءة ← المخزن ← V3 ← تيليجرام ← المخارج ← الأرشيف ← المختبر ← الاختبار الأمامي)، عدسة آخر جلسة (قمع V3 وقمع الظل)، خطة الجلسة القادمة (اختيارات V3 + كمائن هازم + ظل مختبر الأبحاث)، منحنى حقوق الملكية، آخر الأخبار، قصة الحافة، نشاط الجلسات |
| **عدسة السوق** | كل الأسهم المؤهلة (251) عند 15:11:30 مع AucJ، جدار العرض، OBI، شراء تنفيذي، نسبة الحجم، الأذرع؛ بحث وفلترة وترتيب؛ أعلى سيولة/هبوط مزاد/CLV |
| **الإنتاج** | اختيارات V3 المخططة (تطابق إعادة التشغيل)، كمائن هازم للجلسة القادمة، الاختبار التاريخي الرسمي (منحنى، أرباح يومية، توزيع الأذرع والمخارج، 37 صفقة)، سجل المجمع وتيليجرام |
| **المختبر** | تقسيم 50/50 مع التطهير، عدّادات البحث، خارج العينة (مخطط تدريب/اختبار + جدول)، فشل الجولة 1 (فرط التخصيص)، فحص الميزات (Rank IC)، لوحة الصدارة، آخر التجارب، مكتبة الأبحاث والتقارير (قارئ Markdown داخلي) |
| **الاختبار الأمامي** | حالة التتبّع الورقي، المرشحون المجمّدون وقواعدهم، سجل التتبّع (فارغ حتى 2026-12-30)، حالة الاعتماد: **غير معتمد** |
| **البيانات والمجمع** | سجل اليوم (آخر 50 سطراً)، حالة المجمع والجدولة، المتصفح الآلي والملف الشخصي، ملفات آخر جلسة، مخطط النشاط، جدول 21 جلسة |
| **النظام والاختبارات** | 20 فحص صحة محلي (بيانات، إنتاج، مختبر، أمان)، GitHub Actions (مباشر)، الجهاز والطاقة، الأمان والخصوصية، إلغاء الرمز |

**المظهر:** داكن بطابع محطة كمية، عربي RTL افتراضياً مع تبديل كامل إلى الإنجليزية (LTR)، متجاوب مع الشاشات الصغيرة، تحديث تلقائي كل 60 ثانية.

---

## 3) المستودعات

| المستودع | النوع | المحتوى |
|---|---|---|
| `OWNER/quant-tracker` | **عام** | `docs/` + `pipeline/` + `tests/` + `.github/workflows/` + هذا الملف (لا بيانات) |
| `OWNER/quant-tracker-data` | **خاص** | `data/snapshot.json` + `forward/ledger.json` (تحدّث كل 5 دقائق أثناء الجلسة) |

> `OWNER` يُحدَّد تلقائياً عند إعداد GitHub؛ تُكتب القيم في `docs/config.js` قبل أول Push.

---

## 4) تسجيل الدخول (GitHub Auth)

الواجهة لا تستطيع إتمام OAuth التقليدي كموقع ثابت (GitHub لا يسمح بـ CORS لنقطة تبادل الرمز)، لذلك تستخدم **Fine-grained Personal Access Token** للقراءة فقط:

1. افتح الرابط من زر «فتح رابط GitHub وتوليد الرمز» (أو `docs/config.js → tokenUrl`).
2. الاسم: `quant-tracker-dashboard` — الصلاحية: 30–90 يوماً.
3. **Repository access:** Only select repositories → `OWNER/quant-tracker-data`.
4. **Permissions:** `Contents: Read-only` (و`Metadata: Read-only` تُضاف تلقائياً).
5. الصق الرمز في اللوحة → تتحقق اللوحة من `/user` ثم تقرأ `snapshot.json` من المستودع الخاص.

- الرمز يُخزَّن في `localStorage` (أو `sessionStorage` إن أزلت «تذكرني») ويُرسل فقط إلى `api.github.com`.
- `allowedUsers` في `config.js` قائمة اختيارية بأسماء GitHub المسموح لها (فارغة = أي مستخدم يملك رمزاً يقرأ المستودع الخاص).
- لإلغاء الوصول: زر «إلغاء الرمز من GitHub» أو حذف الرمز من GitHub Settings.

---

## 5) التشغيل المحلي

```powershell
$py = "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe"
cd C:\QUANT-CLAUDE\tracker

# 1) توليد اللقطة (يقرأ كل شيء، لا يعدّل الإنتاج)
& $py pipeline\export_dashboard.py

# 2) الاختبارات (واجهة + لقطة)
& $py -m unittest discover -s tests -v

# 3) معاينة محلية (config.js فيه dataRepo = "")
cd site; & $py -m http.server 8765 --bind 127.0.0.1    # http://127.0.0.1:8765/

# 4) نشر اللقطة إلى المستودع الخاص (فقط عند تغيّر المحتوى)
cd C:\QUANT-CLAUDE\tracker
& $py pipeline\publish_data.py

# 5) تصدير + نشر + سجل (يستخدمه المجدول كل 5 دقائق)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\export_and_push.ps1
```

**المهمة المجدولة:** `Quant Tracker Export` (يومياً 09:30 بتكرار كل 5 دقائق لمدة ~6 ساعات، + 21:00 لمزامنة تقارير المختبر). تُثبَّت عبر `scripts\install_schedule.ps1` إن لم تكن موجودة.

**النشر (مجلد docs):** GitHub Pages يُقدَّم مباشرة من مجلد `docs/` في الفرع `main` (Settings → Pages → Source: Deploy from a branch → `main` / `/docs`). أي Push يعدّل `docs/` يُحدّث الموقع تلقائياً خلال ~1 دقيقة دون الحاجة إلى Actions. ملفات Actions في المستودع (`healthcheck.yml`) تشغّل اختبارات الوحدة وفحص الموقع اليومي (07:00 الرياض) وتعمل تلقائياً بعد حل مشكلة الفواتير — ملاحظة: حساب GitHub الحالي موقوف مؤقتاً من Actions بسبب مشكلة فواتير، لذلك تعمل الصفحة عبر مجلد `docs/` الآن، وستعمل الـ Actions تلقائياً بعد حل المشكلة.

---

## 6) الخصوصية والأمان

- اللقطة لا تحتوي **إطلاقاً**: رمز تيليجرام، معرّف المحادثة، اسم مستخدم Windows (`swcc2`)، إشارات المحرك القديم («بلس 3» / «بلس 2 متذبذب»)، أو أي رمز GitHub.
- `export_dashboard.py` يفحص اللقطة آلياً بحثاً عن هذه القيم (`privacy_scan`) قبل الكتابة، والاختبارات تفشل إن ظهر أي منها.
- لوحة فحص الصحة تعرض 20 فحصاً محلياً (15+ مطلوباً في الاختبارات) ونتيجتها محفوظة داخل اللقطة.
- `.gitignore` يمنع `data/` و`data_repo/` و`docs/data/` و`cache/` من الدخول إلى المستودع العام؛ و`healthcheck.yml` يفشل إذا وُجدت.
- اللوحة **للقراءة فقط**: لا تنفّذ أوامر، لا ترسل تيليجرام، ولا تعدّل ملفات الإنتاج. الاعتماد والنقل يدويان وبموافقة أبو عمر الصريحة.

---

## 7) الملفات

```
tracker/
├─ pipeline/
│  ├─ export_dashboard.py      # مُصدِّر اللقطة (قراءة فقط + فحص خصوصية + اختبارات)
│  └─ publish_data.py          # Commit/Push إلى مستودع البيانات الخاص عند تغيّر المحتوى فقط
├─ docs/
│  ├─ index.html · styles.css · charts.js · app.js · config.js · .nojekyll
│  └─ data/snapshot.json       # نسخة محلية للمعاينة فقط (git-ignored)
├─ tests/
│  ├─ test_site_assets.py      # اختبارات الواجهة/i18n/الأمان (تعمل في GitHub Actions)
│  └─ test_export.py           # اختبارات تناسق اللقطة والأسرار (تعمل على الـ Mini-PC)
├─ scripts/
│  ├─ export_and_push.ps1 · run_export.cmd
│  └─ install_schedule.ps1
├─ .github/workflows/
│  ├─ deploy.yml               # Tests → Deploy GitHub Pages
│  └─ healthcheck.yml          # فحص يومي مجدول
├─ data_repo/                  # استنساخ محلي لمستودع البيانات الخاص (git-ignored)
└─ cache/                      # كاش إحصاءات الجلسات وسجل النشر (git-ignored)
```

---

## 8) استكشاف الأخطاء

| المشكلة | الحل |
|---|---|
| اللوحة تقول «الرمز لا يستطيع قراءة مستودع البيانات (404)» | تأكد من اسم `dataRepo` في `config.js` ومن صلاحية `Contents: Read-only` على المستودع الخاص |
| «ملف اللقطة غير موجود بعد» | شغّل `publish_data.py` أو `export_and_push.ps1` للتصدير الأول |
| «الرمز غير صالح (401)» | انتهت صلاحية الرمز أو أُلغي — أنشئ رمزاً جديداً |
| GitHub Actions فشل في Deploy | Settings → Pages → Source يجب أن يكون **GitHub Actions** |
| اللقطة لا تتحدّث أثناء الجلسة | تحقق من المهمة `Quant Tracker Export` وسجل `cache/export_push.log` |
| بيانات قديمة في GitHub Pages | الصفحة تقرأ من GitHub API مباشرة؛ اضغط زر التحديث أو انتظر 60 ثانية |
