/* Quant Command Center — front-end application (no build step, no external deps) */
(function () {
  "use strict";
  const CFG = window.QC_CONFIG || {};
  const CH = window.QCCharts;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ------------------------------------------------------------------ i18n
  const I = {
    ar: {
      dir: "rtl", brandSub: "مركز القيادة الكمي", nav_overview: "النظرة العامة", nav_market: "عدسة السوق", nav_metastock: "ميتاستوك", nav_production: "الإنتاج",
      nav_lab: "المختبر", nav_forward: "الاختبار الأمامي", nav_data: "البيانات والمجمع", nav_system: "النظام والاختبارات",
      msTitle: "تاريخ MetaStock — تكرتشارت لايف", msSub: "بيانات تاريخية ضخمة (يومي 1993–2026، 15/30 دقيقة سنتان، 1 دقيقة 68 جلسة) لاختبار الأذرع والاستراتيجيات — بدون دفتر أوامر",
      msSource: "المصدر", msUpdated: "آخر تحديث للملفات", msTimeframes: "الفريمات الزمنية", msTf: "الفريم", msKind: "النوع", msSymbols: "أكواد مقروءة", msEligible: "مؤهل للسوق الرئيسي",
      msBars: "الشموع", msRange: "المدى", msDates: "الأيام", msLatest: "تنتهي 2026-12-29", msZero: "ملفات 0 بايت", msEma: "EMASTER مبتور", msCoverage: "تغطية المؤهلين (أيام/رمز p50)",
      msCrossTitle: "المطابقة مع المسجل الحي (2026-12-29)", msCrossSub: "MetaStock مقابل Agent-Browser: الأسعار اليومية و AucJ و CLV و dayret",
      msField: "الحقل", msExact: "تطابق تام %", msWithin01: "ضمن 0.1%", msMedAbs: "وسيط الانحراف %", msTf2: "الفريم", msCorr: "ارتباط", msWithinPP: "ضمن 0.1 نقطة %", msSign: "تطابق الإشارة %",
      msStudiesTitle: "مختبر تاريخي استرشادي (غير معتمد للتنفيذ): عائلة هبوط المزاد و V3 Arm-2", msStudiesSub: "501 جلسة (15min، سنتان) + 68 جلسة (1min) — أرقام محاكاة ورقية افتراضية بقواعد مخارج V3 وعمولة 0.31% (أفضل 4 يومياً)؛ لا تُستخدم للتنفيذ أو لتعديل الإنتاج",
      msMatrixTitle: "مصفوفة السيولة × حد AucJ — 15min (متوسط صافي % / صفقات)", msRegimeTitle: "فلتر نظام TASI (فوق/تحت 200DMA) — 15min",
      msRobTitle: "المتانة: محاكاة متحفظة (low_first) مقابل متفائلة (high_first)", msRule: "القاعدة", msDays: "أيام", msAvgNet: "متوسط صافي %", msRet: "عائد %", msPort: "صافي SAR",
      msHazimTitle: "هازم الصانع — الاختبار التاريخي (الفرع السعري فقط)", msHazimSub: "كمائن هبوط المزاد ≤ -0.35%، تنفيذ Limit-On-Open، وقف -1.60%، تتبع +0.75%/-0.35%، خروج 10:55",
      msFill: "نسبة التعبئة %", msHazimTrap: "حساسية نسبة الكمين %", msHazimAucj: "حساسية حد هبوط المزاد %", msHazimStop: "حساسية وقف الحماية %",
      msExitTitle: "متانة محرك المخارج — 1min (346 إشارة)", msExitSub: "خط الأساس: وقف -1.80%، تفعيل +0.75%، تتبع -0.35%، خروج 14:30 — النتائج مستقرة (plateau)",
      msDailyTitle: "التاريخ اليومي الطويل (1993–2026)", msDailySub: "سلوك اليوم التالي حسب إغلاق اليوم السابق ونظام TASI (سيولة ≥ 5M)",
      msNotes: "ملاحظات البيانات", msDocs: "تقارير ميتاستوك", msNoData: "لم تُفحص بيانات MetaStock بعد — شغّل سكربتات مجلد metastock.",
      msSignals: "إشارات", msSensitivity: "الحساسية", msBucket: "الفئة", msNextOC: "غداً افتتاح→إغلاق %", msNextGap: "فجوة الافتتاح %",
      msIndicative: "استرشادي فقط — غير معتمد للتنفيذ",
      msWarnTitle: "تحذير هندسي: هذا التبويب «مختبر تاريخي استرشادي فقط» — غير معتمد للتنفيذ",
      msWarnProduction: "محركا الإنتاج V3 Operations Room وهازم الصانع يعتمدان حصرياً على بيانات تكرتشارت نت الحية (quotes + book_flow + liquidity) والخروج على last و bid فقط. يُمنع منعاً باتاً تعديل معادلاتهما أو عتباتهما بناءً على أرقام MetaStock.",
      msWarnB1: "فخ ترتيب الشمعة (15min High/Low Trap): شمعة 15 دقيقة لا تحمل ترتيباً زمنياً داخلياً (هل ضُرب الوقف -1.80% أولاً أم القمة +0.75% أولاً؟) ولا يوجد bid حقيقي؛ أرقام المحفظة المعروضة تستخدم المسار المتحفظ (low_first) وليست المتفائل، لكنها تبقى تقديرية وغير قابلة للتنفيذ على أرض الواقع.",
      msWarnB2: "فخ شمعة 1 دقيقة (Proxy): 68 جلسة فقط، وبلا دفتر أوامر ولا bid/ask حقيقي؛ الدخول والخروج تقديريان وليسا تنفيذيين.",
      msWarnB3: "فخ الافتتاح/التطابق: تطابق الإغلاق التام مع المسجل الحي 82.94% فقط (ضمن 0.1% = 99.6%، وسيط الانحراف ~0.0%)، والأسعار/السيولة تقديرية.",
      msWarnB4: "الاستخدام المسموح: توليد فرضيات ودراسات نظام سوق فقط؛ أي فكرة تُختبر في المختبر ثم الاختبار الأمامي الورقي ثم موافقة أبو عمر الصريحة قبل أي مساس بالإنتاج.",
      msResearchBadge: "RESEARCH ONLY · NOT FOR EXECUTION",
      msStrictTitle: "البحث الصارم (Zero Look-Ahead): تدريب 250 جلسة مقابل اختبار مستقبلي 251 جلسة — مخارج الإغلاق فقط",
      msStrictSub: "نماذج مجمّدة من نصف التدريب فقط · بدون استخدام high/low للمخارج · دخول/خروج بإغلاق الشموع فقط · عمولة 0.310% · اختبار OOS مرة واحدة",
      msStrictGate: "بوابة القبول في العينة المستقبلية: فوز ≥ 65% · PF ≥ 1.80 · أقصى تراجع ≤ 8% · صفقات مغلقة ≥ 40",
      msStrictNote: "النموذج M1 فقط اجتاز بوابة OOS في هذه الجولة (فوز 80.06% · PF 2.448 · تراجع 7.082% · 351 صفقة). M2 و M3 فشلا بفارق ضئيل في أقصى تراجع (> 8%). المسارَان 2 (NR7) و3 (RS pullback) لم ينتجا حافة على التدريب فاستُبعدا قبل الاختبار. هذه النتائج بحثية ولا تُعدّل الإنتاج؛ أي ترقية تمر بالمختبر ثم الاختبار الأمامي الورقي ثم موافقة أبو عمر.",
      msModel: "النموذج", msPeriod: "الفترة", msTrain250: "تدريب 250", msOos251: "OOS 251", msGate: "البوابة", msPass: "اجتاز", msFail: "فشل", msRuleShort: "القاعدة",
      m1Title: "M1 — الاختبار الأمامي الورقي الحي (سجل منفصل عن V3)", m1Sub: "النموذج المجتاز لبوابة OOS: AucJ ≤ -1.2% عند 15:11:30 · دخول بآخر سعر حقيقي (المزاد) · هدف +0.5% / وقف −4.0% / خروج وقتي 15:00 · تنفيذ على bid الحقيقي · عمولة 0.31%",
      m1PaperOnly: "ورقي فقط — بلا أوامر وبلا تيليجرام", m1Sessions: "جلسات التقييم", m1Waiting: "لم تبدأ بعد — أول تقييم حي عند 15:11:30 من أول جلسة تشغيل (2026-12-30).",
      m1Open: "مراكز ورقية مفتوحة", m1Closed: "صفقات ورقية مغلقة", m1NoClosed: "لا صفقات مغلقة بعد", m1Note: "السجل في ~/quant/v2/run/m1_paper.json منفصل تماماً عن v3_positions.json — V3 وهازم الصانع مقفلان بدون تعديل.",
      m1Start: "بدء التتبع", m1Target10: "الهدف: تقييم واقعي بعد 10 جلسات حية", m1OpenNone: "لا توجد مراكز مفتوحة حالياً", m1LastEval: "آخر تقييم", target: "الهدف",
      m1AltTitle: "رصد الهدف البديل +1.50% (Round 31 — مقارنة صامتة)", m1AltSub: "الأصل +0.50% مقابل البديل +1.50% بنفس الوقف −4% والخروج 15:00 — لا يغيّر قواعد M1 الحية", m1AltOriginal: "الأصلي +0.50%", m1AltCandidate: "البديل +1.50%", m1AltNet: "صافي الربح المغلق", m1AltWr: "نسبة الفوز", m1AltPf: "معامل الربح PF", m1AltTrades: "صفقات",
      nav_paper: "غرفة التداول الورقية", paperTitle: "غرفة التداول الورقية الحية (Live Paper Room)", paperSub: "محفظتان ورقيّتان مستقلتان: V3 (10,000 ر.س) + هازم الصانع (10,000 ر.س) = 20,000 ر.س · بدون أي تعديل على محركات الإنتاج",
      paperPaperOnly: "ورقي فقط — بلا أوامر حقيقية", paperUpdated: "آخر تحديث للسجل", paperEquity: "قيمة المحفظة الحالية", paperCash: "الكاش الحر", paperInvested: "المبلغ المستثمر",
      paperUnrealized: "ربح/خسارة غير محققة", paperRealized: "صافي الربح المحقق", paperTotalPnl: "إجمالي صافي الربح/الخسارة", paperReturn: "العائد على 20k",
      paperBooks: "توزيع المحافظ الورقية", paperBookV3: "V3 Operations Room — ورقي", paperBookHazim: "هازم الصانع — ورقي", paperCapital: "رأس المال", paperOpenCount: "مراكز مفتوحة", paperClosedCount: "صفقات مغلقة",
      v3SSBoxTitle: "رصد درع الشهاب الدفتري (Round 43 — مقارنة صامتة)", v3SSBoxSub: "Book Shooting Star 30m (13:30–15:00) — رصد فقط · قواعد دخول/خروج V3 الورقي دون تغيير", v3SSFull: "V3 الكامل (الأصلي)", v3SSClean: "V3 النظيف (بدون الشهاب الدفتري — Round 43)", v3SSTrades: "صفقات", v3SSWr: "نسبة الفوز", v3SSPf: "معامل الربح PF", v3SSNet: "صافي الربح", v3SSDd: "أقصى تراجع", v3SSExcluded: "مستبعد (شهاب)", v3SSUnknown: "غير مصنّف",
      paperOpenTitle: "المراكز الورقية المفتوحة الآن", paperOpenSub: "التقييم اللحظي على آخر سعر · التنفيذ الفعلي للخروج على bid الحقيقي", paperNoOpen: "لا توجد مراكز مفتوحة حالياً",
      paperClosedTodayTitle: "صفقات مغلقة اليوم", paperNoClosedToday: "لا صفقات مغلقة اليوم بعد", paperClosedRecentTitle: "آخر الصفقات المغلقة",
      paperCurveTitle: "منحنى نمو المحفظة التراكمي (Cumulative Net P&L)", paperCurveSub: "يومياً بالريال — إجمالي المحقق + غير المحقق", paperDailyTitle: "سجل المحفظة اليومي",
      paperMark: "آخر سعر (Mark)", paperMarketValue: "القيمة السوقية", paperUnrCol: "غير محقق", paperBook: "المحفظة", paperRulesTitle: "قواعد التنفيذ الورقي (مطابقة للواقع)",
      paperRulesText: "• هازم الصانع: يُنفَّذ الشراء الورقي فقط إذا تحقق open ≤ limit_px وبسعر open الفعلي (مخصص ثابت 1,000 ر.س لكل كمين = 10,000 ÷ 10 كمائن، ليتسع الكاش لجميع الكمائن العشرة). • V3: يُنفَّذ الشراء عند 15:11:30 بسعر last الفعلي بنفس اختيارات V3 (مع ترحيل مراكز 2026-12-29 الثلاثة 2084 و4040 و1301). • المخارج: في V3 الورقي وقف الحماية −1.80% يبدأ 10:02 (تأجيل دقيقتين لنفضة الافتتاح) بينما تفعيل الوقف المتحرك +0.75% وتتبعه من 10:00 · التفعيل على last والتنفيذ على bid الحقيقي لحظة الضرب (وإلا last) · خصم 0.310% كاملة من كل صفقة. • السجل: run\\paper_portfolio.json — مستقل تماماً عن v3_positions.json وm1_paper.json.",
      paperNoData: "لم يُنشأ سجل الغرفة الورقية بعد.", paperNoClosed: "لا صفقات مغلقة بعد", paperDailyOpen: "مفتوحة",
      r4Title: "R4_Axis4 — المحركان الموحدان (اختبار ورقي حي)", r4Sub: "سليف ورقي مستقل 10,000 ر.س: M1 بقناعة أفضل 3 عند 15:11:30 + ارتداد فجوة الافتتاح على الكاش الخامل فقط عند 10:00 · بلا رفع · هدف +0.5% / وقف −4% / 15:00 · تنفيذ على bid · عمولة 0.31%",
      r4PaperOnly: "ورقي فقط — بلا أوامر وبلا تيليجرام", r4Capital: "رأس المال", r4IdleCash: "الكاش الخامل", r4Open: "مراكز مفتوحة", r4Closed: "صفقات مغلقة", r4TotalPnl: "صافي الربح التراكمي",
      r4Equity: "قيمة السليف", r4Return: "العائد على 10k", r4OpenTitle: "المراكز المفتوحة — R4_Axis4", r4ClosedTitle: "آخر الصفقات المغلقة — R4_Axis4",
      r4NoOpen: "لا توجد مراكز مفتوحة حالياً", r4NoClosed: "لا صفقات مغلقة بعد", r4BookM1: "M1_TOP3 (مسائي)", r4BookGap: "GAP_IDLE (صباحي)",
      r4Waiting: "السليف جاهز — يبدأ صباح 2026-12-31: الذراع الصباحي 10:00 على الكاش الخامل ثم ذراع M1 عند 15:11:30.", r4LastSession: "آخر جلسة", r4Ledger: "السجل: ~/quant/v2/run/r4_axis4_paper.json — مستقل تماماً",
      r5Title: "R5 — ارتداد الفجوة عالي السيولة (Liq ≥ 45k)", r5Sub: "سليف ورقي مستقل 10,000 ر.س: 5 حصص × 2,000 · دخول 10:00–10:05 عند open ≥ 8 بعد prev_aucj ≤ 0 وفجوة ≤ −1% وprev_askwall ≥ 45,000 ر.س (درع سيولة الدفتر، بدء 2027-01-03) · خروج على last/تنفيذ bid من 10:15 حتى 15:00: هدف +1.50% / وقف −3% / خروج وقتي 15:00 من الجلسة التالية · عمولة 0.31%",
      r5PaperOnly: "ورقي فقط — بلا أوامر وبلا تيليجرام", r5Capital: "رأس المال", r5Slots: "الحصص (مشغولة / حرة)", r5SlotSize: "حجم الحصة", r5Open: "مراكز مفتوحة", r5Closed: "صفقات مغلقة", r5TotalPnl: "صافي الربح التراكمي",
      r5Equity: "قيمة السليف", r5Return: "العائد على 10k", r5OpenTitle: "المراكز المفتوحة — R5", r5ClosedTitle: "آخر الصفقات المغلقة — R5",
      r5NoOpen: "لا توجد مراكز مفتوحة حالياً", r5NoClosed: "لا صفقات مغلقة بعد", r5Waiting: "السليف جاهز — اختبار R5_Liq45k الأمامي يبدأ صباح الأحد 2027-01-03 بشرط prev_askwall ≥ 45,000 ر.س.",
      r5LastSession: "آخر جلسة", r5Ledger: "السجل: ~/quant/v2/run/r5_gap_paper.json — مستقل تماماً",
      r5Askwall: "سيولة دفتر الأمس",
      r5FwdTitle: "عدّاد جاهزية الترقية إلى الإنتاج", r5FwdSessions: "الجلسات الحية المنقضية", r5FwdOf: "من 10 جلسات اختبار أمامي",
      r5FwdWr: "نسبة الفوز التراكمية", r5FwdPf: "معامل الربح التراكمي", r5FwdNet: "صافي الربح المغلق",
      r5FwdGate: "بوابة الأمان: WR ≥ 75% · PF ≥ 1.80 · صافي ربح موجب", r5FwdStart: "بداية الاختبار: 2027-01-03",
      r5FwdCollecting: "قيد الاختبار الأمامي — لم تكتمل البوابة بعد", r5FwdReady: "✅ جاهز للترقية إلى الإنتاج الفعلي (تفعيل تيليجرام)",
      r5ObsTitle: "أداء الفروع المرصودة حياً (Round 22 — رصد صامت بلا تغيير للدخول)", r5ObsElite: "النخبة الليلية (vol_ratio ≥ 0.673)", r5ObsBalanced: "المتوازنة (vol_asym ≤ 0)", r5ObsGolden: "الدمج الذهبي (كلاهما معاً)", r5ObsTal: "مفارقة TAL الأمس (ExecBuy ≥ 60%)", r5ObsSignals: "إشارات", r5ObsClosed: "مغلقة",
      depthRadarTitle: "رادار عمق الـ 20 أمراً (L6..L20)", depthRadarSub: "عدّاد تلقائي لجلسات MBP10 + QO المكتملة — بعد 15 جلسة تُختبر استراتيجية L6..L20 آلياً", depthRadarSessions: "جلسة مكتملة", depthRadarReady: "✅ اكتملت 15 جلسة عمق — جاهز لاختبار استراتيجية L6..L20", depthRadarCollecting: "قيد التجميع — ننتظر اكتمال 15 جلسة عمق",
      filterATitle: "مدى قريب ساخن (Filter A — Round 45)", filterASub: "فرع رصد صامت بلا تغيير لقواعد الدخول أو الخروج: السهم حقق +1.50% داخل اليوم (high/open) في ≥2 من آخر 3 جلسات أو ≥3 من آخر 5 جلسات (بيانات أرشيف مكتملة قبل يوم الدخول فقط)", filterASignals: "إشارات", filterAClosed: "مغلقة", filterAOpen: "مفتوحة", filterAWr: "نسبة الفوز", filterAPf: "معامل الربح PF", filterANet: "صافي الربح", filterATarget: "هدف الفلتر",
      askSpoofTitle: "رفع الكبت البيعي الوهمي (Ask Spoof — Round 46)", askSpoofSub: "فرع رصد صامت بلا تغيير لقواعد الدخول أو الخروج: تناقص totaskvol مع Δinvol == 0 في نافذة ما قبل الدخول 14:30–15:10 (Round 46)", askSpoofFull: "كامل الصفقات", askSpoofWith: "مع Ask Spoof Relief", askSpoofWithout: "بدون Ask Spoof Relief", askSpoofTrades: "صفقات", askSpoofWr: "نسبة الفوز", askSpoofPf: "معامل الربح PF", askSpoofNet: "صافي الربح", askSpoofUnknown: "غير معروف",
      execMonWisdom: "الوعي الفيزيائي", execMonWisdomShort: "نقاط الوعي", execMonWisdomNone: "لا توجد أوامر بعد لعرض بصمة الوعي الفيزيائي", execMonWisdomBreak: "تفصيل الوعي الفيزيائي",
      nav_trades: "سجل الصفقات", tlogTitle: "سجل الصفقات الشامل (#trades)", tlogSub: "كل الصفقات من الإنتاج الفعلي والمختبر الورقي الحي — مرتبة من الأحدث للأقدم · الإحصائيات بعد العمولات",
      tlogProd: "الإنتاج الفعلي (V3 + هازم الصانع)", tlogLab: "المختبر الورقي الحي (R5 + R4_Axis4 + M1)", tlogGrand: "الإجمالي الكلي (Grand Total)",
      tlogOpen: "مفتوحة", tlogClosed: "مغلقة", tlogWr: "نسبة الصفقات الرابحة", tlogPf: "معامل الربح", tlogNet: "صافي الربح (ر.س)",
      tlogAll: "الكل", tlogStatusAll: "كل الحالات", tlogOpenStatus: "مفتوحة", tlogClosedStatus: "مغلقة", tlogSearch: "بحث برمز أو اسم السهم...",
      tlogStrategy: "الاستراتيجية", tlogEntryDate: "تاريخ الدخول", tlogExitDate: "تاريخ ووقت الخروج", tlogSymbol: "الرمز واسم السهم",
      tlogAlloc: "المخصص (ر.س)", tlogBuy: "سعر الشراء", tlogStop: "الوقف", tlogTarget: "الهدف / التفعيل", tlogExitPx: "سعر الخروج الفعلي",
      tlogReason: "سبب الخروج", tlogNetPct: "العائد الصافي %", tlogPnl: "الربح/الخسارة (ر.س)", tlogNoRows: "لا توجد صفقات مطابقة للفلتر",
      tlogNote: "ملاحظة: صفقات هازم الإنتاج مُستخرجة من سجل المجمع بمخصص افتراضي 1,000 ر.س لكل كمين وعمولة 0.310% (لا يوجد سجل وسيط منفصل لهازم) · صفقات V3 من v3_positions.json · المختبر الورقي من سجلات R5 وR4 وM1 المستقلة.",
      tlogHist: "V3 تاريخي — Backtest (ليس ضمن الإجمالي الحي)", tlogBacktest: "تاريخي · Backtest", tlogHistNote: "صفقات V3 التاريخية من إعادة تشغيل الأرشيف (production.v3.backtest.trades) معروضة للمراجعة فقط؛ لا تدخل في بطاقة الإنتاج الفعلي ولا في الإجمالي الحي (Grand Total) ولا في المختبر الورقي.",
      radarTitle: "درع الأخبار والأحقيات — Event & Corporate Actions Radar", radarSub: "إعلانات جوهرية حديثة (آخر 48 ساعة) وتواريخ أحقية/توزيعات/حقوق أولوية قادمة (خلال 48 ساعة) للأسهم المفتوحة حالياً في أي محفظة أو كمائن الغد المخططة",
      radarClear: "لا تنبيهات حالياً للأسهم المفتوحة أو كمائن الغد المخططة", radarAlerts: "تنبيه", radarAnnouncement: "إعلان جوهري حديث", radarCorporateAction: "أحقية/توزيعات قادمة",
      radarForOpen: "مفتوح في", radarForPlanned: "مخطط غداً", radarTracked: "أسهم المراقبة", radarOpen: "مفتوحة", radarPlanned: "مخططة", radarWindow: "نافذة 48 ساعة", radarNoData: "ملف نشرة الأخبار والأحقيات غير متوفر", radarSource: "المصدر: lab/ws_unified/news_probe.json",
      nav_command: "غرفة القيادة (اليوم)", nav_research: "الأبحاث التاريخية والنظام",
      execProd: "الإنتاج الفعلي", execProdSub: "V3 + هازم الصانع · محافظ حقيقية", execBalance: "الرصيد التقديري", execOpen: "المراكز المفتوحة", execNetClosed: "صافي الأرباح المغلقة",
      execPaper: "المختبر الورقي الحي", execPaperSub: "R5_Liq45k + R4 + M1 · ورقي فقط", execR5Fwd: "R5_Liq45k — الاختبار الأمامي", execR4: "R4_Axis4", execM1: "M1 الورقي",
      execRadar: "رادار الأخبار والأحقيات", execRadarSub: "أي إعلان جوهري أو أحقية قادمة لأسهمنا خلال 48 ساعة", execRadarAlert: "تنبيه نشط", execRadarClear: "لا تنبيهات", execRadarTracked: "سهم مراقب",
      execPulse: "نبض السيرفر", execPulseSub: "المجمع والأرشيف والتحديث الحي", execPulseNext: "الافتتاح القادم", execPulseLast: "آخر تحديث للبيانات",
      execMonTitle: "مراقب وكيل التنفيذ — دراية أونلاين (Derayah Execution Monitor)", execMonSub: "مراقبة مستقلة لحالة جلسة دراية والنبض والقوة الشرائية ووضع الأمان والخانات وسجل الطابور FIFO والحجب الآلي برادار الأخبار — قراءة فقط",
      execMonSession: "حالة الجلسة والنبض", execMonSessionStatus: "حالة الجلسة", execMonAlive: "متصل", execMonLoginReq: "يحتاج دخول (LOGIN_REQUIRED)", execMonUnknown: "غير معروف",
      execMonLastBeat: "آخر نبضة", execMonBuyingPower: "القوة الشرائية الحقيقية", execMonNoBeat: "لا نبضات مسجلة بعد", execMonAlert: "تنبيه جلسة نشط",
      execMonSafety: "وضع الأمان والخانات", execMonMode: "الوضع", execMonDryRun: "DRY_RUN", execMonLive700: "LIVE 700", execMonSlots: "الخانات المشغولة", execMonSlotsUnit: "خانات × 220 ر.س",
      execMonReserved: "المبلغ المحجوز", execMonRemaining: "المتبقي من 700", execMonAutoConfirm: "التأكيد التلقائي", execMonOff: "مغلق (False)", execMonOn: "مفعّل (True)",
      execMonFifo: "سجل الطابور والحجب الآلي (FIFO)", execMonQueueTitle: "آخر أوامر الطابور", execMonBlocksTitle: "الحجب الآلي برادار الأخبار", execMonWarningsTitle: "تنبيهات رادار روتينية (SOFT_WARNING)",
      execMonQueueEmpty: "لا أوامر مسجلة في الطابور بعد", execMonBlocksEmpty: "لا أوامر محجوبة برادار الأخبار", execMonWarningsEmpty: "لا تنبيهات روتينية مسجلة",
      execMonTime: "الوقت", execMonStrategy: "الاستراتيجية", execMonSymbol: "الرمز", execMonDecision: "القرار / الحالة", execMonReason: "السبب", execMonDetail: "التفصيل", execMonTitleNews: "عنوان الإعلان",
      execMonCount: "عدد الأوامر", execMonSoft: "SOFT_WARNING", execMonNoData: "بيانات مراقب التنفيذ غير متاحة بعد", execMonFilesNote: "المصدر: C:\\QUANT-CLAUDE\\execution\\queue_runtime.json · execution_state_700.json · heartbeat_log.jsonl · execution_news_radar_blocks.jsonl",
      todayPlanTitle: "خطة الجلسة القادمة", todayPlanSub: "اختيارات V3 وكمائن هازم الصانع — ببطاقات كبيرة سهلة القراءة", todayV3Title: "اختيارات V3 للمزاد القادم", todayV3Sub: "تُحدَّث بعد 15:11:30 · الخميس بلا دخول", todayHazimTitle: "كمائن هازم الصانع الصباحية", todayHazimSub: "أوامر Limit-On-Open عند سعر الكمين · 10:00–10:55", todayOpenTitle: "المراكز المفتوحة الآن في كل المحافظ", todayOpenSub: "الإنتاج الفعلي + المختبر الورقي الحي", todayNoPicks: "لا توجد اختيارات جديدة لهذه الجلسة", todayNoOpen: "لا توجد مراكز مفتوحة حالياً", todayEntry: "الدخول", todayStop: "الوقف", todayTargetPx: "الهدف / التفعيل", todayUnrealized: "العائد الحالي", todayStrategy: "المحفظة",
      resTitle: "الأبحاث التاريخية والنظام", resSub: "كل الأقسام محفوظة داخل بطاقات قابلة للطي والفتح — اضغط على أي قسم لعرضه", resProd: "الإنتاج الفعلي وباكتيست V3", resProdSub: "خطة V3، هازم، اختبار V3 التاريخي، سجل التلغرام", resMarket: "عدسة السوق والكون المؤهل", resMarketSub: "بيانات الجلسة الأخيرة، الفلاتر، أفضل الفرص", resMeta: "اختبارات ميتاستوك التاريخية", resMetaSub: "501 جلسة · نماذج صارمة · هازم 15 دقيقة/دقيقة", resLab: "المختبر والأبحاث (OOS)", resLabSub: "النتائج، الفرضيات، الملفات المجمدة", resForward: "الاختبار الأمامي", resForwardSub: "سجل الاختبار الأمامي والمرشحات", resData: "البيانات والمجمع والأرشيف", resDataSub: "ملفات الجلسات، المهام المجدولة، حالة الجهاز", resSystem: "صحة النظام والاختبارات", resSystemSub: "فحوص اللقطة، الاختبارات الآلية، السجلات", accExpand: "فتح القسم", accCollapse: "طي القسم",
      paperSummaryTitle: "المحافظ الورقية الحية", paperSummarySub: "بطاقات موحّدة للمحافظ الثلاثة مع أشرطة تقدم واضحة", paperR5Title: "R5_Liq45k — ارتداد الفجوة عالي السيولة", paperR4Title: "R4_Axis4 — المحركان الموحدان", paperM1Title: "M1 الورقي — عودة مزاد الإغلاق", paperProgress: "التقدم", paperSessions: "الجلسات", paperOpenPositions: "مراكز مفتوحة", paperClosedTrades: "صفقات مغلقة", paperTotalPnlShort: "صافي الربح",
      refresh: "تحديث", signout: "خروج", langBtn: "EN", autoRefresh: "تحديث تلقائي", lastSync: "آخر مزامنة", sync: "مزامنة",
      liveBadge: "مباشر", liveUpdated: "آخر تحديث", liveError: "تعذّر التحديث",
      localMode: "وضع محلي — لم يُربط مستودع البيانات الخاص على GitHub بعد؛ البيانات من ملف محلي.",
      localModeShort: "بيانات محلية", privateData: "بيانات خاصة", refreshed: "تم التحديث", refreshFail: "فشل التحديث",
      footerNote: "لوحة قراءة فقط · لا تنفّذ أوامر ولا تعدّل الإنتاج · الاعتماد يتطلب موافقة أبو عمر الصريحة",
      footerAuto: "التحديث التلقائي بعد", sec: "ث",
      loading: "جارٍ التحميل…", noData: "لا توجد بيانات", close: "إغلاق", viewAll: "عرض الكل", open: "فتح", copy: "نسخ",
      markSeen: "تعليم الكل كمقروء", newItems: "جديد",
      // login
      loginTitle: "كل ما يفعله النظام…", loginTitle2: "من المتصفح إلى الإشارة.",
      loginLead: "لوحة متابعة شاملة لخط الإنتاج الكمي: المتصفح الآلي، المجمع، الإشارات، المختبر، والاختبار الأمامي — في مكان واحد، مع بيانات خاصة على GitHub.",
      f1t: "خط الأنابيب كاملاً", f1s: "Agent-Browser ← قراءة الصفحة ← Parquet ← V3 ← تيليجرام ← المخارج ← المختبر",
      f2t: "ماذا يرى النظام الآن", f2s: "251 سهماً مؤهلاً، هبوط المزاد AucJ، جدار العرض، OBI، ومرشحات V3 لحظة بلحظة",
      f3t: "مختبر أبحاث واختبار OOS", f3s: "نتائج التدريب/الاختبار 50/50، لوحة الصدارة، دراسة الحافة، ومكتبة الأبحاث",
      f4t: "محمي بحساب GitHub", f4s: "رمز وصول دقيق الصلاحية للقراءة فقط على مستودع البيانات الخاص؛ الكود العام لا يحوي أي بيانات",
      loginCardTitle: "تسجيل الدخول بـ GitHub", loginCardSub: "استخدم رمز وصول دقيق الصلاحية (Fine-grained token) للقراءة فقط من مستودع البيانات الخاص. يبقى الرمز في متصفحك فقط ويُرسل إلى api.github.com حصراً.",
      step1: "افتح رابط إنشاء الرمز على GitHub وسجّل الدخول.",
      step2: "الاسم: <code>quant-tracker-dashboard</code> · الصلاحية: 30–90 يوماً.",
      step3: "صلاحيات المستودع: Only select repositories ← <code>{repo}</code> · الصلاحية: <code>Contents: Read-only</code> (وMetadata تُضاف تلقائياً).",
      step4: "أنشئ الرمز وانسخه والصقه هنا.",
      openTokenLink: "فتح رابط GitHub وتوليد الرمز", tokenPlaceholder: "github_pat_… أو ghp_… الصق الرمز هنا",
      signInBtn: "تسجيل الدخول وعرض اللوحة", signingIn: "جارٍ التحقق من GitHub…", remember: "تذكرني على هذا الجهاز (localStorage)",
      loginFoot: "لا نحتفظ بأي شيء على أي خادم · يمكنك إلغاء الرمز في أي وقت من إعدادات GitHub",
      errNoToken: "الصق رمز GitHub أولاً.", errBadToken: "الرمز غير صالح أو منتهي (401). أنشئ رمزاً جديداً.", errForbidden: "هذا الحساب غير مسموح له بعرض اللوحة.", errNoRepo: "الرمز لا يستطيع قراءة مستودع البيانات (404). تأكد من المستودع وصلاحية Contents: Read-only.", errNoData: "ملف اللقطة snapshot.json غير موجود في المستودع بعد.", errGeneric: "تعذّر الاتصال بـ GitHub. تحقق من الشبكة وحاول مجدداً.",
      demoLink: "عرض بيانات محلية (وضع التجربة)", localNoteTitle: "وضع محلي / تجريبي", localNoteBody: "لم يتم تعيين dataRepo في config.js. اللوحة تعرض ملف اللقطة المحلي ولا تتصل بـ GitHub.",
      // common
      system: "النظام", collector: "المجمع", browser: "المتصفح الآلي", production: "الإنتاج", lab: "المختبر", forward: "الاختبار الأمامي",
      status: "الحالة", nextOpen: "الافتتاح القادم", inLabel: "بعد", scheduled: "مجدول", ready: "جاهز", running: "يعمل", idle: "خامل",
      recording: "يسجّل الآن", stale: "متوقف عن الكتابة", notStarted: "لم يبدأ", unknown: "غير معروف", session: "الجلسة", latest: "الأحدث",
      archive: "الأرشيف", sessions: "جلسات", complete: "مكتملة", incomplete: "ناقصة", legacyExcluded: "مستبعدة (بلا book_flow)",
      trades: "صفقات", winRate: "نسبة الصفقات الرابحة", profitFactor: "معامل الربح", maxDD: "أقصى تراجع", netSAR: "صافي SAR", grossSAR: "إجمالي SAR",
      costs: "التكاليف", backtest: "الاختبار التاريخي", baseline: "خط الأساس V3", train: "تدريب", test: "اختبار OOS", purge: "تطهير",
      oosTest: "اختبار خارج العينة", shadow: "ظل — غير معتمد", notApproved: "غير معتمد", eligible: "مؤهل", notEligible: "غير مؤهل",
      source: "المصدر", archetype: "العائلة", description: "الوصف", score: "النتيجة", kept: "محتفظ به", rejected: "مرفوض", runs: "تجارب",
      llm: "LLM", fallback: "طفرات", manual: "يدوي", avgTrade: "متوسط الصفقة", exit: "الخروج", reason: "السبب", entry: "الدخول", qty: "الكمية",
      alloc: "المخصص", invested: "المستثمر", stop: "وقف الحماية", trigger: "تفعيل التتبع", arms: "الأذرع", value: "القيمة", close: "الإغلاق",
      dayret: "تغير اليوم", aucj: "AucJ", obi: "OBI", execbuy: "شراء تنفيذي", sizeratio: "نسبة الحجم", askwall: "جدار العرض", clv: "CLV",
      nif: "تدفق مؤسسي", name: "الاسم", symbol: "الرمز", date: "التاريخ", time: "الوقت", type: "النوع", details: "التفاصيل",
      // overview
      kpiSystem: "حالة النظام", kpiArchive: "الأرشيف", kpiV3: "V3 — الاختبار التاريخي", kpiChampion: "بطل المختبر (ظل)", kpiPlan: "خطة الجلسة القادمة", kpiHealth: "صحة النظام والاختبارات",
      kpiSystemSubIdle: "المجمع جاهز للجلسة القادمة", kpiSystemSubRec: "المجمع يسجّل الآن", kpiArchiveSub: "آخر جلسة {d} · {c}/{t} مكتملة",
      kpiV3Sub: "{wr}% فوز · PF {pf} · {n} صفقة", kpiChampionSub: "خارج العينة {test} · تدريب {train}", kpiPlanSubV3: "{n} أسهم V3 · {h} كمائن هازم",
      kpiPlanSubNone: "لا توجد اختيارات لهذه الجلسة", kpiHealthSub: "{p}/{t} فحص ناجح", kpiHealthSubGh: "آخر GitHub Action: {s}",
      pipelineTitle: "من المتصفح إلى الإشارة", pipelineSub: "نظرة شاملة على كل طبقة: المتصفح الآلي ← قراءة الصفحة ← مخزن Parquet ← V3 ← تيليجرام ← المخارج ← الأرشيف ← المختبر ← الاختبار الأمامي",
      legendOk: "يعمل", legendIdle: "خامل/ينتظر", legendWarn: "تحذير", liveFlow: "تدفّق الإنتاج", clickNode: "اضغط على أي عقدة للانتقال إلى قسمها",
      latestLens: "عدسة آخر جلسة", latestLensSub: "ما رآه النظام عند 15:11:30 بتوقيت الرياض", funnelV3: "قمع V3 الإنتاجية", funnelShadow: "قمع مرشح الظل (4M wall)",
      funnel_universe: "الكون المؤهل", funnel_close: "الإغلاق ≥ 8", funnel_value: "السيولة ≥ الحد", funnel_arms: "اجتاز الأذرع", funnel_aucj: "AucJ ≤ -0.60", funnel_picks: "الاختيارات",
      breadth: "اتساع السوق", advancers: "صاعدة", decliners: "هابطة", totalValue: "إجمالي قيمة السوق", eligibleUniverse: "الأسهم المؤهلة", scoredAt: "الوقت",
      nextPlan: "خطة الجلسة القادمة", nextPlanSub: "V3 الإنتاجية + كمائن هازم الصباحية (بناءً على آخر جلسة)", v3Planned: "اختيارات V3 المخططة", hazimTraps: "كمائن هازم", noPicks: "لا توجد اختيارات",
      shadowPicks: "اختيارات الظل (غير منفذة)", livePositions: "المراكز الحية", replayNote: "إعادة تشغيل ميزات {d} — تتطابق مع الاختيارات الرسمية المفتوحة",
      equityTitle: "منحنى حقوق الملكية — V3", equitySub: "رأس مال 10,000 ر.س · صافي بعد عمولة 0.31% · إعادة استثمار تراكمية", dailyTitle: "الأداء اليومي — V3",
      whatsNew: "أحدث ما جدّ", whatsNewSub: "خط زمني موحّد للإنتاج والمختبر والأبحاث والاختبار الأمامي", noNew: "لا جديد منذ آخر زيارة",
      sessionActivityTitle: "نشاط الجلسات", sessionActivitySub: "عدد التيكات المسجلة لكل جلسة (بنفسجي=تدريب، كهرماني=تطهير، سماوي=اختبار، رمادي=قديم ناقص)",
      edgeTitle: "قصة الحافة المكتشفة", edgeSub: "الجولة 1: ML انهار خارج العينة · الجولة 2: عائلة auction_drop صمدت",
      edgeR1: "الجولة 1 — ML Ridge (فرط تخصيص)", edgeR2: "الجولة 2 — Auction Drop (صمدت)", edgeBase: "خط الأساس V3",
      trainShort: "تدريب", testShort: "اختبار", openLab: "فتح المختبر", openForward: "الاختبار الأمامي",
      // market
      marketTitle: "عدسة السوق", marketSub: "كل ما رآه النظام في آخر جلسة عند 15:11:30 — الميزات النقطية، الأذرع، والمرشحات",
      marketTopValue: "أعلى سيولة", marketTopDrops: "أعمق هبوط مزاد (AucJ)", marketTopPeaks: "أعلى إغلاق في المدى (CLV)",
      universeTitle: "مستكشف الكون", universeSub: "ابحث وصفِّ ورتّب كل الأسهم المؤهلة الرئيسية (بلا ريت/صكوك/نمّو/صناديق)",
      fAll: "الكل", fV3: "أذرع V3", fChamp: "مرشح الظل", fLiq: "سيولة ≥ 1.5M", fGain: "صاعدة", fLose: "هابطة",
      searchPlaceholder: "ابحث بالرمز أو الاسم…", showMore: "عرض المزيد", showAll: "عرض الكل", showing: "عرض {a} من {b}", flagV3: "V3", flagShadow: "ظل",
      col_askwallpct: "جدار العرض %", col_flags: "إشارات",
      // production
      prodTitle: "الإنتاج", prodSub: "المحرّكات المعتمدة فقط: V3 Operations Room (المزاد الختامي) وهازم الصانع (كسر الصانع الصباحي)",
      v3Card: "V3 Operations Room", v3Rules: "القواعد", v3BacktestTitle: "الاختبار التاريخي الرسمي — 18 جلسة مكتملة", v3BacktestSub: "من 2026-12-06 إلى 2026-12-29 · بدون خميس · العمولة 0.310%",
      plannedPicksTitle: "اختيارات V3 للجلسة القادمة", plannedPicksSub: "{d} · 4 مراكز كحد أقصى · توزيع متساوٍ بحد 4,000 ر.س للسهم",
      backtestMeta: "{n} صفقة · {w} ربح / {l} خسارة · {days} يوم إشارة ({pos} موجب)",
      armsDist: "توزيع الأذرع", exitsDist: "أسباب الخروج", exit_trailing: "وقف متحرك", exit_stop: "وقف حماية", exit_time: "خروج وقتي",
      tradesTitle: "سجل الصفقات", tradesSub: "كل صفقات V3 التاريخية (37) — اضغط للتصفية", tAll: "الكل", tWins: "رابحة", tLosses: "خاسرة",
      hazimTitle: "هازم الصانع — كمائن الصباح", hazimSub: "جلسة {d} · شراء Limit-On-Open عند سعر الكمين · وقف -1.60% · تتبع +0.75% ← -0.35% · خروج 10:55",
      hazimType: "النوع", hazimCut: "هبوط مزاد", hazimInst: "إغلاق مؤسسي", hazimTrap: "سعر الكمين", hazimYc: "إغلاق الأمس",
      telegramTitle: "تيليجرام وسجل التشغيل", telegramSub: "بوت {bot} · القناة {chat} · وضع الإنتاج فقط (رسائل الاختبار ممنوعة)", tgEvents: "أحداث تيليجرام في السجل", tgNoLogs: "لا توجد سجلات تشغيل حية بعد — أول جلسة حية 2026-12-30 09:25",
      logEmpty: "لا توجد سجلات لهذا اليوم بعد", liveLog: "سجل المجمع",
      // lab
      labTitle: "مختبر الأبحاث الكمي", labSub: "بحث على نصف التدريب فقط · اختبار خارج العينة مجمّد · لا تُعتمد أي استراتيجية بدون موافقة أبو عمر",
      splitTitle: "بروتوكول التقسيم 50/50 (بدون رؤية المستقبل)", splitSub: "{n} جلسة مكتملة · تطهير الحدود {p} · تدريب {tr} جلسات · اختبار {te} جلسات",
      splitLegacy: "قديم", splitTrain: "تدريب", splitPurge: "تطهير", splitTest: "اختبار",
      labCounts: "إحصاءات البحث", labRuns: "تجارب مسجلة", labKept: "محتفظ بها", labEligible: "مؤهلة", labLlm: "مقترحات LLM", labFallback: "طفرات برمجية",
      oosTitle: "خارج العينة — التدريب مقابل الاختبار", oosSub: "المرشحون اختيروا على التدريب فقط ثم جمّدوا وقُيّموا مرة واحدة على نصف الاختبار",
      r1Title: "الجولة 1 — فشل فرط التخصيص", r1Sub: "عائلات ML Ridge و V3 rules تفوقت على التدريب ثم انهارت في الاختبار",
      r1Run: "المرشح", r1Note: "الخلاصة: ML +316.86 تدريب ← +58.71 اختبار فقط. تم استبعاده.",
      featureTitle: "فحص الميزات على نصف التدريب", featureSub: "ارتباط رتبي مستعرض (Rank IC) مع صافي عائد الخروج لليوم التالي — أقوى إشارة: AucJ سالب",
      featureOutcome: "توزيع النتائج على نصف التدريب:",
      leaderboardTitle: "لوحة الصدارة (نصف التدريب)", leaderboardSub: "أفضل 20 نتيجة فريدة مؤهلة — عمود OOS يظهر نتيجة الاختبار إن وُجدت",
      runsTitle: "آخر التجارب", runsSub: "سجل نتائج نصف التدريب (results_split.tsv)",
      libraryTitle: "مكتبة الأبحاث والتقارير", librarySub: "الدراسات والوثائق المحفوظة في المختبر — اضغط للقراءة داخل اللوحة",
      col_testNet: "صافي OOS", col_testWr: "فوز OOS", col_testPf: "PF OOS", col_testDd: "DD OOS",
      docOpen: "قراءة", reportsTitle: "أحدث تقارير المختبر", reportsSub: "ملفات المخرجات البحثية مرتبة بالأحدث",
      // forward
      fwdTitle: "الاختبار الأمامي (ورقي)", fwdSub: "تتبّع المرشحين المجمّدين على جلسات جديدة فقط بعد 2026-12-29 — لا تنفيذ ولا تعديل للإنتاج",
      fwdWaitTitle: "بانتظار جلسات جديدة", fwdWaitBody: "لم تُسجَّل أي جلسة بعد 2026-12-29. ستبدأ أول جلسة أمامية تلقائياً عند تسجيل 2026-12-30 من المجمع. شغّل studies/forward_tracker.py بعد كل جلسة.",
      fwdStatus: "حالة الاختبار الأمامي", fwdSessions: "جلسات أمامية", fwdCandidates: "المرشحون المجمّدون", fwdStartAfter: "تبدأ بعد",
      fwdApproval: "حالة الاعتماد", fwdNotApproved: "لا يوجد اعتماد — الإنتاج لم يُلمس", fwdNotApprovedBody: "أي نقل للإنتاج يتطلب موافقة أبو عمر الصريحة عبر lab.py approve ثم النقل اليدوي. حتى ذلك الحين تبقى هذه الاستراتيجيات ظلاً ورقيّاً.",
      fwdRules: "قواعد المرشح", fwdLedgerTitle: "سجل التتبّع", fwdDoc: "قراءة تقرير الاختبار الأمامي",
      // data
      dataTitle: "البيانات والمجمع", dataSub: "من المتصفح الآلي إلى ملفات Parquet — حالة الطبقة الخلفية وسلامة الأرشيف",
      collectorTitle: "المجمع — الحالة الحية", collectorSub: "Collector V2 عبر agent-browser على TickerChart Net",
      browserTitle: "المتصفح الآلي والملف الشخصي", browserSub: "vercel-labs/agent-browser — جلسة tcnet",
      logTitle: "سجل اليوم", logSub: "آخر 50 سطراً من أحدث ملف سجل",
      filesTitle: "ملفات آخر جلسة", filesSub: "المخططات الثلاثة الأساسية — كتابة ذرية كل 5 ثوانٍ",
      sessionsTitle: "جدول الجلسات", sessionsSub: "كل الجلسات المسجلة: التغطية، الأحجام، الصفوف، وتقسيم المختبر",
      dataRange: "المدى", filesCount: "الملفات", span: "المدة", gaps: "فجوات > 90ث", rawSymbols: "رموز خام", fillRate: "التغطية",
      // system
      sysTitle: "النظام والاختبارات", sysSub: "فحوصات الصحة، GitHub Actions، حالة الجهاز، والأمان",
      checksTitle: "فحوصات الصحة (اختبارات محلية)", checksSub: "تُنفَّذ عند كل تصدير للقطة — {p} ناجح · {w} تحذير · {f} فشل",
      ghTitle: "GitHub Actions والنشر", ghSub: "مستودع الكود العام (بلا بيانات) · مستودع البيانات الخاص · GitHub Pages",
      ghRun: "التشغيل", ghWorkflow: "سير العمل", ghEvent: "الحدث", ghConclusion: "النتيجة", ghWhen: "الوقت", ghOpen: "فتح على GitHub",
      ghNoRuns: "لا توجد تشغيلات بعد", ghNotConfigured: "publicRepo غير مهيأ في config.js", ghRepo: "المستودع", ghActions: "Actions", ghPages: "الصفحة",
      ghCommit: "آخر Commit", ghEnv: "بيئة النشر",
      machineTitle: "الجهاز والجدولة", machineSub: "Mini-PC · Windows · Asia/Riyadh",
      privacyTitle: "الأمان والخصوصية", privacySub: "كيف تُحمى البيانات والرموز",
      p1: "الكود العام يحتوي HTML/CSS/JS فقط — لا أسرار ولا بيانات إشارات ولا رمز تيليجرام.", p2: "البيانات (snapshot.json) في مستودع GitHub خاص منفصل، ويُقرأ برمز وصول دقيق الصلاحية (Contents: Read-only) يبقى في متصفحك.", p3: "المُصدِّر يحذف رمز تيليجرام ومعرّف المحادثة واسم مستخدم Windows من اللقطة، ويفحص ذلك آلياً قبل النشر.", p4: "لا تنفّذ اللوحة أي أوامر تداول ولا تعدّل أي ملف إنتاجي؛ الاعتماد والنقل يدويان وبموافقة صريحة.",
      revoke: "إلغاء الرمز من GitHub", signoutBtn: "تسجيل الخروج من اللوحة",
      taskMain: "المهمة المجدولة", taskGuard: "مهمة الحارس", taskNext: "التشغيل القادم", taskLast: "آخر تشغيل", taskState: "الحالة",
      powerSleep: "السكون (AC / DC)", powerHib: "الإسبات (AC / DC)", disabled: "معطّل", minutes: "دقيقة",
      // misc units
      tradesWord: "صفقة", daysWord: "يوم", fromWord: "من", toWord: "إلى", atWord: "عند",
      "return": "العائد على 10k", first_live: "أول جلسة حية",
    },
    en: {
      dir: "ltr", brandSub: "QUANT COMMAND CENTER", nav_overview: "Overview", nav_market: "Market Lens", nav_metastock: "MetaStock", nav_production: "Production",
      nav_lab: "Lab", nav_forward: "Forward", nav_data: "Data & Collector", nav_system: "System & Tests",
      msTitle: "MetaStock history — TickerChart Live", msSub: "Large historical dataset (Daily 1993–2026, 15/30-min 2 years, 1-min 68 sessions) to test arms and intraday strategies — no order book",
      msSource: "Source", msUpdated: "Files updated", msTimeframes: "Timeframes", msTf: "Timeframe", msKind: "Kind", msSymbols: "Readable symbols", msEligible: "Main-market eligible",
      msBars: "Bars", msRange: "Range", msDates: "Dates", msLatest: "End 2026-12-29", msZero: "0-byte files", msEma: "EMASTER truncated", msCoverage: "Eligible coverage (dates/symbol p50)",
      msCrossTitle: "Live recorder cross-check (2026-12-29)", msCrossSub: "MetaStock vs Agent-Browser: daily prices, AucJ, CLV and dayret",
      msField: "Field", msExact: "Exact match %", msWithin01: "Within 0.1%", msMedAbs: "Median abs dev %", msTf2: "Timeframe", msCorr: "Correlation", msWithinPP: "Within 0.1pp %", msSign: "Sign agreement %",
      msStudiesTitle: "Indicative historical lab (NOT for execution): auction-drop family & V3 Arm-2", msStudiesSub: "501 sessions (15-min, 2y) + 68 sessions (1-min) — virtual paper numbers using V3 exit rules and 0.31% cost (top-4 daily); never use for execution or production tuning",
      msMatrixTitle: "Liquidity × AucJ matrix — 15-min (avg net % / trades)", msRegimeTitle: "TASI regime filter (above/below 200DMA) — 15-min",
      msRobTitle: "Robustness: conservative (low_first) vs optimistic (high_first)", msRule: "Rule", msDays: "Days", msAvgNet: "Avg net %", msRet: "Return %", msPort: "Net SAR",
      msHazimTitle: "Hazim Al-Sane — historical test (price branch only)", msHazimSub: "Auction drop ≤ -0.35% traps, Limit-On-Open fill, stop -1.60%, trail +0.75%/-0.35%, time exit 10:55",
      msFill: "Fill rate %", msHazimTrap: "Trap discount sensitivity %", msHazimAucj: "Auction-drop threshold sensitivity %", msHazimStop: "Stop-loss sensitivity %",
      msExitTitle: "Exit engine robustness — 1-min (346 signals)", msExitSub: "Baseline: stop -1.80%, trigger +0.75%, trail -0.35%, time exit 14:30 — stable plateau",
      msDailyTitle: "Long daily history (1993–2026)", msDailySub: "Next-day behaviour by prior day return/CLV and TASI regime (liquidity ≥ 5M)",
      msNotes: "Data notes", msDocs: "MetaStock reports", msNoData: "MetaStock data not audited yet — run the scripts in metastock/.",
      msSignals: "Signals", msSensitivity: "Sensitivity", msBucket: "Bucket", msNextOC: "Next open→close %", msNextGap: "Next gap %",
      msIndicative: "Indicative only — not approved for execution",
      msWarnTitle: "Engineering warning: this tab is an INDICATIVE HISTORICAL LAB ONLY — NOT approved for execution",
      msWarnProduction: "Production V3 Operations Room and Hazim Al-Sane run exclusively on live TickerChart Net data (quotes + book_flow + liquidity; exits on last + bid only). Never modify their equations or thresholds from MetaStock numbers.",
      msWarnB1: "15-min High/Low ordering trap: a 15-min bar has no intrabar sequence (was the -1.80% stop hit before or after the +0.75% peak?) and there is no real bid; the displayed portfolio numbers use the conservative low_first path (not the optimistic one) but remain approximations, not executable.",
      msWarnB2: "1-min proxy trap: only 68 sessions, still OHLC bars with no order book and no real bid/ask; entries and exits are estimates, not executable fills.",
      msWarnB3: "Open/close match trap: exact daily close match with the live recorder is only 82.94% (within 0.1%: 99.6%, median deviation ~0.0%); prices and turnover are approximations.",
      msWarnB4: "Allowed use: hypothesis generation and market-regime studies only. Any idea must go through the lab, then forward paper validation, then Abu Omar's explicit approval before touching production.",
      msResearchBadge: "RESEARCH ONLY · NOT FOR EXECUTION",
      msStrictTitle: "Strict research (zero look-ahead): Train 250 vs OOS 251 — close-only exits",
      msStrictSub: "Models frozen from the train half only · no high/low used for exits · entries/exits on bar closes only · 0.310% cost · OOS evaluated once",
      msStrictGate: "OOS gate: Win rate ≥ 65% · PF ≥ 1.80 · Max drawdown ≤ 8% · Closed trades ≥ 40",
      msStrictNote: "Only M1 passed the OOS gate (WR 80.06% · PF 2.448 · DD 7.082% · 351 trades). M2 and M3 missed only the max-drawdown criterion (>8%). Paths 2 (NR7) and 3 (RS pullback) found no train edge and were discarded before OOS. These are research candidates; no production change without lab → forward paper → Abu Omar's approval.",
      msModel: "Model", msPeriod: "Period", msTrain250: "Train 250", msOos251: "OOS 251", msGate: "Gate", msPass: "PASS", msFail: "FAIL", msRuleShort: "Rule",
      m1Title: "M1 — live paper forward test (ledger separate from V3)", m1Sub: "OOS-passing model: AucJ ≤ -1.2% at 15:11:30 · entry at live last (auction) · target +0.5% / stop −4.0% / time exit 15:00 · fill at real bid · cost 0.31%",
      m1PaperOnly: "Paper only — no orders, no Telegram", m1Sessions: "Evaluated sessions", m1Waiting: "Not started yet — first live evaluation at 15:11:30 on the first live session (2026-12-30).",
      m1Open: "Open paper positions", m1Closed: "Closed paper trades", m1NoClosed: "No closed trades yet", m1Note: "Ledger: ~/quant/v2/run/m1_paper.json — completely separate from v3_positions.json; V3 and Hazim are locked and untouched.",
      m1Start: "Tracking since", m1Target10: "Goal: realistic evaluation after 10 live sessions", m1OpenNone: "No open positions right now", m1LastEval: "Last evaluation", target: "Target",
      m1AltTitle: "Alternative +1.50% target monitor (Round 31 — silent comparison)", m1AltSub: "Original +0.50% vs alternative +1.50% with same −4% stop and 15:00 time exit — does not change live M1 rules", m1AltOriginal: "Original +0.50%", m1AltCandidate: "Alternative +1.50%", m1AltNet: "Closed net P&L", m1AltWr: "Win rate", m1AltPf: "Profit factor (PF)", m1AltTrades: "Trades",
      nav_paper: "Paper Room", paperTitle: "Live Paper Trading Room", paperSub: "Two independent paper wallets: V3 (10,000 SAR) + Hazim Al-Sane (10,000 SAR) = 20,000 SAR · production engines untouched",
      paperPaperOnly: "Paper only — no real orders", paperUpdated: "Ledger updated", paperEquity: "Current equity", paperCash: "Free cash", paperInvested: "Invested",
      paperUnrealized: "Unrealized P&L", paperRealized: "Realized net P&L", paperTotalPnl: "Total net P&L", paperReturn: "Return on 20k",
      paperBooks: "Paper wallet breakdown", paperBookV3: "V3 Operations Room — paper", paperBookHazim: "Hazim Al-Sane — paper", paperCapital: "Capital", paperOpenCount: "Open positions", paperClosedCount: "Closed trades",
      v3SSBoxTitle: "Book Shooting Star shield monitor (Round 43 — silent comparison)", v3SSBoxSub: "Book Shooting Star 30m (13:30–15:00) — observation only · paper V3 entry/exit rules unchanged", v3SSFull: "Full V3 (original)", v3SSClean: "Clean V3 (no Book Shooting Star — Round 43)", v3SSTrades: "Trades", v3SSWr: "Win rate", v3SSPf: "Profit factor PF", v3SSNet: "Net profit", v3SSDd: "Max drawdown", v3SSExcluded: "Excluded (shooting star)", v3SSUnknown: "Unclassified",
      paperOpenTitle: "Open paper positions (live)", paperOpenSub: "Marked at latest last · exits execute at real bid", paperNoOpen: "No open positions right now",
      paperClosedTodayTitle: "Closed today", paperNoClosedToday: "No closed trades today yet", paperClosedRecentTitle: "Recent closed trades",
      paperCurveTitle: "Cumulative portfolio growth (Cumulative Net P&L)", paperCurveSub: "Daily, in SAR — realized + unrealized", paperDailyTitle: "Daily portfolio history",
      paperMark: "Last mark", paperMarketValue: "Market value", paperUnrCol: "Unrealized", paperBook: "Book", paperRulesTitle: "Paper execution rules (realistic)",
      paperRulesText: "• Hazim Al-Sane: paper buy ONLY if open ≤ limit_px, filled at actual open (fixed 1,000 SAR per trap candidate = 10,000 ÷ 10, so all ten traps can fill). • V3: paper buy at 15:11:30 at actual last with the production V3 picks (seeded with the 3 open 2026-12-29 positions 2084, 4040, 1301). • Exits: in paper V3 the protective stop −1.80% starts at 10:02 (2-minute opening-shakeout grace) while trailing activation +0.75% and trailing run from 10:00 · trigger on live last, fill at the real bid at the trigger moment (fallback last) · full 0.310% cost per trade. • Ledger: run\\paper_portfolio.json — completely separate from v3_positions.json and m1_paper.json.",
      paperNoData: "Paper room ledger not created yet.", paperNoClosed: "No closed trades yet", paperDailyOpen: "open",
      r4Title: "R4_Axis4 — Unified Dual Engine (Live Paper Test)", r4Sub: "Independent 10,000 SAR paper sleeve: M1 conviction top 3 at 15:11:30 + opening gap-down fade on idle cash only at 10:00 · no leverage · target +0.5% / stop −4% / 15:00 · fill at bid · 0.31% cost",
      r4PaperOnly: "Paper only — no orders, no Telegram", r4Capital: "Capital", r4IdleCash: "Idle cash", r4Open: "Open positions", r4Closed: "Closed trades", r4TotalPnl: "Cumulative net P&L",
      r4Equity: "Sleeve equity", r4Return: "Return on 10k", r4OpenTitle: "Open positions — R4_Axis4", r4ClosedTitle: "Recent closed trades — R4_Axis4",
      r4NoOpen: "No open positions right now", r4NoClosed: "No closed trades yet", r4BookM1: "M1_TOP3 (evening)", r4BookGap: "GAP_IDLE (morning)",
      r4Waiting: "Sleeve ready — starts 2026-12-31 morning: gap arm at 10:00 on idle cash, then M1 arm at 15:11:30.", r4LastSession: "Last session", r4Ledger: "Ledger: ~/quant/v2/run/r4_axis4_paper.json — fully independent",
      r5Title: "R5 — High-Liquidity Gap Fade (Liq ≥ 45k)", r5Sub: "Independent 10,000 SAR paper sleeve: 5 × 2,000 slots · entry 10:00–10:05 when open ≥ 8 after prev_aucj ≤ 0, gap ≤ −1% and prev_askwall ≥ 45,000 SAR (order-book liquidity shield, from 2027-01-03) · exits on last/bid from 10:15 to 15:00: target +1.50% / stop −3% / time exit 15:00 of next session · 0.31% cost",
      r5PaperOnly: "Paper only — no orders, no Telegram", r5Capital: "Capital", r5Slots: "Slots (used / free)", r5SlotSize: "Slot size", r5Open: "Open positions", r5Closed: "Closed trades", r5TotalPnl: "Cumulative net P&L",
      r5Equity: "Sleeve equity", r5Return: "Return on 10k", r5OpenTitle: "Open positions — R5", r5ClosedTitle: "Recent closed trades — R5",
      r5NoOpen: "No open positions right now", r5NoClosed: "No closed trades yet", r5Waiting: "Sleeve ready — R5_Liq45k forward test starts Sunday 2027-01-03 morning with prev_askwall ≥ 45,000 SAR.",
      r5LastSession: "Last session", r5Ledger: "Ledger: ~/quant/v2/run/r5_gap_paper.json — fully independent",
      r5Askwall: "Yesterday's order-book liquidity",
      r5FwdTitle: "Production-promotion readiness counter", r5FwdSessions: "Live sessions elapsed", r5FwdOf: "of 10 forward-test sessions",
      r5FwdWr: "Cumulative win rate", r5FwdPf: "Cumulative profit factor", r5FwdNet: "Closed net P&L",
      r5FwdGate: "Safety gate: WR ≥ 75% · PF ≥ 1.80 · positive net P&L", r5FwdStart: "Test start: 2027-01-03",
      r5FwdCollecting: "Forward testing — gate not yet met", r5FwdReady: "✅ Ready to promote to live production (enable Telegram)",
      r5ObsTitle: "Live observation branches (Round 22 — silent monitor, no entry change)", r5ObsElite: "Overnight elite (vol_ratio ≥ 0.673)", r5ObsBalanced: "Balanced (vol_asym ≤ 0)", r5ObsGolden: "Golden combo (both)", r5ObsTal: "Yesterday TAL paradox (ExecBuy ≥ 60%)", r5ObsSignals: "Signals", r5ObsClosed: "Closed",
      depthRadarTitle: "20-order depth radar (L6..L20)", depthRadarSub: "Auto-counter for completed MBP10 + QO sessions — after 15 sessions the L6..L20 strategy is tested automatically", depthRadarSessions: "sessions completed", depthRadarReady: "✅ 15 depth sessions completed — ready to test the L6..L20 strategy", depthRadarCollecting: "Collecting — waiting for 15 depth sessions",
      filterATitle: "Hot Short-Range (Filter A — Round 45)", filterASub: "Silent observation branch with no entry/exit rule change: symbol reached +1.50% intraday (high/open) on >=2 of last 3 sessions OR >=3 of last 5 sessions (completed archive strictly before entry date only)", filterASignals: "Signals", filterAClosed: "Closed", filterAOpen: "Open", filterAWr: "Win rate", filterAPf: "Profit factor (PF)", filterANet: "Net P&L", filterATarget: "Filter target",
      askSpoofTitle: "Ask Spoof Relief (Round 46)", askSpoofSub: "Silent observation branch with no entry/exit rule change: totaskvol decreases with Δinvol == 0 in the pre-entry 14:30–15:10 window (Round 46)", askSpoofFull: "All trades", askSpoofWith: "With Ask Spoof Relief", askSpoofWithout: "Without Ask Spoof Relief", askSpoofTrades: "Trades", askSpoofWr: "Win rate", askSpoofPf: "Profit factor (PF)", askSpoofNet: "Net P&L", askSpoofUnknown: "Unknown",
      execMonWisdom: "Market Wisdom", execMonWisdomShort: "Wisdom score", execMonWisdomNone: "No orders yet to show the Market Wisdom Context", execMonWisdomBreak: "Wisdom breakdown",
      nav_trades: "Trades Log", tlogTitle: "Comprehensive Trades Log (#trades)", tlogSub: "All trades from production and live lab paper sleeves — newest to oldest · statistics after commissions",
      tlogProd: "Production (V3 + Hazim Al-Sane)", tlogLab: "Live Lab Paper (R5 + R4_Axis4 + M1)", tlogGrand: "Grand Total",
      tlogOpen: "Open", tlogClosed: "Closed", tlogWr: "Winning trades %", tlogPf: "Profit factor", tlogNet: "Net P&L (SAR)",
      tlogAll: "All", tlogStatusAll: "All statuses", tlogOpenStatus: "Open", tlogClosedStatus: "Closed", tlogSearch: "Search symbol or name...",
      tlogStrategy: "Strategy", tlogEntryDate: "Entry date", tlogExitDate: "Exit date & time", tlogSymbol: "Symbol & name",
      tlogAlloc: "Allocation (SAR)", tlogBuy: "Entry price", tlogStop: "Stop", tlogTarget: "Target / Trigger", tlogExitPx: "Actual exit price",
      tlogReason: "Exit reason", tlogNetPct: "Net return %", tlogPnl: "P&L (SAR)", tlogNoRows: "No trades match the filter",
      tlogNote: "Note: production Hazim trades are reconstructed from collector logs with a fixed 1,000 SAR notional per trap and 0.310% cost (no separate broker ledger) · V3 trades from v3_positions.json · lab paper from the independent R5, R4 and M1 ledgers.",
      tlogHist: "V3 Historical — Backtest (excluded from live Grand Total)", tlogBacktest: "Historical · Backtest", tlogHistNote: "V3 historical trades from the archive replay (production.v3.backtest.trades) are shown for review only; they are NOT included in production, live lab or Grand Total statistics.",
      radarTitle: "Event & Corporate Actions Radar", radarSub: "Recent material announcements (last 48h) and upcoming ex-dates / dividends / rights (next 48h) for symbols open in any portfolio or planned for tomorrow's entries",
      radarClear: "No alerts right now for open positions or planned tomorrow traps", radarAlerts: "alert", radarAnnouncement: "Recent material announcement", radarCorporateAction: "Upcoming corporate action",
      radarForOpen: "Open in", radarForPlanned: "Planned tomorrow", radarTracked: "Tracked symbols", radarOpen: "open", radarPlanned: "planned", radarWindow: "48h window", radarNoData: "News & corporate-actions probe file is not available", radarSource: "Source: lab/ws_unified/news_probe.json",
      nav_command: "Command Room (Today)", nav_research: "Research & System",
      execProd: "Live Production", execProdSub: "V3 + Hazim Al-Sane · real portfolios", execBalance: "Estimated balance", execOpen: "Open positions", execNetClosed: "Closed net P&L",
      execPaper: "Live Paper Lab", execPaperSub: "R5_Liq45k + R4 + M1 · paper only", execR5Fwd: "R5_Liq45k — forward test", execR4: "R4_Axis4", execM1: "M1 Paper",
      execRadar: "News & Corporate Actions Radar", execRadarSub: "Material announcements or upcoming ex-dates for our symbols within 48h", execRadarAlert: "active alert", execRadarClear: "No alerts", execRadarTracked: "tracked symbols",
      execPulse: "Server Pulse", execPulseSub: "Collector, archive and live refresh", execPulseNext: "Next open", execPulseLast: "Last data refresh",
      execMonTitle: "Derayah Execution Monitor — Derayah Online Agent Monitor", execMonSub: "Independent read-only monitor for Derayah session heartbeat, real buying power, safety mode, 220 SAR slots, FIFO queue log and automatic News Radar blocks",
      execMonSession: "Session & Heartbeat", execMonSessionStatus: "Session status", execMonAlive: "CONNECTED", execMonLoginReq: "LOGIN_REQUIRED", execMonUnknown: "UNKNOWN",
      execMonLastBeat: "Last heartbeat", execMonBuyingPower: "Real buying power", execMonNoBeat: "No heartbeats recorded yet", execMonAlert: "Active session alert",
      execMonSafety: "Safety Mode & Slots", execMonMode: "Mode", execMonDryRun: "DRY_RUN", execMonLive700: "LIVE 700", execMonSlots: "Occupied slots", execMonSlotsUnit: "slots × 220 SAR",
      execMonReserved: "Reserved amount", execMonRemaining: "Remaining of 700", execMonAutoConfirm: "Auto-confirm", execMonOff: "OFF (False)", execMonOn: "ON (True)",
      execMonFifo: "FIFO Queue & Automatic Blocks Log", execMonQueueTitle: "Latest queue orders", execMonBlocksTitle: "Automatic News Radar blocks", execMonWarningsTitle: "Routine radar warnings (SOFT_WARNING)",
      execMonQueueEmpty: "No queue orders recorded yet", execMonBlocksEmpty: "No News Radar blocked orders yet", execMonWarningsEmpty: "No routine warnings recorded",
      execMonTime: "Time", execMonStrategy: "Strategy", execMonSymbol: "Symbol", execMonDecision: "Decision / Status", execMonReason: "Reason", execMonDetail: "Detail", execMonTitleNews: "Announcement title",
      execMonCount: "Orders count", execMonSoft: "SOFT_WARNING", execMonNoData: "Execution monitor data is not available yet", execMonFilesNote: "Source: C:\\QUANT-CLAUDE\\execution\\queue_runtime.json · execution_state_700.json · heartbeat_log.jsonl · execution_news_radar_blocks.jsonl",
      todayPlanTitle: "Next Session Plan", todayPlanSub: "V3 picks and Hazim traps — large, easy-to-scan cards", todayV3Title: "V3 picks for next auction", todayV3Sub: "Updated after 15:11:30 · Thursday = no entries", todayHazimTitle: "Hazim morning traps", todayHazimSub: "Limit-On-Open at trap price · 10:00–10:55", todayOpenTitle: "Open positions right now across all portfolios", todayOpenSub: "Live production + live paper lab", todayNoPicks: "No new picks for this session", todayNoOpen: "No open positions right now", todayEntry: "Entry", todayStop: "Stop", todayTargetPx: "Target / trigger", todayUnrealized: "Current return", todayStrategy: "Portfolio",
      resTitle: "Research & System", resSub: "Every section is preserved in one-click collapsible cards — click any section to open it", resProd: "Production & V3 Backtest", resProdSub: "V3 plan, Hazim, historical V3 backtest, Telegram log", resMarket: "Market Lens & Eligible Universe", resMarketSub: "Latest session data, filters and top opportunities", resMeta: "MetaStock Historical Studies", resMetaSub: "501 sessions · strict models · Hazim 15min/1min", resLab: "Research Lab (OOS)", resLabSub: "Results, hypotheses and frozen files", resForward: "Forward Validation", resForwardSub: "Forward ledger and candidates", resData: "Data, Collector & Archive", resDataSub: "Session files, scheduled tasks, machine status", resSystem: "System Health & Tests", resSystemSub: "Snapshot checks, unit tests and logs", accExpand: "Open section", accCollapse: "Collapse section",
      paperSummaryTitle: "Live Paper Portfolios", paperSummarySub: "Unified cards for the three paper sleeves with clear progress bars", paperR5Title: "R5_Liq45k — High-Liquidity Gap Fade", paperR4Title: "R4_Axis4 — Unified Dual Engine", paperM1Title: "M1 Paper — Closing-Auction Reversion", paperProgress: "Progress", paperSessions: "Sessions", paperOpenPositions: "Open positions", paperClosedTrades: "Closed trades", paperTotalPnlShort: "Net P&L",
      refresh: "Refresh", signout: "Sign out", langBtn: "ع", autoRefresh: "Auto-refresh", lastSync: "Last sync", sync: "Sync",
      liveBadge: "Live", liveUpdated: "Updated", liveError: "Update failed",
      localMode: "Local mode — GitHub private data repo is not configured yet; showing the local snapshot file.",
      localModeShort: "Local data", privateData: "Private data", refreshed: "Refreshed", refreshFail: "Refresh failed",
      footerNote: "Read-only dashboard · never executes orders or modifies production · adoption requires Abu Omar's explicit approval",
      footerAuto: "Auto-refresh in", sec: "s",
      loading: "Loading…", noData: "No data", close: "Close", viewAll: "View all", open: "Open", copy: "Copy",
      markSeen: "Mark all read", newItems: "new",
      loginTitle: "Everything the system does…", loginTitle2: "from browser to signal.",
      loginLead: "A single tracker for the whole quant stack: agent-browser, collector, signals, research lab and forward validation — with private data hosted on GitHub.",
      f1t: "The entire pipeline", f1s: "Agent-Browser → page read → Parquet → V3 → Telegram → exits → lab → forward",
      f2t: "What the system sees now", f2s: "Eligible universe, auction drop AucJ, ask-wall ratio, OBI and V3 arm filters at 15:11:30",
      f3t: "Research lab & OOS tests", f3s: "50/50 train/test results, leaderboard, edge validation and research library",
      f4t: "Protected by GitHub auth", f4s: "Fine-grained read-only token for the private data repo; the public repo contains zero data",
      loginCardTitle: "Sign in with GitHub", loginCardSub: "Use a fine-grained read-only token for the private data repo. The token stays in your browser and is only ever sent to api.github.com.",
      step1: "Open the GitHub token link and sign in.",
      step2: "Name: <code>quant-tracker-dashboard</code> · expiration: 30–90 days.",
      step3: "Repository access: Only select repositories → <code>{repo}</code> · Permissions: <code>Contents: Read-only</code> (Metadata is added automatically).",
      step4: "Generate the token, copy it and paste it here.",
      openTokenLink: "Open GitHub to create the token", tokenPlaceholder: "github_pat_… or ghp_… paste token here",
      signInBtn: "Sign in and open the dashboard", signingIn: "Verifying with GitHub…", remember: "Remember me on this device (localStorage)",
      loginFoot: "Nothing is stored on any server · revoke the token anytime in GitHub settings",
      errNoToken: "Paste a GitHub token first.", errBadToken: "Invalid or expired token (401). Create a new one.", errForbidden: "This GitHub account is not allowed to view the dashboard.", errNoRepo: "Token cannot read the data repo (404). Check repo name and Contents: Read-only.", errNoData: "snapshot.json does not exist in the data repo yet.", errGeneric: "Could not reach GitHub. Check your connection and try again.",
      demoLink: "View local data (demo mode)", localNoteTitle: "Local / demo mode", localNoteBody: "dataRepo is not set in config.js. Showing the local snapshot file without calling GitHub.",
      system: "System", collector: "Collector", browser: "Agent-browser", production: "Production", lab: "Lab", forward: "Forward",
      status: "Status", nextOpen: "Next open", inLabel: "in", scheduled: "Scheduled", ready: "Ready", running: "Running", idle: "Idle",
      recording: "Recording", stale: "Log stale", notStarted: "Not started", unknown: "Unknown", session: "Session", latest: "Latest",
      archive: "Archive", sessions: "sessions", complete: "complete", incomplete: "incomplete", legacyExcluded: "excluded (no book_flow)",
      trades: "Trades", winRate: "Winning trades %", profitFactor: "Profit factor", maxDD: "Max drawdown", netSAR: "Net SAR", grossSAR: "Gross SAR",
      costs: "Costs", backtest: "Backtest", baseline: "V3 baseline", train: "Train", test: "OOS test", purge: "Purge",
      oosTest: "Out-of-sample test", shadow: "Shadow — not approved", notApproved: "NOT APPROVED", eligible: "Eligible", notEligible: "Ineligible",
      source: "Source", archetype: "Archetype", description: "Description", score: "Score", kept: "Kept", rejected: "Rejected", runs: "Runs",
      llm: "LLM", fallback: "Fallback", manual: "Manual", avgTrade: "Avg trade", exit: "Exit", reason: "Reason", entry: "Entry", qty: "Qty",
      alloc: "Alloc", invested: "Invested", stop: "Stop", trigger: "Trail trigger", arms: "Arms", value: "Value", close: "Close",
      dayret: "Day ret", aucj: "AucJ", obi: "OBI", execbuy: "Exec buy", sizeratio: "Size ratio", askwall: "Ask wall", clv: "CLV",
      nif: "NIF", name: "Name", symbol: "Symbol", date: "Date", time: "Time", type: "Type", details: "Details",
      kpiSystem: "System status", kpiArchive: "Archive", kpiV3: "V3 backtest", kpiChampion: "Lab champion (shadow)", kpiPlan: "Next-session plan", kpiHealth: "Health & tests",
      kpiSystemSubIdle: "Collector ready for next session", kpiSystemSubRec: "Collector is recording now", kpiArchiveSub: "Latest {d} · {c}/{t} complete",
      kpiV3Sub: "{wr}% WR · PF {pf} · {n} trades", kpiChampionSub: "OOS {test} · train {train}", kpiPlanSubV3: "{n} V3 picks · {h} Hazim traps",
      kpiPlanSubNone: "No picks for this session", kpiHealthSub: "{p}/{t} checks passed", kpiHealthSubGh: "Last GitHub Action: {s}",
      pipelineTitle: "From browser to signal", pipelineSub: "Bird's-eye view of every layer: agent-browser → page read → Parquet store → V3 → Telegram → exits → archive → lab → forward",
      legendOk: "Working", legendIdle: "Idle / waiting", legendWarn: "Warning", liveFlow: "Production flow", clickNode: "Click any node to jump to its section",
      latestLens: "Latest session lens", latestLensSub: "What the system saw at 15:11:30 Riyadh", funnelV3: "Production V3 funnel", funnelShadow: "Shadow candidate funnel (4M wall)",
      funnel_universe: "Eligible universe", funnel_close: "Close ≥ 8", funnel_value: "Value ≥ threshold", funnel_arms: "Arms passed", funnel_aucj: "AucJ ≤ -0.60", funnel_picks: "Picks",
      breadth: "Market breadth", advancers: "Advancers", decliners: "Decliners", totalValue: "Total market value", eligibleUniverse: "Eligible symbols", scoredAt: "Time",
      nextPlan: "Next-session plan", nextPlanSub: "Production V3 + Hazim morning traps (from latest session)", v3Planned: "Planned V3 picks", hazimTraps: "Hazim traps", noPicks: "No picks",
      shadowPicks: "Shadow picks (not executed)", livePositions: "Live positions", replayNote: "Replay of {d} features — matches the official open picks",
      equityTitle: "Equity curve — V3", equitySub: "10,000 SAR capital · net of 0.31% cost · cumulative compounded", dailyTitle: "Daily PnL — V3",
      whatsNew: "What's new", whatsNewSub: "Unified timeline of production, lab, research and forward validation", noNew: "Nothing new since your last visit",
      sessionActivityTitle: "Session activity", sessionActivitySub: "Recorded ticks per session (violet=train, amber=purge, cyan=test, grey=legacy incomplete)",
      edgeTitle: "The edge discovery story", edgeSub: "Round 1: ML collapsed out-of-sample · Round 2: the auction_drop family held",
      edgeR1: "Round 1 — ML Ridge (overfit)", edgeR2: "Round 2 — Auction Drop (held OOS)", edgeBase: "V3 baseline",
      trainShort: "Train", testShort: "Test", openLab: "Open lab", openForward: "Forward validation",
      marketTitle: "Market lens", marketSub: "Everything the system saw in the latest session at 15:11:30 — point-in-time features, arms and filters",
      marketTopValue: "Top value", marketTopDrops: "Deepest auction drops (AucJ)", marketTopPeaks: "Best close location (CLV)",
      universeTitle: "Universe explorer", universeSub: "Search, filter and sort every eligible main-market stock (no REITs/sukuk/Nomu/funds)",
      fAll: "All", fV3: "V3 arms", fChamp: "Shadow candidate", fLiq: "Value ≥ 1.5M", fGain: "Gainers", fLose: "Losers",
      searchPlaceholder: "Search symbol or name…", showMore: "Show more", showAll: "Show all", showing: "Showing {a} of {b}", flagV3: "V3", flagShadow: "Shadow",
      col_askwallpct: "Ask wall %", col_flags: "Flags",
      prodTitle: "Production", prodSub: "Approved live engines only: V3 Operations Room (closing auction) and Hazim Al-Sane breaker (morning)",
      v3Card: "V3 Operations Room", v3Rules: "Rules", v3BacktestTitle: "Official backtest — 18 complete sessions", v3BacktestSub: "2026-12-06 → 2026-12-29 · no Thursdays · 0.310% cost",
      plannedPicksTitle: "V3 picks for the next session", plannedPicksSub: "{d} · max 4 positions · equal weight capped at 4,000 SAR per stock",
      backtestMeta: "{n} trades · {w} wins / {l} losses · {days} signal days ({pos} positive)",
      armsDist: "Arm distribution", exitsDist: "Exit reasons", exit_trailing: "Trailing stop", exit_stop: "Protective stop", exit_time: "Time exit",
      tradesTitle: "Trade ledger", tradesSub: "All 37 historical V3 trades — click to filter", tAll: "All", tWins: "Wins", tLosses: "Losses",
      hazimTitle: "Hazim Al-Sane — morning traps", hazimSub: "Session {d} · Limit-On-Open at trap price · stop -1.60% · trail +0.75% → -0.35% · time exit 10:55",
      hazimType: "Type", hazimCut: "Auction drop", hazimInst: "Institutional close", hazimTrap: "Trap price", hazimYc: "Prev close",
      telegramTitle: "Telegram & run log", telegramSub: "Bot {bot} · chat {chat} · production only (test messages banned)", tgEvents: "Telegram log events", tgNoLogs: "No live logs yet — first live session 2026-12-30 09:25",
      logEmpty: "No logs for today yet", liveLog: "Collector log",
      labTitle: "Quant research lab", labSub: "Train-half-only search · frozen out-of-sample test · nothing adopted without Abu Omar's approval",
      splitTitle: "50/50 split protocol (no look-ahead)", splitSub: "{n} complete sessions · boundary purge {p} · train {tr} sessions · test {te} sessions",
      splitLegacy: "legacy", splitTrain: "train", splitPurge: "purge", splitTest: "test",
      labCounts: "Research counters", labRuns: "Logged runs", labKept: "Kept", labEligible: "Eligible", labLlm: "LLM proposals", labFallback: "Fallback mutations",
      oosTitle: "Out-of-sample — train vs test", oosSub: "Candidates were chosen on train only, frozen, then evaluated once on the test half",
      r1Title: "Round 1 — overfitting failed", r1Sub: "ML Ridge and V3 rule variants beat train then collapsed on test",
      r1Run: "Candidate", r1Note: "Takeaway: ML +316.86 train → +58.71 test only. Rejected.",
      featureTitle: "Train-half feature screen", featureSub: "Cross-sectional rank IC vs next-day net exit return — strongest signal: negative AucJ",
      featureOutcome: "Train-half outcome distribution:",
      leaderboardTitle: "Leaderboard (train half)", leaderboardSub: "Top 20 unique eligible runs — OOS column shows test result when evaluated",
      runsTitle: "Latest runs", runsSub: "Train-half research log (results_split.tsv)",
      libraryTitle: "Research library & reports", librarySub: "Studies and documents from the lab — click to read inside the dashboard",
      col_testNet: "OOS net", col_testWr: "OOS WR", col_testPf: "OOS PF", col_testDd: "OOS DD",
      docOpen: "Read", reportsTitle: "Latest lab reports", reportsSub: "Research output files, newest first",
      fwdTitle: "Forward validation (paper)", fwdSub: "Frozen candidates tracked only on new sessions after 2026-12-29 — no execution, no production changes",
      fwdWaitTitle: "Waiting for new sessions", fwdWaitBody: "No sessions have been recorded after 2026-12-29 yet. The first forward session starts automatically when 2026-12-30 is recorded. Run studies/forward_tracker.py after each session.",
      fwdStatus: "Forward status", fwdSessions: "Forward sessions", fwdCandidates: "Frozen candidates", fwdStartAfter: "Starts after",
      fwdApproval: "Approval status", fwdNotApproved: "No approval on record — production untouched", fwdNotApprovedBody: "Any production adoption requires Abu Omar's explicit approval via lab.py approve followed by manual transfer. Until then these remain paper shadows.",
      fwdRules: "Candidate rules", fwdLedgerTitle: "Tracking ledger", fwdDoc: "Read forward report",
      dataTitle: "Data & collector", dataSub: "From agent-browser to Parquet files — backend health and archive integrity",
      collectorTitle: "Collector — live state", collectorSub: "Collector V2 via agent-browser on TickerChart Net",
      browserTitle: "Agent-browser & profile", browserSub: "vercel-labs/agent-browser — session tcnet",
      logTitle: "Today's log", logSub: "Last 50 lines of the newest log file",
      filesTitle: "Latest session files", filesSub: "Three core tables — atomic writes every 5 seconds",
      sessionsTitle: "Sessions table", sessionsSub: "Every archived session: coverage, sizes, rows and lab split",
      dataRange: "Range", filesCount: "Files", span: "Span", gaps: "Gaps > 90s", rawSymbols: "Raw symbols", fillRate: "Coverage",
      sysTitle: "System & tests", sysSub: "Health checks, GitHub Actions, machine state and security",
      checksTitle: "Health checks (local tests)", checksSub: "Executed on every snapshot export — {p} pass · {w} warn · {f} fail",
      ghTitle: "GitHub Actions & deployment", ghSub: "Public code repo (no data) · private data repo · GitHub Pages",
      ghRun: "Run", ghWorkflow: "Workflow", ghEvent: "Event", ghConclusion: "Result", ghWhen: "When", ghOpen: "Open on GitHub",
      ghNoRuns: "No runs yet", ghNotConfigured: "publicRepo is not configured in config.js", ghRepo: "Repository", ghActions: "Actions", ghPages: "Site",
      ghCommit: "Latest commit", ghEnv: "Deploy environment",
      machineTitle: "Machine & scheduling", machineSub: "Mini-PC · Windows · Asia/Riyadh",
      privacyTitle: "Security & privacy", privacySub: "How data and tokens are protected",
      p1: "The public repo contains HTML/CSS/JS only — no secrets, no signal data, no Telegram token.", p2: "Data (snapshot.json) lives in a separate private GitHub repo and is read with a fine-grained token (Contents: Read-only) that stays in your browser.", p3: "The exporter strips the Telegram token, chat id and Windows username from the snapshot and scans for them before every publish.", p4: "The dashboard never executes trades or edits production files; approval and transfer are manual and explicit.",
      revoke: "Revoke token on GitHub", signoutBtn: "Sign out of dashboard",
      taskMain: "Main task", taskGuard: "Guard task", taskNext: "Next run", taskLast: "Last run", taskState: "State",
      powerSleep: "Sleep (AC / DC)", powerHib: "Hibernate (AC / DC)", disabled: "disabled", minutes: "min",
      tradesWord: "trades", daysWord: "days", fromWord: "from", toWord: "to", atWord: "at",
      "return": "Return on 10k", first_live: "First live session",
    }
  };

  function t(key, vars) {
    let s = (I[state.lang] && I[state.lang][key] != null) ? I[state.lang][key] : (I.en[key] != null ? I.en[key] : key);
    if (vars) for (const k in vars) s = s.replace(new RegExp("\\{" + k + "\\}", "g"), vars[k]);
    return s;
  }
  function L(obj, key) { return state.lang === "ar" ? (obj[key + "_ar"] || obj[key] || "") : (obj[key] || obj[key + "_ar"] || ""); }

  // ------------------------------------------------------------------ state
  // UX redesign: 4 primary tabs; legacy tab ids/hashes are preserved via aliases.
  const TAB_MAP = {
    command: "command", overview: "command", production: "command",
    paper: "paper", trades: "trades", research: "research",
    market: "research", metastock: "research", lab: "research",
    forward: "research", data: "research", system: "research"
  };
  const TAB_ACC = { production: "prod", market: "market", metastock: "meta", lab: "lab", forward: "forward", data: "data", system: "system" };
  const resolveTab = raw => TAB_MAP[String(raw || "").replace(/^#/, "")] || "command";
  const state = {
    lang: localStorage.getItem("qc_lang") || "ar",
    tab: resolveTab((location.hash || "#command").replace("#", "")),
    accordion: {},
    snapshot: null, snapshotAt: 0, token: null, user: null,
    localMode: !CFG.dataRepo, busy: false, authError: null, authBusy: false,
    ghRuns: null, ghCommit: null, ghError: null, ghLoaded: false,
    marketFilter: { q: "", filter: "all", sort: "aucj", dir: "asc", limit: 60 },
    tradesFilter: "all", lbFilter: "all", runsFilter: "all", sessFilter: "all",
    tradeLog: { strategy: "all", status: "all", q: "" },
    nextRefresh: 0, newCount: 0, lastSeen: localStorage.getItem("qc_last_seen") || "",
    lastSync: null, refreshing: false, modalDoc: null, modalTitle: null, modalHtml: null,
    tickTimer: null, refreshingMeta: false,
    lastFetchAt: 0, lastFetchError: null, liveFlashUntil: 0, flashTimer: null
  };

  // ------------------------------------------------------------------ helpers
  const nf = (v, d = 0) => {
    if (v == null || v === "" || !isFinite(v)) return "—";
    return Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  const sgn = (v, d = 2, suffix = "") => {
    if (v == null || !isFinite(v)) return "—";
    const n = Number(v);
    return (n > 0 ? "+" : n < 0 ? "−" : "") + nf(Math.abs(n), d) + suffix;
  };
  const clsOf = (v, inv = false) => v == null ? "muted" : ((v > 0) !== inv ? "pos" : (v < 0 ? "neg" : "muted"));
  const fmtVal = v => {
    if (v == null || !isFinite(v)) return "—";
    v = Number(v);
    if (Math.abs(v) >= 1e9) return (v / 1e9).toFixed(2) + "B";
    if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(2) + "M";
    if (Math.abs(v) >= 1e3) return (v / 1e3).toFixed(1) + "K";
    return nf(v, 0);
  };
  const fmtTimeShort = s => String(s || "").slice(11, 19) || String(s || "").slice(0, 16);
  const fmtDateShort = s => String(s || "").slice(5, 10) || "—";
  const fmtCountdown = sec => {
    sec = Math.max(0, Math.floor(sec));
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (d > 0 ? d + "d " : "") + String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  };
  const riyadhNow = () => {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(new Date());
      const m = {}; parts.forEach(p => m[p.type] = p.value);
      return `${m.year}-${m.month}-${m.day} ${m.hour}:${m.minute}:${m.second}`;
    } catch (e) { return new Date().toISOString().slice(0, 19).replace("T", " "); }
  };
  const snapshotStamp = snap => {
    const m = (snap && snap.meta) || {};
    const stamp = [m.generated_at_utc || "", m.generated_at || ""].join("|");
    if (stamp !== "|") return stamp;
    return snap ? String((snap.timeline && snap.timeline[0] && snap.timeline[0].ts) || "") : "";
  };
  const snapshotTime = snap => {
    const m = (snap && snap.meta) || {};
    const raw = String(m.generated_at || m.generated_at_utc || "").replace("T", " ");
    return raw.slice(11, 19) || "--:--:--";
  };
  const refreshInterval = () => {
    const n = Number(CFG.refreshSeconds);
    return Number.isFinite(n) ? Math.min(60, Math.max(30, n)) : 60;
  };
  function updateLiveBadge() {
    const pill = $("#live-pill"); if (!pill) return;
    const label = state.lastFetchError ? t("liveError") : t("liveBadge");
    const text = `${label} · ${t("liveUpdated")}: ${snapshotTime(state.snapshot)}`;
    const txt = $("#live-pill-text");
    if (txt && txt.textContent !== text) txt.textContent = text;
    pill.title = text;
    const dot = $("#live-pill-dot");
    if (dot) dot.className = "live-dot" + (state.lastFetchError ? " warn" : "");
    if (Date.now() < (state.liveFlashUntil || 0)) {
      if (!pill.classList.contains("flash")) pill.classList.add("flash");
    } else if (pill.classList.contains("flash")) {
      pill.classList.remove("flash");
    }
  }
  function triggerLiveFlash() {
    state.liveFlashUntil = Date.now() + 1000;
    const pill = $("#live-pill");
    if (pill) { pill.classList.remove("flash"); void pill.offsetWidth; pill.classList.add("flash"); }
    if (state.flashTimer) clearTimeout(state.flashTimer);
    state.flashTimer = setTimeout(() => { state.flashTimer = null; updateLiveBadge(); }, 1080);
  }
  const escAttr = s => esc(s).replace(/\n/g, " ");
  const icon = (name, cls = "") => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const badge = (text, cls = "muted", ico = "") => `<span class="badge ${cls}">${ico ? icon(ico) : ""}${esc(text)}</span>`;
  const statusOf = s => ({ ok: "ok", idle: "idle", warn: "warn", error: "bad" }[s] || "idle");
  const dotFor = s => `<span class="live-dot ${statusOf(s)}"></span>`;
  const armBadges = arms => `<span class="arm-badges">${(arms || []).map(a => `<span class="arm-badge a${a}" title="${esc((I.en && ARM_NAME[a]) || "")}">${a}</span>`).join("")}</span>`;
  const ARM_NAME = { 1: "Ask Vacuum", 2: "Auction Peak", 3: "Institutional Flow", 4: "Revived Book" };

  // ------------------------------------------------------------------ GitHub API
  async function ghFetch(path, opts = {}) {
    const headers = Object.assign({ "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, opts.headers || {});
    if (state.token) headers.Authorization = "Bearer " + state.token;
    const res = await fetch("https://api.github.com" + path, { headers, cache: "no-store" });
    if (!res.ok) { const e = new Error("GitHub HTTP " + res.status); e.status = res.status; throw e; }
    return res;
  }
  async function fetchSnapshot() {
    if (state.localMode) {
      const res = await fetch((CFG.localSnapshotUrl || "./data/snapshot.json") + "?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("local snapshot HTTP " + res.status);
      return res.json();
    }
    const branch = CFG.dataBranch || "main";
    const path = CFG.dataPath || "data/snapshot.json";
    const res = await fetch(`https://api.github.com/repos/${CFG.dataRepo}/contents/${path}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`, {
      headers: { "Accept": "application/vnd.github.raw+json", "Authorization": "Bearer " + state.token, "X-GitHub-Api-Version": "2022-11-28" }, cache: "no-store"
    });
    if (res.status === 404) { const e = new Error("not found"); e.code = "NODATA"; throw e; }
    if (res.status === 401) { const e = new Error("unauthorized"); e.code = "BADTOKEN"; throw e; }
    if (!res.ok) throw new Error("snapshot HTTP " + res.status);
    return res.json();
  }
  async function loadGitHubMeta() {
    if (!CFG.publicRepo || state.refreshingMeta) return;
    state.refreshingMeta = true;
    try {
      const [runsRes, commitRes] = await Promise.all([
        fetch(`https://api.github.com/repos/${CFG.publicRepo}/actions/runs?per_page=10`, { headers: Object.assign({ "Accept": "application/vnd.github+json" }, state.token ? { Authorization: "Bearer " + state.token } : {}), cache: "no-store" }).catch(() => null),
        fetch(`https://api.github.com/repos/${CFG.publicRepo}/commits?per_page=1`, { headers: Object.assign({ "Accept": "application/vnd.github+json" }, state.token ? { Authorization: "Bearer " + state.token } : {}), cache: "no-store" }).catch(() => null)
      ]);
      if (runsRes && runsRes.ok) { const j = await runsRes.json(); state.ghRuns = (j.workflow_runs || []).map(r => ({ id: r.id, name: r.name, title: r.display_title, event: r.event, status: r.status, conclusion: r.conclusion, created_at: r.created_at, html_url: r.html_url, run_number: r.run_number, branch: r.head_branch })); state.ghError = null; }
      else if (runsRes) state.ghError = "HTTP " + runsRes.status;
      if (commitRes && commitRes.ok) { const j = await commitRes.json(); if (Array.isArray(j) && j[0]) state.ghCommit = { sha: (j[0].sha || "").slice(0, 7), message: (j[0].commit?.message || "").split("\n")[0], date: j[0].commit?.committer?.date || j[0].commit?.author?.date, url: j[0].html_url }; }
      state.ghLoaded = true;
    } finally { state.refreshingMeta = false; }
  }
  async function applySnapshot(snap, opts = {}) {
    state.snapshot = snap; state.snapshotAt = Date.now(); state.lastRefreshUiAt = Date.now();
    state.lastSync = riyadhNow().slice(11);
    state.lastFetchAt = Date.now(); state.lastFetchError = null;
    state.nextRefresh = refreshInterval();
    const meta = snap.meta || {};
    if (!state.lastSeen) { state.lastSeen = meta.generated_at || riyadhNow(); localStorage.setItem("qc_last_seen", state.lastSeen); }
    const tl = snap.timeline || [];
    state.newCount = tl.filter(x => String(x.ts || "") > state.lastSeen).length;
    if (!opts.silent) { await loadGitHubMeta(); if (state.tab === "overview" || state.tab === "system") { /* re-render once meta arrives */ } }
    render({ inPlace: !!opts.inPlace });
    if (opts.flash) triggerLiveFlash();
  }
  async function refresh(manual = false) {
    if (state.refreshing) return;
    state.refreshing = true;
    const btn = $("#refresh-btn"); if (btn) btn.classList.add("spinning");
    try {
      const hadSnapshot = !!state.snapshot;
      const prevStamp = snapshotStamp(state.snapshot);
      const snap = await fetchSnapshot();
      const nextStamp = snapshotStamp(snap);
      state.lastFetchAt = Date.now();
      state.lastFetchError = null;
      if (hadSnapshot && nextStamp && nextStamp === prevStamp) {
        // Silent no-op: same snapshot timestamp -> zero re-render / zero flash.
        if (manual) toast(t("refreshed"), "good");
        updateLiveBadge();
        return;
      }
      if (manual) toast(t("refreshed"), "good");
      await applySnapshot(snap, { silent: !manual, inPlace: true, flash: hadSnapshot });
    } catch (e) {
      state.lastFetchError = e && (e.message || e.code) ? String(e.message || e.code) : "fetch";
      updateLiveBadge();
      if (e.code === "BADTOKEN") { doLogout(true); if (manual) toast(t("errBadToken"), "bad"); return; }
      if (e.code === "NODATA") { if (manual) toast(t("errNoData"), "bad"); return; }
      if (manual) toast(t("refreshFail") + ": " + (e.message || e), "bad");
    } finally {
      state.refreshing = false; state.lastRefreshUiAt = Date.now(); state.nextRefresh = refreshInterval();
      const b = $("#refresh-btn"); if (b) b.classList.remove("spinning");
      updateLiveBadge();
    }
  }

  // ------------------------------------------------------------------ auth
  function pickToken() { return localStorage.getItem("qc_gh_token") || sessionStorage.getItem("qc_gh_token") || ""; }
  function storeToken(tok, remember) { (remember ? localStorage : sessionStorage).setItem("qc_gh_token", tok); localStorage.removeItem("qc_gh_token_old"); }
  function doLogout(silent = false) {
    state.token = null; state.user = null; state.snapshot = null; state.ghRuns = null; state.ghCommit = null; state.ghLoaded = false;
    localStorage.removeItem("qc_gh_token"); sessionStorage.removeItem("qc_gh_token");
    if (!silent) toast(t("signout"), ""); render();
  }
  async function signInWithToken(rawToken, remember) {
    const tok = (rawToken || "").trim();
    state.authError = null;
    if (!tok) { state.authError = "errNoToken"; render(); return; }
    state.authBusy = true; render();
    try {
      state.token = tok;
      const ures = await ghFetch("/user");
      const user = await ures.json();
      if (Array.isArray(CFG.allowedUsers) && CFG.allowedUsers.length && !CFG.allowedUsers.map(x => x.toLowerCase()).includes((user.login || "").toLowerCase())) {
        state.token = null; state.authError = "errForbidden"; state.authBusy = false; render(); return;
      }
      state.user = { login: user.login, name: user.name, avatar: user.avatar_url };
      let snap;
      try { snap = await fetchSnapshot(); }
      catch (e) {
        state.token = null; state.user = null;
        state.authError = e.code === "BADTOKEN" ? "errBadToken" : e.code === "NODATA" ? "errNoData" : (e.status === 404 ? "errNoRepo" : "errGeneric");
        state.authBusy = false; render(); return;
      }
      storeToken(tok, remember);
      state.authBusy = false; state.authError = null;
      await applySnapshot(snap);
    } catch (e) {
      state.token = null; state.user = null; state.authBusy = false;
      state.authError = e.status === 401 ? "errBadToken" : "errGeneric";
      render();
    }
  }
  async function boot() {
    document.documentElement.lang = state.lang; document.documentElement.dir = I[state.lang].dir;
    if (state.localMode) {
      try { const snap = await fetchSnapshot(); await applySnapshot(snap); }
      catch (e) { console.error(e); renderBoot((state.lang === "ar" ? "تعذّر تحميل اللقطة المحلية — " : "Failed to load local snapshot — ") + (e && e.message ? e.message : "")); }
      return;
    }
    const tok = pickToken();
    if (tok) { state.token = tok; await signInWithToken(tok, !!localStorage.getItem("qc_gh_token")); return; }
    render();
  }
  function renderBoot(msg) {
    $("#app").innerHTML = `<div class="boot"><div class="boot-logo">${icon("bolt")}</div><div class="boot-bar"><span></span></div><div class="boot-text">${esc(msg || t("loading"))}</div></div>`;
  }

  // ------------------------------------------------------------------ toast
  function toast(msg, cls = "") {
    const root = $("#toast-root"); if (!root) return;
    const el = document.createElement("div"); el.className = "toast " + cls; el.textContent = msg; root.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity .3s"; setTimeout(() => el.remove(), 320); }, 2600);
  }

  // ------------------------------------------------------------------ markdown renderer (for docs)
  function mdInline(s) {
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return s;
  }
  function splitMdRow(ln) { return ln.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(x => x.trim()); }
  function mdToHtml(src) {
    const lines = String(src || "").replace(/\r/g, "").split("\n");
    let html = "", i = 0, inCode = false, codeBuf = [];
    while (i < lines.length) {
      const ln = lines[i];
      if (/^\s*```/.test(ln)) { if (!inCode) { inCode = true; codeBuf = []; } else { html += `<pre><code>${esc(codeBuf.join("\n"))}</code></pre>`; inCode = false; } i++; continue; }
      if (inCode) { codeBuf.push(ln); i++; continue; }
      if (/^\s*\|/.test(ln) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        const header = splitMdRow(ln); i += 2; const rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(splitMdRow(lines[i])); i++; }
        html += `<table><thead><tr>${header.map(h => `<th>${mdInline(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${mdInline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
        continue;
      }
      if (/^#{1,4}\s/.test(ln)) { const lvl = Math.min(4, ln.match(/^#+/)[0].length); html += `<h${lvl}>${mdInline(ln.replace(/^#+\s*/, ""))}</h${lvl}>`; i++; continue; }
      if (/^\s*---+\s*$/.test(ln)) { html += "<hr/>"; i++; continue; }
      if (/^>\s?/.test(ln)) { html += `<blockquote>${mdInline(ln.replace(/^>\s?/, ""))}</blockquote>`; i++; continue; }
      if (/^\s*([-*]|\d+\.)\s+/.test(ln)) {
        const ordered = /^\s*\d+\./.test(ln); const items = [];
        while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) { items.push(`<li>${mdInline(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ""))}</li>`); i++; }
        html += ordered ? `<ol>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`; continue;
      }
      if (!ln.trim()) { i++; continue; }
      const para = [ln]; i++;
      while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\||>|---|\s*```|\s*([-*]|\d+\.)\s)/.test(lines[i])) { para.push(lines[i]); i++; }
      html += `<p>${mdInline(para.join(" "))}</p>`;
    }
    if (inCode) html += `<pre><code>${esc(codeBuf.join("\n"))}</code></pre>`;
    return html;
  }

  // ------------------------------------------------------------------ derived data
  function derive() {
    const d = state.snapshot || {};
    const sys = d.system || {}, prod = d.production || {}, lab = d.lab || {}, fwd = d.forward || {}, ls = d.latest_session || {}, tests = d.tests || {};
    const col = sys.collector || {}, br = sys.browser || {}, tg = sys.telegram || {};
    const v3 = prod.v3 || {}, v3b = v3.backtest || {}, haz = prod.hazim || {};
    const oos = lab.oos || [];
    const base = oos.find(e => e.run_id === "baseline") || null;
    const testBest = oos.reduce((a, e) => (!a || (e.test?.net || -1e9) > (a.test?.net || -1e9) ? e : a), null);
    const trainBest = oos.reduce((a, e) => (!a || (e.train?.net || -1e9) > (a.train?.net || -1e9) ? e : a), null);
    const sortedSessions = (d.sessions || []).slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const complete = (d.sessions || []).filter(s => s.core_complete);
    const picks = v3.planned_for_next_session?.picks || [];
    const champPicks = ls.champion_picks || [];
    const ms = d.metastock || {};
    const pr = d.paper_room || {};
    const tr = d.trades_log || {};
    const ex = d.execution || {};
    return { d, sys, prod, lab, fwd, ls, tests, col, br, tg, v3, v3b, haz, oos, base, testBest, trainBest, sortedSessions, complete, picks, champPicks, ms, pr, tr, ex };
  }
  function statusKeyOfCollector(dv) {
    const s = dv.col.collector?.status || dv.col.status;
    return ({ RECORDING: "recording", STALE: "stale", NOT_STARTED: "notStarted", IDLE: "idle" }[s] || "unknown");
  }

  // ------------------------------------------------------------------ topbar / shell
  function tabsHtml(dv) {
    const list = [["command", "activity", "nav_command"], ["paper", "award", "nav_paper"], ["trades", "book", "nav_trades"], ["research", "flask", "nav_research"]];
    const radarAlerts = ((dv.tr || {}).event_radar || {}).alerts || [];
    return list.map(([id, ic, key]) => `<button class="tab ${state.tab === id ? "active" : ""}" data-act="tab" data-tab="${id}" title="${esc(t(key))}">${icon(ic)}<span>${esc(t(key))}</span>${id === "command" && state.newCount > 0 ? `<span class="tab-badge">${state.newCount}</span>` : ""}${id === "trades" && radarAlerts.length ? `<span class="tab-badge alert">${radarAlerts.length}</span>` : ""}</button>`).join("");
  }
  function execStripHtml(dv) {
    const tr = dv.tr || {}, ss = tr.summary || {}, ps = ss.production || {}, pl = ss.lab || {};
    const pr = dv.pr || {}, r5f = (pr.r5_gap || {}).forward_test || {}, r4 = pr.r4_axis4 || {};
    const m1 = ((dv.prod || {}).m1_paper || {}).metrics || {};
    const balance = 10000 + Number(ps.net_sar || 0) + Number(ps.open_unrealized_sar || 0);
    const rf = Number(r5f.live_sessions) || 0, rt = Number(r5f.target_sessions) || 10;
    const rp = Math.max(0, Math.min(100, Number(r5f.progress_pct) || 0));
    const rad = tr.event_radar || {}, alerts = rad.alerts || [], ra = alerts[0];
    const colKey = statusKeyOfCollector(dv);
    const stLbl = t(colKey) !== colKey ? t(colKey) : (dv.col.collector?.status || dv.col.status || "—");
    const pulseCls = colKey === "recording" ? "ok" : (colKey === "stale" || colKey === "notStarted") ? "warn" : "idle";
    const alertTxt = ra ? `${ra.sym} ${ra.name || ""} · ${ra.date || ""}` : t("execRadarClear");
    return `<div class="exec-strip">
      <button class="exec-card exec-prod" data-act="jump" data-target="command">
        <div class="exec-head"><span class="exec-ico">${icon("target")}</span><span class="exec-label">${esc(t("execProd"))}</span>${badge("LIVE", "good")}</div>
        <div class="exec-value">${nf(balance, 2)} <small>SAR</small></div>
        <div class="exec-sub">${esc(t("execBalance"))} · ${esc(t("execProdSub"))}</div>
        <div class="exec-foot"><span>${esc(t("execOpen"))}: <b>${nf(ps.open, 0)}</b></span><span>${esc(t("execNetClosed"))}: <b class="${clsOf(ps.net_sar)}">${sgn(ps.net_sar, 2)}</b></span></div>
      </button>
      <button class="exec-card exec-paper" data-act="jump" data-target="paper">
        <div class="exec-head"><span class="exec-ico">${icon("award")}</span><span class="exec-label">${esc(t("execPaper"))}</span>${badge("PAPER", "violet", "lock")}</div>
        <div class="exec-value">${nf(pl.net_sar, 2)} <small>SAR</small></div>
        <div class="exec-sub">${esc(t("execPaperSub"))} · ${esc(t("execR5Fwd"))}: <b class="ltr mono">${rf}/${rt}</b></div>
        <div class="exec-meter"><span style="width:${rp}%"></span></div>
        <div class="exec-foot"><span>${esc(t("execR4"))}: <b class="${clsOf(r4.total_pnl)}">${sgn(r4.total_pnl, 2)}</b></span><span>${esc(t("execM1"))}: <b class="${clsOf(m1.total_net_sar)}">${sgn(m1.total_net_sar, 2)}</b></span></div>
      </button>
      <button class="exec-card exec-radar ${alerts.length ? "alert" : "clear"}" data-act="jump" data-target="trades">
        <div class="exec-head"><span class="exec-ico">${icon("alert")}</span><span class="exec-label">${esc(t("execRadar"))}</span>${alerts.length ? badge(`${alerts.length} ${t("execRadarAlert")}`, "bad", "alert") : badge(t("execRadarClear"), "good", "check")}</div>
        <div class="exec-value">${alerts.length ? esc(ra.sym || "!") : esc(t("execRadarClear"))}</div>
        <div class="exec-sub">${esc(alertTxt)}</div>
        <div class="exec-foot"><span>${esc(t("execRadarTracked"))}: <b>${nf((rad.counts || {}).tracked_symbols, 0)}</b></span><span>${esc(t("radarWindow"))}</span></div>
      </button>
      <button class="exec-card exec-pulse ${pulseCls}" data-act="jump" data-target="system">
        <div class="exec-head"><span class="exec-ico">${icon("activity")}</span><span class="exec-label">${esc(t("execPulse"))}</span><span class="live-dot ${pulseCls === "ok" ? "" : "idle"}"></span></div>
        <div class="exec-value">${esc(stLbl)}</div>
        <div class="exec-sub">${esc(t("execPulseSub"))}</div>
        <div class="exec-foot"><span>${esc(t("execPulseNext"))}: <b class="ltr mono">${esc(dv.col.next_open || "—")}</b></span><span>${esc(t("execPulseLast"))}: <b class="ltr mono">${esc((dv.d.meta || {}).generated_at || "—")}</b></span></div>
      </button>
    </div>`;
  }
  function topbarHtml(dv) {
    const user = state.user;
    const u = user ? `<span class="user-chip">${user.avatar ? `<img src="${escAttr(user.avatar)}" alt="">` : `<span class="u-avatar">${esc((user.login || "?").slice(0, 1).toUpperCase())}</span>`}<span class="ltr">@${esc(user.login)}</span></span><button class="icon-btn" data-act="logout" title="${esc(t("signout"))}">${icon("logout")}</button>` : "";
    return `<header class="topbar"><div class="topbar-inner">
      <div class="topbar-row">
        <div class="brand"><div class="brand-mark">${icon("bolt")}</div><div class="brand-text"><span class="brand-name">Quant Command Center</span><span class="brand-sub">${esc(t("brandSub"))}</span></div></div>
        <div class="top-actions">
          <span class="clock-pill"><span class="live-dot ${state.localMode ? "idle" : ""}"></span><span id="riyadh-clock">${riyadhNow().slice(11)}</span></span>
          <span class="live-pill${Date.now() < (state.liveFlashUntil || 0) ? " flash" : ""}" id="live-pill" title="${escAttr(t("liveBadge") + " · " + t("liveUpdated") + ": " + snapshotTime(state.snapshot))}"><span class="live-dot${state.lastFetchError ? " warn" : ""}" id="live-pill-dot"></span><span id="live-pill-text">${esc(t("liveBadge"))} · ${esc(t("liveUpdated"))}: ${esc(snapshotTime(state.snapshot))}</span></span>
          <button class="icon-btn" id="refresh-btn" data-act="refresh" title="${esc(t("refresh"))}">${icon("refresh")}</button>
          <button class="icon-btn lang-btn" data-act="lang" title="Language">${state.lang === "ar" ? "EN" : "ع"}</button>
          ${u}
        </div>
      </div>
      ${execStripHtml(dv)}
      <nav class="tabs">${tabsHtml(dv)}</nav>
    </div></header>`;
  }
  function footerHtml(dv) {
    const meta = dv.d.meta || {};
    return `<footer class="footer"><span>${icon("shield")} ${esc(t("footerNote"))}</span><span class="ltr mono">${esc(meta.generated_at || "")} · ${esc(state.localMode ? t("localModeShort") : t("privateData"))} · <span id="auto-refresh-label"></span></span></footer>`;
  }
  function alertsHtml(dv) {
    const list = dv.d.alerts || [];
    if (!list.length) return "";
    return `<div class="alerts">${list.map(a => `<div class="alert ${esc(a.level || "info")}">${icon(a.level === "error" ? "alert" : a.level === "info" ? "info" : "alert")}<div><div class="alert-title">${esc(a.title)}</div><div class="alert-detail">${esc(a.detail || "")}</div></div></div>`).join("")}</div>`;
  }
  function localBannerHtml() {
    if (!state.localMode) return "";
    return `<div class="local-banner"><span>${icon("info")} <b>${esc(t("localNoteTitle"))}</b> — ${esc(t("localNoteBody"))}</span><span class="mono">${esc(CFG.dataRepo || "dataRepo = ''")}</span></div>`;
  }

  // ------------------------------------------------------------------ overview blocks
  function kpiCard({ accent = "cyan", ico, label, value, unit = "", sub = "", foot = "", spark = "", valueCls = "" }) {
    return `<div class="kpi accent-${accent}">
      <div class="kpi-top"><span class="kpi-ico">${icon(ico)}</span><span>${esc(label)}</span></div>
      <div class="kpi-value ${valueCls}">${value}${unit ? `<small>${esc(unit)}</small>` : ""}</div>
      ${sub ? `<div class="kpi-sub">${sub}</div>` : ""}
      ${spark ? `<div class="spark-wrap">${spark}</div>` : ""}
      ${foot ? `<div class="kpi-foot">${foot}</div>` : ""}
    </div>`;
  }
  function heroHtml(dv) {
    const { col, br, v3b, ls, tests, picks, haz, testBest, base, oos } = dv;
    const colKey = dv.col.status || dv.col.collector?.status;
    const stMap = { RECORDING: ["recording", "green", "ok"], IDLE: ["idle", "idle", "muted"], STALE: ["stale", "warn", "amber"], NOT_STARTED: ["notStarted", "warn", "amber"] };
    const [stKey, stAccent] = stMap[colKey] || ["unknown", "idle"];
    const secLeft = Math.max(0, (col.seconds_to_next_open ?? 0) - (Date.now() - state.snapshotAt) / 1000);
    const sysSub = colKey === "RECORDING" ? t("kpiSystemSubRec") : `${t("kpiSystemSubIdle")} · ${esc(col.next_open || "—")}`;
    const sp = (dv.complete || []).slice(-8).map(s => s.quotes_rows || 0);
    const eq = (v3b.equity_curve || []).map(p => p.equity);
    const archiveSpark = CH.sparkline(sp, { color: CH.C.violet, w: 150, h: 30 });
    const eqSpark = CH.sparkline(eq, { color: CH.C.green, w: 150, h: 30 });
    const lastAction = state.ghRuns && state.ghRuns[0] ? `${state.ghRuns[0].name || ""} · ${state.ghRuns[0].conclusion || state.ghRuns[0].status || ""}` : null;
    const healthSub = lastAction ? t("kpiHealthSubGh", { s: lastAction }) : t("kpiHealthSub", { p: tests.passed || 0, t: tests.total || 0 });
    const planFoot = `<span class="chip-row">${picks.slice(0, 4).map(p => `<span class="sym">${esc(p.sym)}</span>`).join("")}${picks.length ? "" : `<span class="muted small">${esc(t("noPicks"))}</span>`}</span>`;
    const championFoot = testBest ? `<span class="badge violet lg">${icon("award")}${esc(t("shadow"))}</span>` : "";
    return `<div class="hero-grid">
      ${kpiCard({ accent: stAccent, ico: "activity", label: t("kpiSystem"), value: esc(t(stKey)), sub: sysSub + ` <span class="muted mono" id="hero-countdown">· ${esc(fmtCountdown(secLeft))}</span>`, foot: `${col.schedule?.state === "Ready" ? badge(t("scheduled") + " " + (col.schedule?.next_run || ""), "good", "clock") : badge(t("scheduled") + " —", "warn")}${br.process_running ? badge("browser · on", "info", "browser") : badge("browser · off", "muted", "browser")}` })}
      ${kpiCard({ accent: "violet", ico: "db", label: t("kpiArchive"), value: `${dv.complete.length}<small> / ${(dv.d.sessions || []).length}</small>`, sub: esc(t("kpiArchiveSub", { d: ls.date || "—", c: dv.complete.length, t: (dv.d.sessions || []).length })), spark: archiveSpark, foot: `${badge(ls.weekday || "", "muted")}${badge(esc(ls.segment || ""), ls.segment === "test" ? "info" : ls.segment === "train" ? "violet" : "amber")}` })}
      ${kpiCard({ accent: "green", ico: "target", label: t("kpiV3"), value: `<span class="pos">${sgn(v3b.net_pnl_sar ?? v3b.net, 1)}</span><small>SAR</small>`, sub: esc(t("kpiV3Sub", { wr: v3b.win_rate_pct ?? "—", pf: v3b.profit_factor ?? "—", n: v3b.closed_trades ?? "—" })), spark: eqSpark, foot: `${badge("+" + (v3b.return_on_capital_pct ?? "—") + "%", "good")}${badge("DD " + (v3b.max_drawdown_pct ?? "—") + "%", "muted")}` })}
      ${kpiCard({ accent: "violet", ico: "award", label: t("kpiChampion"), value: testBest ? `<span class="pos">${sgn(testBest.test?.net, 1)}</span><small>SAR</small>` : "—", sub: testBest ? esc(t("kpiChampionSub", { test: sgn(testBest.test?.net, 2), train: sgn(testBest.train?.net, 2) })) + `<br><span class="mono ltr small">${esc(testBest.run_id)}</span>` : "", foot: championFoot })}
      ${kpiCard({ accent: "blue", ico: "flag", label: t("kpiPlan"), value: `${picks.length}<small>V3</small>`, sub: esc(t("kpiPlanSubV3", { n: picks.length, h: (haz.candidates || []).length })) + ` · ${esc(t("session"))} ${esc(dv.v3.planned_for_next_session?.session_date || "—")}`, foot: planFoot })}
      ${kpiCard({ accent: "cyan", ico: "shield", label: t("kpiHealth"), value: `${tests.passed || 0}<small>/ ${tests.total || 0}</small>`, sub: esc(healthSub), foot: `${badge((tests.failed || 0) === 0 ? "all clear" : (tests.failed + " failed"), (tests.failed || 0) === 0 ? "good" : "bad", "check")}${state.localMode ? badge(t("localModeShort"), "violet") : badge(state.user ? "@" + state.user.login : t("privateData"), "info", "github")}` })}
    </div>`;
  }
  function pipelineHtml(dv) {
    const nodes = dv.d.pipeline || [];
    const nodeHtml = (n, idx) => {
      const stateTxt = { ok: "OK", idle: "IDLE", warn: "WARN", error: "ERR" }[n.status] || String(n.status || "").toUpperCase();
      const facts = (n.facts || []).map(([k, v]) => `<div><span>${esc(k)}</span><b title="${escAttr(v)}">${esc(v)}</b></div>`).join("");
      return `<button class="flow-node" data-status="${esc(n.status)}" data-act="jump" data-target="${esc(n.jump || (n.id === "browser" || n.id === "read" || n.id === "store" ? "data" : n.id === "lab" ? "lab" : n.id === "forward" ? "forward" : "production"))}" title="${escAttr(n.detail || "")}">
        <div class="node-top"><span class="node-ico">${icon(n.icon === "read" ? "eye" : n.icon === "database" ? "db" : n.icon === "target" ? "target" : n.icon === "send" ? "send" : n.icon === "shield" ? "shield" : n.icon === "chart" ? "chart" : n.icon === "flask" ? "flask" : n.icon === "rocket" ? "rocket" : "browser")}</span>
          <span class="node-state"><span class="node-step">${String(idx + 1).padStart(2, "0")}</span><span class="live-dot ${statusOf(n.status)}"></span>${esc(stateTxt)}</span></div>
        <div class="node-title">${esc(L(n, "label"))}<small>${esc(state.lang === "ar" ? n.label : (n.label_ar || ""))}</small></div>
        <div class="node-metric">${esc(n.metric || "")}</div>
        <div class="node-facts">${facts}</div>
        <div class="node-detail">${esc(n.detail || "")}</div>
      </button>`;
    };
    let flow = "";
    nodes.forEach((n, i) => { flow += nodeHtml(n, i); });
    return `<div class="card pipeline-card">
      <div class="pipeline-head">
        <div><div class="card-title">${icon("layers")}${esc(t("pipelineTitle"))}<span class="hint">${esc(t("clickNode"))}</span></div><div class="card-sub">${esc(t("pipelineSub"))}</div></div>
        <div class="pipeline-legend"><span><span class="live-dot"></span>${esc(t("legendOk"))}</span><span><span class="live-dot idle"></span>${esc(t("legendIdle"))}</span><span><span class="live-dot warn"></span>${esc(t("legendWarn"))}</span></div>
      </div>
      <div class="flow">${flow}</div>
    </div>`;
  }
  function funnelHtml(stages, total, champ = false) {
    return `<div class="funnel ${champ ? "champ-funnel" : ""}">${(stages || []).map(s => {
      const pct = total ? Math.max(1.5, (s.count / total) * 100) : 0;
      const label = t("funnel_" + s.stage) === "funnel_" + s.stage ? s.stage : t("funnel_" + s.stage);
      return `<div class="funnel-row ${champ ? "champ" : ""}"><span class="funnel-label">${esc(label)}</span><div class="funnel-track"><div class="funnel-fill" style="width:${pct.toFixed(1)}%"></div></div><span class="funnel-count">${nf(s.count, 0)}</span></div>`;
    }).join("")}</div>`;
  }
  function pickRowHtml(p, i, kind = "v3") {
    if (kind === "shadow") {
      return `<div class="pick-row shadow"><span class="pick-rank">${i + 1}</span><div class="pick-main"><div class="pick-name"><b class="ltr">${esc(p.sym)}</b><span class="ar">${esc(p.name || "")}</span>${badge(t("shadow"), "violet")}</div><div class="pick-meta"><span>${esc(t("aucj"))} <b>${sgn(p.aucj, 2)}%</b></span><span>${esc(t("askwall"))} <b>${nf((p.askwall_ratio || 0) * 100, 2)}%</b></span><span>${esc(t("value"))} <b>${fmtVal(p.value)}</b></span></div></div><div class="pick-price"><div class="p">${nf(p.entry, 2)}</div><div class="q">${nf(p.qty, 0)} sh · ${nf(p.alloc, 0)} SAR</div></div></div>`;
    }
    return `<div class="pick-row"><span class="pick-rank">${i + 1}</span><div class="pick-main"><div class="pick-name"><b class="ltr">${esc(p.sym)}</b><span class="ar">${esc(p.name || "")}</span>${armBadges(p.arms)}</div><div class="pick-meta"><span>${esc(t("stop"))} <b>${nf(p.stop_initial, 2)}</b></span><span>${esc(t("trigger"))} <b>${nf(p.trigger, 2)}</b></span><span>${esc(t("aucj"))} <b>${sgn(p.aucj, 2)}%</b></span></div></div><div class="pick-price"><div class="p">${nf(p.entry, 2)}</div><div class="q">${nf(p.qty, 0)} sh · ${nf(p.alloc, 0)} SAR</div></div></div>`;
  }
  function latestLensHtml(dv) {
    const ls = dv.ls, mkt = ls.market || {}, stagesV3 = ls.funnel_v3 || [], stagesCh = ls.funnel_champion || [];
    const total = stagesV3[0]?.count || 0;
    const cov = ls.coverage || {};
    return `<div class="card">
      <div class="card-head bordered"><div><div class="card-title">${icon("eye")}${esc(t("latestLens"))}${badge(ls.date || "—", "info")}</div><div class="card-sub">${esc(t("latestLensSub"))} · ${esc(ls.weekday || "")}</div></div><span class="badge muted">15:11:30</span></div>
      <div class="card-body">
        <div class="stat-strip mb12">
          <div class="stat"><div class="stat-label">${esc(t("eligibleUniverse"))}</div><div class="stat-value">${nf(total, 0)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("totalValue"))}</div><div class="stat-value">${fmtVal(mkt.total_value)} <small>SAR</small></div></div>
          <div class="stat"><div class="stat-label">${esc(t("breadth"))}</div><div class="stat-value"><span class="pos">${nf(mkt.advancers, 0)}</span> <small>/</small> <span class="neg">${nf(mkt.decliners, 0)}</span></div></div>
          <div class="stat"><div class="stat-label">${esc(t("span"))}</div><div class="stat-value">${esc(cov.first_time || "—")} → ${esc(cov.last_time || "—")}</div></div>
        </div>
        <div class="grid2">
          <div><div class="card-title mb8">${icon("target")}${esc(t("funnelV3"))}${badge((ls.v3_picks || []).length + " " + t("funnel_picks"), "good")}</div>${funnelHtml(stagesV3, total, false)}</div>
          <div><div class="card-title mb8">${icon("flask")}${esc(t("funnelShadow"))}${badge(t("shadow"), "violet")}</div>${funnelHtml(stagesCh, total, true)}</div>
        </div>
        <div class="mt12"><div class="small muted bold mb8">${esc(t("marketTopDrops"))}</div><div class="chip-row">${(mkt.top_drops || []).slice(0, 6).map(x => `<span class="sym plain" title="${escAttr(x.name || "")}">${esc(x.sym)} <span class="neg">${sgn(x.aucj, 2)}%</span></span>`).join("")}</div></div>
        <div class="mt12 chip-row"><span class="sym">${esc(ls.date || "")}</span>${badge(`${(ls.core_files?.quotes?.rows || ls.quotes_rows || 0).toLocaleString()} ticks`, "muted")}${badge(`${nf(cov.gaps_over_90s ?? 0)} gaps > 90s`, (cov.gaps_over_90s || 0) ? "warn" : "good")}${badge(`${nf(ls.size_mb, 1)} MB`, "muted")}</div>
      </div>
    </div>`;
  }
  function nextPlanHtml(dv) {
    const picks = dv.picks, ch = dv.champPicks, haz = dv.haz.candidates || [];
    const nextDate = dv.v3.planned_for_next_session?.session_date || dv.haz.next_session || "—";
    return `<div class="card">
      <div class="card-head bordered"><div><div class="card-title">${icon("flag")}${esc(t("nextPlan"))}${badge(nextDate, "info")}</div><div class="card-sub">${esc(t("nextPlanSub"))}</div></div><button class="section-link" data-act="tab" data-tab="production">${esc(t("viewAll"))}${icon("chev")}</button></div>
      <div class="card-body">
        <div class="flex between center mb8"><div class="card-title">${icon("target")}${esc(t("v3Planned"))}</div>${badge(t("livePositions") + ": " + (dv.v3.live?.positions?.length || 0), "muted")}</div>
        ${picks.length ? picks.map((p, i) => pickRowHtml(p, i, "v3")).join("") : `<div class="empty">${esc(t("noPicks"))}</div>`}
        ${dv.v3b.replay_matches_official ? `<div class="note good mt8">${icon("check")}<span>${esc(t("replayNote", { d: dv.ls.date || "—" }))}</span></div>` : ""}
        <hr class="sep">
        <div class="flex between center mb8"><div class="card-title">${icon("shield")}${esc(t("hazimTraps"))}${badge(haz.length + " " + t("session"), "amber")}</div></div>
        ${haz.length ? `<div class="chip-row">${haz.slice(0, 6).map(c => `<span class="sym plain" title="${escAttr((c.name || "") + " · trap " + c.trap + " · drop " + c.auc_drop + "%")}">${esc(c.sym)} <span class="muted">@ ${nf(c.trap, 2)}</span></span>`).join("")}</div>` : `<div class="empty">${esc(t("noPicks"))}</div>`}
        <hr class="sep">
        <div class="flex between center mb8"><div class="card-title">${icon("award")}${esc(t("shadowPicks"))}${badge(t("shadow"), "violet")}</div><button class="section-link" data-act="tab" data-tab="forward">${esc(t("openForward"))}${icon("chev")}</button></div>
        ${ch.length ? ch.map((p, i) => pickRowHtml(p, i, "shadow")).join("") : `<div class="empty">${esc(t("noPicks"))}</div>`}
      </div>
    </div>`;
  }
  function edgeStoryHtml(dv) {
    const base = dv.base, r1 = (dv.lab.oos_round1 || []).filter(e => e.run_id !== "baseline");
    const ml = r1.find(e => e.run_id === "r1229_172200_28_0c2ba2") || r1[0];
    const best = dv.trainBest, oosBest = dv.testBest;
    const bar = (label, train, test, color) => {
      const max = Math.max(1, Math.abs(train || 0), Math.abs(test || 0));
      return `<div style="margin-bottom:9px"><div class="flex between small mb8"><span>${esc(label)}</span><span class="mono ltr">${sgn(train, 1)} → ${sgn(test, 1)}</span></div>
        <div style="display:flex;gap:4px;height:16px;direction:ltr"><div style="width:${(Math.max(0, train || 0) / max * 100).toFixed(1)}%;background:${color};opacity:.55;border-radius:4px" title="train ${sgn(train, 2)}"></div><div style="width:${(Math.max(0, test || 0) / max * 100).toFixed(1)}%;background:${color};border-radius:4px" title="OOS test ${sgn(test, 2)}"></div></div>
        <div class="flex gap6 small muted mt8" style="margin-top:3px"><span>${esc(t("trainShort"))}: ${sgn(train, 2)}</span><span>·</span><span>${esc(t("testShort"))}: ${sgn(test, 2)}</span></div></div>`;
    };
    return `<div class="card">
      <div class="card-head bordered"><div><div class="card-title">${icon("chart")}${esc(t("edgeTitle"))}</div><div class="card-sub">${esc(t("edgeSub"))}</div></div><button class="section-link" data-act="tab" data-tab="lab">${esc(t("openLab"))}${icon("chev")}</button></div>
      <div class="card-body">
        <div class="small muted bold mb8">${esc(t("edgeR1"))}</div>
        ${ml ? bar(ml.run_id, ml.train_net, ml.test_net, "#fb7185") : `<div class="empty">—</div>`}
        ${base ? bar(t("edgeBase"), base.train?.net, base.test?.net, "#22d3ee") : ""}
        <hr class="sep">
        <div class="small muted bold mb8">${esc(t("edgeR2"))}</div>
        ${best ? bar(best.run_id, best.train?.net, best.test?.net, "#a78bfa") : ""}
        ${oosBest ? bar(oosBest.run_id, oosBest.train?.net, oosBest.test?.net, "#34d399") : ""}
        <div class="note violet mt8">${icon("flask")}<span>${esc(t("r1Note"))}</span></div>
      </div>
    </div>`;
  }
  function timelineHtml(dv) {
    const tl = dv.d.timeline || [];
    if (!tl.length) return `<div class="empty">${esc(t("noData"))}</div>`;
    return `<div class="timeline">${tl.slice(0, 26).map(x => {
      const isNew = String(x.ts || "") > state.lastSeen;
      const sev = x.severity === "good" ? "good" : x.severity === "warn" ? "warn" : x.severity === "error" ? "error" : (x.type === "research" || x.type === "oos" || x.type === "lab" ? "research" : "");
      return `<div class="tl-item ${isNew ? "new" : ""}"><span class="tl-dot ${sev}"></span><div class="tl-time">${esc(String(x.ts || "").slice(0, 16))}</div><div class="tl-title">${esc(x.title || "")}</div><div class="tl-detail">${esc(x.detail || "")}</div></div>`;
    }).join("")}</div>`;
  }

  // ------------------------------------------------------------------ overview tab
  function overviewHtml(dv) {
    const eqPts = dv.v3b.equity_curve || [];
    const daily = dv.v3b.daily || [];
    const newPill = state.newCount > 0 ? `<span class="news-pill">${state.newCount} ${esc(t("newItems"))}</span>` : "";
    return `${alertsHtml(dv)}
      ${heroHtml(dv)}
      <div class="section">${pipelineHtml(dv)}</div>
      <div class="section grid-side">
        ${latestLensHtml(dv)}
        ${nextPlanHtml(dv)}
      </div>
      <div class="section grid-side">
        <div class="card">
          <div class="card-head bordered"><div><div class="card-title">${icon("chart")}${esc(t("equityTitle"))}</div><div class="card-sub">${esc(t("equitySub"))}</div></div><span class="chip-row">${badge("+" + (dv.v3b.return_on_capital_pct ?? "—") + "%", "good")}${badge("PF " + (dv.v3b.profit_factor ?? "—"), "info")}${badge("DD " + (dv.v3b.max_drawdown_pct ?? "—") + "%", "muted")}</span></div>
          <div class="card-body"><div class="chart-wrap">${CH.equity(eqPts, { w: 760, h: 270 })}</div>
          <div class="mt12 chart-wrap">${CH.bars(daily, { w: 760, h: 120 })}</div></div>
        </div>
        <div class="card">
          <div class="card-head bordered"><div><div class="card-title">${icon("activity")}${esc(t("whatsNew"))}${newPill}</div><div class="card-sub">${esc(t("whatsNewSub"))}</div></div>${state.newCount > 0 ? `<button class="btn sm" data-act="mark-seen">${esc(t("markSeen"))}</button>` : ""}</div>
          <div class="card-body" style="max-height:470px;overflow:auto">${timelineHtml(dv)}</div>
        </div>
      </div>
      <div class="section grid-side-r">
        ${edgeStoryHtml(dv)}
        <div class="card">
          <div class="card-head bordered"><div><div class="card-title">${icon("layers")}${esc(t("sessionActivityTitle"))}</div><div class="card-sub">${esc(t("sessionActivitySub"))}</div></div><span class="chip-row"><span class="badge violet">${esc(t("splitTrain"))}</span><span class="badge amber">${esc(t("splitPurge"))}</span><span class="badge info">${esc(t("splitTest"))}</span></span></div>
          <div class="card-body"><div class="chart-wrap">${CH.sessionActivity(dv.sortedSessions.slice().reverse(), { w: 900, h: 160 })}</div></div>
        </div>
      </div>`;
  }

  // ------------------------------------------------------------------ market tab
  function marketHtml(dv) {
    const ls = dv.ls, mkt = ls.market || {}, rows = ls.rows || [];
    const total = rows.length;
    const topValue = mkt.top_value || [], topDrops = mkt.top_drops || [], topPeaks = mkt.top_peaks || [];
    const listTable = (items, cols) => `<div class="table-wrap"><table class="data"><thead><tr>${cols.map(c => `<th class="${c.num ? "tnum" : ""}">${esc(c.label)}</th>`).join("")}</tr></thead><tbody>${items.map(it => `<tr>${cols.map(c => `<td class="${c.num ? "tnum" : ""}">${c.render(it)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    const f = state.marketFilter;
    let list = rows.slice();
    if (f.filter === "v3") list = list.filter(r => (r.arms || []).length);
    else if (f.filter === "champ") list = list.filter(r => r.champion_hit);
    else if (f.filter === "liq") list = list.filter(r => (r.value || 0) >= 1.5e6);
    else if (f.filter === "gain") list = list.filter(r => (r.dayret || 0) > 0);
    else if (f.filter === "lose") list = list.filter(r => (r.dayret || 0) < 0);
    if (f.q.trim()) { const q = f.q.trim().toLowerCase(); list = list.filter(r => String(r.sym).toLowerCase().includes(q) || String(r.name || "").toLowerCase().includes(q)); }
    const sortKey = f.sort, dir = f.dir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      const va = a[sortKey], vb = b[sortKey];
      if (sortKey === "sym") return String(va).localeCompare(String(vb)) * dir;
      if (typeof va === "string" || typeof vb === "string") return String(va || "").localeCompare(String(vb || "")) * dir;
      return ((va ?? -Infinity) - (vb ?? -Infinity)) * dir;
    });
    const shown = list.slice(0, f.limit);
    const head = (key, label, cls = "tnum") => `<th class="${cls} sortable" data-act="sort-uni" data-key="${key}">${esc(label)}${f.sort === key ? (f.dir === "asc" ? " ↑" : " ↓") : ""}</th>`;
    const tag = (label, cls, ico) => `<span class="badge ${cls}">${ico ? icon(ico) : ""}${esc(label)}</span>`;
    const filters = [["all", "fAll"], ["v3", "fV3"], ["champ", "fChamp"], ["liq", "fLiq"], ["gain", "fGain"], ["lose", "fLose"]];
    return `${alertsHtml(dv)}
    <div class="section-head"><div><h2 class="section-title">${icon("eye")}${esc(t("marketTitle"))}<span class="en">MARKET LENS</span></h2><div class="section-sub">${esc(t("marketSub"))} — <span class="sym">${esc(ls.date || "")}</span></div></div><span class="chip-row">${tag(t("eligibleUniverse") + " " + total, "info")}${tag(t("advancers") + " " + nf(mkt.advancers, 0), "good")}${tag(t("decliners") + " " + nf(mkt.decliners, 0), "bad")}</span></div>
    <div class="grid2">
      <div class="card"><div class="card-head bordered"><div class="card-title">${icon("target")}${esc(t("funnelV3"))}</div><span class="badge good">${(ls.v3_picks || []).length} picks</span></div><div class="card-body">${funnelHtml(ls.funnel_v3 || [], total)}</div></div>
      <div class="card champ"><div class="card-head bordered"><div class="card-title">${icon("flask")}${esc(t("funnelShadow"))}</div><span class="badge violet">${esc(t("shadow"))}</span></div><div class="card-body">${funnelHtml(ls.funnel_champion || [], total, true)}</div></div>
    </div>
    <div class="section grid3">
      <div class="card"><div class="card-head bordered"><div class="card-title">${icon("chart")}${esc(t("marketTopValue"))}</div></div><div class="card-body tight">${listTable(topValue, [{ label: t("symbol"), render: x => `<span class="sym">${esc(x.sym)}</span>` }, { label: t("name"), render: x => `<span class="small">${esc(x.name || "")}</span>` }, { label: t("value"), num: true, render: x => fmtVal(x.value) }, { label: t("dayret"), num: true, render: x => `<span class="${clsOf(x.dayret)}">${sgn(x.dayret, 2, "%")}</span>` }])}</div></div>
      <div class="card"><div class="card-head bordered"><div class="card-title">${icon("activity")}${esc(t("marketTopDrops"))}</div></div><div class="card-body tight">${listTable(topDrops, [{ label: t("symbol"), render: x => `<span class="sym">${esc(x.sym)}</span>` }, { label: t("name"), render: x => `<span class="small">${esc(x.name || "")}</span>` }, { label: "AucJ", num: true, render: x => `<span class="neg">${sgn(x.aucj, 2)}%</span>` }, { label: t("arms"), render: x => armBadges(x.arms) }])}</div></div>
      <div class="card"><div class="card-head bordered"><div class="card-title">${icon("award")}${esc(t("marketTopPeaks"))}</div></div><div class="card-body tight">${listTable(topPeaks, [{ label: t("symbol"), render: x => `<span class="sym">${esc(x.sym)}</span>` }, { label: t("name"), render: x => `<span class="small">${esc(x.name || "")}</span>` }, { label: "CLV", num: true, render: x => nf(x.clv, 2) }, { label: "AucJ", num: true, render: x => `<span class="${clsOf(x.aucj)}">${sgn(x.aucj, 2)}%</span>` }])}</div></div>
    </div>
    <div class="section card">
      <div class="card-head bordered"><div><div class="card-title">${icon("search")}${esc(t("universeTitle"))}<span class="hint">${esc(t("universeSub"))}</span></div></div><span class="badge muted">${esc(ls.date || "")} · 15:11:30</span></div>
      <div class="card-body">
        <div class="toolbar">
          <div class="search-box">${icon("search")}<input id="uni-q" type="search" placeholder="${esc(t("searchPlaceholder"))}" value="${escAttr(f.q)}" autocomplete="off"></div>
          <div class="seg">${filters.map(([k, key]) => `<button class="seg-btn ${f.filter === k ? "active" : ""}" data-act="uni-filter" data-filter="${k}">${esc(t(key))}</button>`).join("")}</div>
          <span class="count-note">${esc(t("showing", { a: shown.length, b: list.length }))}</span>
        </div>
        <div class="table-wrap tall">
          <table class="data"><thead><tr>
            ${head("sym", t("symbol"))}${head("name", t("name"), "")}${head("cls", t("close"))}${head("dayret", t("dayret") + "%")}${head("aucj", "AucJ%")}${head("value", t("value"))}${head("askwall_ratio", t("col_askwallpct"))}${head("obi", "OBI")}${head("exec_buy", t("execbuy") + "%")}${head("size_ratio", t("sizeratio"))}<th>${esc(t("arms"))}</th><th class="c">${esc(t("col_flags"))}</th>
          </tr></thead><tbody>
          ${shown.map(r => `<tr class="${r.v3_rank ? "hl" : ""}">
            <td><span class="sym ${r.v3_rank ? "" : r.champion_hit ? "shadow" : "plain"}">${esc(r.sym)}</span></td>
            <td><span class="small">${esc(r.name || "")}</span></td>
            <td class="tnum">${nf(r.cls, 2)}</td>
            <td class="tnum"><span class="${clsOf(r.dayret)}">${sgn(r.dayret, 2)}</span></td>
            <td class="tnum"><span class="${(r.aucj || 0) <= -0.27 ? "pos" : "muted"}">${sgn(r.aucj, 2)}</span></td>
            <td class="tnum">${fmtVal(r.value)}</td>
            <td class="tnum">${nf((r.askwall_ratio || 0) * 100, 2)}</td>
            <td class="tnum">${nf(r.obi, 2)}</td>
            <td class="tnum">${nf(r.exec_buy, 1)}</td>
            <td class="tnum">${nf(r.size_ratio, 2)}</td>
            <td>${armBadges(r.arms)}</td>
            <td class="c nowrap">${r.v3_rank ? tag(t("flagV3") + " #" + r.v3_rank, "good") : ""} ${r.champion_rank ? tag(t("flagShadow"), "violet") : ""}${r.champion_hit && !r.champion_rank ? tag(t("flagShadow"), "violet") : ""}</td>
          </tr>`).join("")}
          </tbody></table>
        </div>
        ${shown.length < list.length ? `<div class="flex center gap6 mt12"><button class="btn sm" data-act="uni-more">${esc(t("showMore"))}</button><button class="btn sm" data-act="uni-all">${esc(t("showAll"))}</button></div>` : ""}
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ Depth L6..L20 radar card
  function depthRadarHtml(dv) {
    const dr = (dv.pr || {}).depth_radar || {};
    const cnt = Number(dr.completed) || 0, target = Number(dr.target) || 15;
    const pct = Math.max(0, Math.min(100, Number(dr.progress_pct != null ? dr.progress_pct : (cnt / target * 100))));
    const ready = dr.ready === true || cnt >= target;
    const sessions = Array.isArray(dr.sessions) ? dr.sessions : [];
    return `<div class="section card">
      <div class="card-head bordered"><div><div class="card-title">${icon("layers")}${esc(t("depthRadarTitle"))} — <span class="mono ltr">${cnt} / ${target}</span> ${esc(t("depthRadarSessions"))}</div><div class="card-sub">${esc(t("depthRadarSub"))}</div></div>
        <span class="chip-row">${ready ? badge(t("depthRadarReady"), "good", "check") : badge(t("depthRadarCollecting"), "warn", "clock")}</span></div>
      <div class="card-body">
        <div class="depth-radar ${ready ? "ready" : ""}">
          <div class="depth-radar-head"><b>${icon("layers")}${esc(t("depthRadarTitle"))}: <span class="mono ltr">${cnt} / ${target}</span> ${esc(t("depthRadarSessions"))}</b>
            <span class="${ready ? "pos" : "muted"}">${esc(ready ? t("depthRadarReady") : t("depthRadarCollecting"))}</span></div>
          <div class="depth-radar-meter"><span style="width:${pct.toFixed(1)}%"></span></div>
          <div class="small muted">${sessions.length ? sessions.map(s => `<span class="mono ltr">${esc(s)}</span>`).join(" · ") : "—"}</div>
        </div>
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ M1 paper forward card
  function askSpoofBoxHtml(branch) {
    if (!branch || !branch.exists) return "";
    const f = branch.full || {}, w = branch.ask_spoof || (branch.trades != null ? branch : {}), wo = branch.no_ask_spoof || {};
    const pfTxt = x => x.pf == null ? "—" : (Number(x.pf) >= 999 ? "999*" : nf(x.pf, 2));
    const wrTxt = x => x.win_rate_pct == null ? "—" : nf(x.win_rate_pct, 1) + "%";
    const col = (title, x, cls) => `<div class="ask-spoof-col ${cls}"><div class="ask-spoof-col-title">${esc(title)}</div>
      <div class="ask-spoof-metrics">
        <span>${esc(t("askSpoofTrades"))}: <b>${nf(x.trades, 0)}</b></span>
        <span>${esc(t("askSpoofWr"))}: <b>${wrTxt(x)}</b></span>
        <span>${esc(t("askSpoofPf"))}: <b>${pfTxt(x)}</b></span>
        <span>${esc(t("askSpoofNet"))}: <b class="${clsOf(x.net_pnl != null ? x.net_pnl : x.net_sar)}">${sgn(x.net_pnl != null ? x.net_pnl : x.net_sar, 2)}</b> <small>SAR</small></span>
      </div></div>`;
    return `<div class="ask-spoof-box">
      <div class="ask-spoof-head"><b>${icon("bolt")}${esc(t("askSpoofTitle"))}</b><span class="hint">${esc(t("askSpoofSub"))}</span></div>
      <div class="ask-spoof-grid">${col(t("askSpoofFull"), f, "full")}${col(t("askSpoofWith"), w, "with")}${col(t("askSpoofWithout"), wo, "without")}</div>
      <div class="ask-spoof-foot"><span>${esc(t("askSpoofUnknown"))}: ${nf(branch.unknown_trades != null ? branch.unknown_trades : branch.unknown, 0)}</span><span class="muted">${esc(branch.definition || "")}</span></div>
    </div>`;
  }
  function filterABoxHtml(branch) {
    const b = branch || {};
    const pf = b.profit_factor == null ? "—" : (Number(b.profit_factor) >= 999 ? "999*" : nf(b.profit_factor, 2));
    const wr = b.win_rate_pct == null ? "—" : nf(b.win_rate_pct, 1) + "%";
    return `<div class="filter-a-box">
      <div class="filter-a-title">${icon("bolt")}${esc(t("filterATitle"))}</div>
      <div class="small muted mb8">${esc(t("filterASub"))}</div>
      <div class="filter-a-grid">
        <span>${esc(t("filterASignals"))}: <b class="mono ltr">${nf(b.signals != null ? b.signals : (Number(b.trades || 0) + Number(b.open || 0)), 0)}</b></span>
        <span>${esc(t("filterAOpen"))}: <b class="mono ltr">${nf(b.open, 0)}</b></span>
        <span>${esc(t("filterAClosed"))}: <b class="mono ltr">${nf(b.closed != null ? b.closed : b.trades, 0)}</b></span>
        <span>${esc(t("filterAWr"))}: <b class="mono ltr">${wr}</b></span>
        <span>${esc(t("filterAPf"))}: <b class="mono ltr">${pf}</b></span>
        <span>${esc(t("filterANet"))}: <b class="mono ltr ${clsOf(b.net_pnl != null ? b.net_pnl : b.net_sar)}">${sgn(b.net_pnl != null ? b.net_pnl : b.net_sar, 2)} SAR</b></span>
        <span>${esc(t("filterATarget"))}: <b class="mono ltr">+${nf(b.target_pct != null ? b.target_pct : 1.5, 2)}%</b></span>
      </div>
    </div>`;
  }
  function m1PaperCardHtml(dv) {
    const m = (dv.prod && dv.prod.m1_paper) || {};
    const met = m.metrics || {};
    const open = (m.open_positions || []).slice().sort((a, b) => String(b.entry_date || "").localeCompare(String(a.entry_date || "")) || String(b.entry_time || "").localeCompare(String(a.entry_time || "")));
    const closed = m.closed_positions || [];
    const alt = m.alt_target_150 || {};
    const sessions = m.sessions_evaluated || 0, target = m.target_sessions || 10;
    const pct = Math.min(100, (sessions / target) * 100);
    const openRows = open.length ? open.map(p => `<tr><td><span class="sym shadow">${esc(p.sym)}</span></td><td class="small">${esc(p.name || "")}</td><td class="small mono ltr">${esc(p.entry_date || "")} ${esc(p.entry_time || "")}</td><td class="tnum">${sgn(p.aucj, 3)}%</td><td class="tnum">${nf(p.entry, 2)}</td><td class="tnum">${nf(p.qty, 0)}</td><td class="tnum">${nf(p.alloc, 0)}</td><td class="tnum">${nf(p.target, 2)}</td><td class="tnum">${nf(p.stop_initial, 2)}</td><td>${badge(p.status || "open", "violet")}</td></tr>`).join("") : `<tr><td colspan="10"><div class="small muted" style="padding:6px 2px">${esc(t("m1OpenNone"))}</div></td></tr>`;
    const closedRows = closed.length ? closed.slice().reverse().map(p => `<tr><td><span class="sym shadow">${esc(p.sym)}</span></td><td class="small">${esc(p.name || "")}</td><td class="small mono ltr">${esc(p.entry_date || "")} → ${esc(p.exit_date || "")} ${esc(p.exit_time || "")}</td><td class="tnum">${sgn(p.aucj, 3)}%</td><td class="tnum">${nf(p.entry, 2)} → ${nf(p.exit_price, 2)}</td><td>${badge(p.exit_reason || "", p.exit_reason === "target" ? "good" : p.exit_reason === "stop" ? "bad" : "amber")}</td><td class="tnum ${clsOf(p.net_pct)}">${sgn(p.net_pct, 3)}%</td><td class="tnum ${clsOf(p.pnl_net)}">${sgn(p.pnl_net, 2)}</td></tr>`).join("") : `<tr><td colspan="8"><div class="small muted" style="padding:6px 2px">${esc(t("m1NoClosed"))}</div></td></tr>`;
    return `<div class="card">
      <div class="card-head bordered"><div><div class="card-title">${icon("rocket")}${esc(t("m1Title"))}</div><div class="card-sub">${esc(t("m1Sub"))}</div></div><span class="chip-row">${badge(t("m1PaperOnly"), "violet", "lock")}${badge(`${t("m1Sessions")}: ${nf(sessions, 0)}/${target}`, sessions >= target ? "good" : "info")}${badge(t("msOos251") + " PASS", "good", "check")}</span></div>
      <div class="card-body">
        <div class="stat-strip mb12">
          <div class="stat"><div class="stat-label">${esc(t("m1Sessions"))}</div><div class="stat-value">${nf(sessions, 0)} <small>/ ${target}</small></div></div>
          <div class="stat"><div class="stat-label">${esc(t("m1Open"))}</div><div class="stat-value">${nf(open.length, 0)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("trades"))}</div><div class="stat-value">${nf(met.trades, 0)} <small>${nf(met.wins, 0)}/${nf(met.losses, 0)}</small></div></div>
          <div class="stat"><div class="stat-label">${esc(t("winRate"))}</div><div class="stat-value">${nf(met.win_rate_pct, 2)}<small>%</small></div></div>
          <div class="stat"><div class="stat-label">PF</div><div class="stat-value">${nf(met.profit_factor, 2)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("msAvgNet"))}</div><div class="stat-value ${clsOf(met.avg_net_pct)}">${sgn(met.avg_net_pct, 3)}<small>%</small></div></div>
          <div class="stat"><div class="stat-label">${esc(t("msPort"))}</div><div class="stat-value ${clsOf(met.total_net_sar)}">${sgn(met.total_net_sar, 2)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("maxDD"))}</div><div class="stat-value">${nf(met.max_drawdown_pct, 2)}<small>%</small></div></div>
        </div>
        ${filterABoxHtml(m.range_filter_a)}
        ${askSpoofBoxHtml(m.ask_spoof_relief)}
        <div class="m1-alt">
          <div class="m1-alt-title">${icon("activity")}${esc(t("m1AltTitle"))}</div>
          <div class="small muted mb8">${esc(t("m1AltSub"))}</div>
          <div class="m1-alt-grid">
            <div class="m1-alt-col orig">
              <div class="m1-alt-name">${esc(t("m1AltOriginal"))}</div>
              <div class="m1-alt-vals">
                <span>${esc(t("m1AltTrades"))}: <b class="mono ltr">${nf(met.trades, 0)}</b></span>
                <span>${esc(t("m1AltNet"))}: <b class="mono ltr ${clsOf(met.total_net_sar)}">${sgn(met.total_net_sar, 2)} SAR</b></span>
                <span>${esc(t("m1AltWr"))}: <b class="mono ltr">${met.win_rate_pct == null ? "—" : nf(met.win_rate_pct, 2) + "%"}</b></span>
                <span>${esc(t("m1AltPf"))}: <b class="mono ltr">${met.profit_factor == null ? (nf(met.wins, 0) > 0 && nf(met.losses, 0) === 0 ? "999*" : "—") : nf(met.profit_factor, 2)}</b></span>
              </div>
            </div>
            <div class="m1-alt-col alt">
              <div class="m1-alt-name">${esc(t("m1AltCandidate"))}</div>
              <div class="m1-alt-vals">
                <span>${esc(t("m1AltTrades"))}: <b class="mono ltr">${nf(alt.trades, 0)}</b></span>
                <span>${esc(t("m1AltNet"))}: <b class="mono ltr ${clsOf(alt.net_sar)}">${sgn(alt.net_sar, 2)} SAR</b></span>
                <span>${esc(t("m1AltWr"))}: <b class="mono ltr">${alt.win_rate_pct == null ? "—" : nf(alt.win_rate_pct, 2) + "%"}</b></span>
                <span>${esc(t("m1AltPf"))}: <b class="mono ltr">${alt.profit_factor == null ? (nf(alt.wins, 0) > 0 && nf(alt.losses, 0) === 0 ? "999*" : "—") : nf(alt.profit_factor, 2)}</b></span>
              </div>
            </div>
          </div>
        </div>
        <div class="flex between center wrap gap10 mb12"><div class="small muted">${esc(t("m1Note"))}</div><div class="small muted">${esc(t("m1Start"))}: ${esc(m.first_eval_date || "—")} · ${esc(t("m1LastEval"))}: ${esc(m.last_eval_date || "—")}</div></div>
        <div class="meter" style="margin-bottom:12px"><span style="width:${pct.toFixed(1)}%"></span></div>
        ${sessions === 0 ? `<div class="note violet mb12">${icon("clock")}<span>${esc(t("m1Waiting"))}</span></div>` : ""}
        <div class="card-title mb8">${icon("shield")}${esc(t("m1Open"))}</div>
        <div class="table-wrap mb12"><table class="data"><thead><tr><th>${esc(t("symbol"))}</th><th>${esc(t("name"))}</th><th>${esc(t("date"))}</th><th class="tnum">AucJ</th><th class="tnum">${esc(t("entry"))}</th><th class="tnum">${esc(t("qty"))}</th><th class="tnum">${esc(t("alloc"))}</th><th class="tnum">${esc(t("target"))}</th><th class="tnum">${esc(t("stop"))}</th><th>${esc(t("status"))}</th></tr></thead><tbody>${openRows}</tbody></table></div>
        <div class="card-title mb8">${icon("activity")}${esc(t("m1Closed"))}${badge(t("m1Target10"), "muted")}</div>
        <div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("symbol"))}</th><th>${esc(t("name"))}</th><th>${esc(t("date"))}</th><th class="tnum">AucJ</th><th class="tnum">${esc(t("entry"))} → ${esc(t("exit"))}</th><th>${esc(t("reason"))}</th><th class="tnum">${esc(t("msAvgNet"))}</th><th class="tnum">${esc(t("msPort"))}</th></tr></thead><tbody>${closedRows}</tbody></table></div>
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ production tab
  function productionHtml(dv) {
    const v3 = dv.v3, v3b = dv.v3b, consts = v3.constants || {};
    const picks = dv.picks, q = v3.planned_for_next_session?.session_date || "—";
    const livePos = (v3.live?.positions || []).slice().sort((a, b) => String(b.entry_date || "").localeCompare(String(a.entry_date || "")) || String(b.id || "").localeCompare(String(a.id || "")));
    const haz = dv.haz, hc = haz.candidates || [];
    const eqPts = v3b.equity_curve || [], daily = v3b.daily || [];
    // Always show newest trades first in the production historical ledger.
    const tradeRows = (v3b.trades || []).filter(x => state.tradesFilter === "all" ? true : state.tradesFilter === "wins" ? (x.pnl_net || 0) > 0 : (x.pnl_net || 0) <= 0)
      .slice().sort((a, b) => String(b.entry_date || "").localeCompare(String(a.entry_date || "")) || String(b.exit_date || "").localeCompare(String(a.exit_date || "")) || String(b.sym || "").localeCompare(String(a.sym || "")));
    const arms = v3b.arm_hits || {};
    const armParts = [["arm1_ask_vacuum", "فراغ العروض · Ask Vacuum", "#22d3ee"], ["arm2_auction_peak", "نفضة القمة · Auction Peak", "#a78bfa"], ["arm3_institutional_flow", "التدفق المؤسسي · Inst. Flow", "#34d399"], ["arm4_revived_book", "إحياء الدفتر · Revived Book", "#fbbf24"]].map(([k, lab, c]) => ({ label: lab, value: arms[k]?.n ?? arms[k] ?? 0, color: c }));
    const exits = v3b.exit_reasons || {};
    const exitLabel = k => t("exit_" + k) === "exit_" + k ? k : t("exit_" + k);
    const rules = `<div class="rule-grid">
      <div class="rule"><div class="rl">${esc(t("close"))}</div><div class="rv">≥ ${nf(consts.min_close, 2)}</div></div>
      <div class="rule"><div class="rl">${esc(t("value"))}</div><div class="rv">≥ ${fmtVal(consts.min_value)} SAR</div></div>
      <div class="rule"><div class="rl">${esc(t("arms"))}</div><div class="rv">4 arms · AucJ ≤ -0.27% / -0.10%</div></div>
      <div class="rule"><div class="rl">${esc(t("stop"))}</div><div class="rv">−1.80%</div></div>
      <div class="rule"><div class="rl">${esc(t("trigger"))}</div><div class="rv">+0.75% → trail −0.35%</div></div>
      <div class="rule"><div class="rl">${esc(t("exit"))}</div><div class="rv">14:30 time · 10:00–14:30</div></div>
    </div>`;
    return `${alertsHtml(dv)}
    <div class="section-head"><div><h2 class="section-title">${icon("target")}${esc(t("prodTitle"))}<span class="en">PRODUCTION</span></h2><div class="section-sub">${esc(t("prodSub"))}</div></div><span class="chip-row">${badge("V3 · " + esc(v3.evaluation_time || "15:11:30"), "info")}${badge("Hazim · 10:00–10:55", "amber")}${badge(t("livePositions") + ": " + livePos.length, livePos.length ? "good" : "muted")}</span></div>
    <div class="grid2">
      <div class="card glow">
        <div class="card-head bordered"><div><div class="card-title">${icon("flag")}${esc(t("plannedPicksTitle"))}</div><div class="card-sub">${esc(t("plannedPicksSub", { d: q }))}</div></div>${v3b.replay_matches_official ? badge("replay match", "good", "check") : badge("replay —", "muted")}</div>
        <div class="card-body">
          ${picks.length ? picks.map((p, i) => pickRowHtml(p, i, "v3")).join("") : `<div class="empty"><b>${esc(t("noPicks"))}</b>${esc(q)}</div>`}
          ${livePos.length ? `<hr class="sep"><div class="card-title mb8">${icon("shield")}${esc(t("livePositions"))}</div>${livePos.map(p => `<div class="pick-row"><span class="pick-rank">${esc(p.status === "open" ? "●" : "✓")}</span><div class="pick-main"><div class="pick-name"><b class="ltr">${esc(p.sym)}</b><span class="ar">${esc(p.name || "")}</span>${badge(p.status || "", p.status === "open" ? "good" : "muted")}</div><div class="pick-meta"><span>entry <b>${nf(p.entry, 2)}</b></span><span>exit <b>${p.exit_price ?? "—"}</b></span><span>${esc(p.exit_reason || "—")}</span></div></div><div class="pick-price"><div class="p ${clsOf(p.pnl_net)}">${sgn(p.pnl_net, 2)}</div><div class="q">${esc(p.entry_date || "")}</div></div></div>`).join("")}` : ""}
          <div class="note mt12">${icon("info")}<span>${esc(t("replayNote", { d: dv.ls.date || "—" }))} · ${esc(t("shadow"))}: ${(dv.champPicks || []).length} — ${esc(t("shadowPicks"))}.</span></div>
          <hr class="sep">
          ${rules}
        </div>
      </div>
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("shield")}${esc(t("hazimTitle"))}</div><div class="card-sub">${esc(t("hazimSub", { d: haz.next_session || q }))}</div></div><span class="badge amber">${hc.length} ${esc(t("hazimTraps"))}</span></div>
        <div class="card-body">
          ${hc.length ? `<div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("symbol"))}</th><th>${esc(t("name"))}</th><th class="tnum">${esc(t("hazimYc"))}</th><th class="tnum">${esc(t("hazimCut"))}</th><th class="tnum">${esc(t("hazimTrap"))}</th><th>${esc(t("hazimType"))}</th></tr></thead><tbody>${hc.map(c => `<tr><td><span class="sym">${esc(c.sym)}</span></td><td><span class="small">${esc(c.name || "")}</span></td><td class="tnum">${nf(c.yc, 2)}</td><td class="tnum"><span class="neg">${sgn(c.auc_drop, 2)}%</span></td><td class="tnum"><b>${nf(c.trap, 2)}</b></td><td>${c.inst ? badge(t("hazimInst"), "violet") : badge(t("hazimCut"), "amber")}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">${esc(t("noPicks"))}</div>`}
          <div class="note warn mt12">${icon("alert")}<span>${esc(t("hazimSub", { d: haz.next_session || q }))}</span></div>
        </div>
      </div>
    </div>
    <div class="section">${m1PaperCardHtml(dv)}</div>
    <div class="section card">
      <div class="card-head bordered"><div><div class="card-title">${icon("chart")}${esc(t("v3BacktestTitle"))}<span class="hint">${esc(t("v3BacktestSub"))}</span></div></div><span class="chip-row">${badge(esc(t("backtestMeta", { n: v3b.closed_trades, w: v3b.wins, l: v3b.losses, days: v3b.signal_days, pos: v3b.positive_days })), "muted")}</span></div>
      <div class="card-body">
        <div class="stat-strip mb12">
          <div class="stat"><div class="stat-label">${esc(t("netSAR"))}</div><div class="stat-value pos">${sgn(v3b.net_pnl_sar ?? v3b.net, 2)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("winRate"))}</div><div class="stat-value">${nf(v3b.win_rate_pct, 2)}<small>%</small></div></div>
          <div class="stat"><div class="stat-label">${esc(t("profitFactor"))}</div><div class="stat-value">${nf(v3b.profit_factor, 2)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("maxDD"))}</div><div class="stat-value neg">${nf(v3b.max_drawdown_pct, 3)}<small>%</small></div></div>
          <div class="stat"><div class="stat-label">${esc(t("return"))} 10k</div><div class="stat-value pos">${sgn(v3b.return_on_capital_pct, 2)}<small>%</small></div></div>
          <div class="stat"><div class="stat-label">${esc(t("costs"))}</div><div class="stat-value">${nf(v3b.costs_sar, 2)}<small>SAR</small></div></div>
        </div>
        <div class="grid-side">
          <div><div class="card-title mb8">${icon("chart")}${esc(t("equityTitle"))}</div><div class="chart-wrap">${CH.equity(eqPts, { w: 820, h: 280 })}</div></div>
          <div><div class="card-title mb8">${icon("activity")}${esc(t("dailyTitle"))}</div><div class="chart-wrap">${CH.bars(daily, { w: 520, h: 200 })}</div>
            <div class="grid2 mt12">
              <div class="flex center gap10"><div>${CH.donut(armParts, { size: 128, centerLabel: "arm hits" })}</div><div class="small"><div class="muted bold mb8">${esc(t("armsDist"))}</div>${armParts.map(p => `<div class="flex between gap6"><span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${p.color}"></i> ${esc(state.lang === "ar" ? p.label.split(" · ")[0] : (p.label.split(" · ")[1] || p.label))}</span><b class="mono ltr">${nf(p.value, 0)}</b></div>`).join("")}</div></div>
              <div class="kv">${Object.entries(exits).map(([k, v]) => `<div class="kv-row"><span class="k">${esc(exitLabel(k))}</span><span class="v">${nf(v.n ?? v, 0)} · ${sgn(v.pnl_net, 2)} SAR</span></div>`).join("")}</div>
            </div>
          </div>
        </div>
        <hr class="sep">
        <div class="flex between center wrap gap10 mb8"><div class="card-title">${icon("layers")}${esc(t("tradesTitle"))}<span class="hint">${esc(t("tradesSub"))}</span></div><div class="seg">${[["all", "tAll"], ["wins", "tWins"], ["losses", "tLosses"]].map(([k, key]) => `<button class="seg-btn ${state.tradesFilter === k ? "active" : ""}" data-act="trades-filter" data-filter="${k}">${esc(t(key))}</button>`).join("")}</div></div>
        <div class="table-wrap tall"><table class="data"><thead><tr><th>#</th><th>${esc(t("entry"))} → ${esc(t("exit"))}</th><th>${esc(t("symbol"))}</th><th>${esc(t("arms"))}</th><th class="tnum">${esc(t("entry"))}</th><th class="tnum">${esc(t("qty"))}</th><th class="tnum">${esc(t("exit"))}</th><th>${esc(t("reason"))}</th><th class="tnum">${esc(t("netSAR"))}</th><th class="tnum">%</th><th class="tnum">AucJ</th></tr></thead><tbody>
          ${tradeRows.map((x, i) => `<tr><td class="muted mono">${i + 1}</td><td class="nowrap small"><span class="mono">${esc((x.entry_date || "").slice(5))} → ${esc((x.exit_date || "").slice(5))}</span></td><td><div class="name-cell"><b class="ltr">${esc(x.sym)}</b><small>${esc(x.name || "")}</small></div></td><td>${armBadges(x.arms)}</td><td class="tnum">${nf(x.entry, 2)}</td><td class="tnum">${nf(x.qty, 0)}</td><td class="tnum">${nf(x.exit, 2)}</td><td>${badge(exitLabel(x.exit_reason), x.exit_reason === "trailing" ? "good" : x.exit_reason === "stop" ? "bad" : "amber")}</td><td class="tnum ${clsOf(x.pnl_net)}">${sgn(x.pnl_net, 2)}</td><td class="tnum ${clsOf(x.net_pct)}">${sgn(x.net_pct, 2)}</td><td class="tnum">${sgn(x.aucj, 2)}</td></tr>`).join("")}
        </tbody></table></div>
      </div>
    </div>
    <div class="section grid-side">
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("terminal")}${esc(t("liveLog"))}<span class="hint">${esc(t("telegramTitle"))}</span></div><div class="card-sub">${esc(t("telegramSub", { bot: dv.tg.bot || "@Tickeromarbot", chat: dv.tg.chat_masked || "***" }))}</div></div><span class="chip-row">${badge(t("tgEvents") + ": " + (dv.tg.log_events || 0), "info")}${badge(dv.tg.configured ? "configured" : "not configured", dv.tg.configured ? "good" : "warn")}</span></div>
        <div class="card-body">${logTerminalHtml(dv, 18)}</div>
      </div>
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("send")}${esc(t("telegramTitle"))}</div><div class="card-sub">${esc(t("telegramSub", { bot: dv.tg.bot || "@Tickeromarbot", chat: dv.tg.chat_masked || "***" }))}</div></div></div>
        <div class="card-body">
          <div class="kv">
            <div class="kv-row"><span class="k">Bot</span><span class="v">${esc(dv.tg.bot || "@Tickeromarbot")}</span></div>
            <div class="kv-row"><span class="k">Chat</span><span class="v">${esc(dv.tg.chat_masked || "—")}</span></div>
            <div class="kv-row"><span class="k">${esc(t("status"))}</span><span class="v">${dv.tg.configured ? "✓ configured" : "— missing"}</span></div>
            <div class="kv-row"><span class="k">${esc(t("tgEvents"))}</span><span class="v">${nf(dv.tg.log_events || 0, 0)}</span></div>
          </div>
          ${(dv.tg.recent_log_lines || []).length ? `<div class="mt12 terminal">${dv.tg.recent_log_lines.map(l => `<div class="log-line"><span class="t">${esc(l.time)}</span><span class="m">${esc(l.msg)}</span></div>`).join("")}</div>` : `<div class="note mt12">${icon("info")}<span>${esc(t("tgNoLogs"))}</span></div>`}
        </div>
      </div>
    </div>`;
  }
  function logTerminalHtml(dv, limit = 20) {
    const tail = (dv.col.log_tail || []).slice(-limit);
    if (!tail.length) return `<div class="empty">${icon("terminal")}<b>${esc(t("logEmpty"))}</b>${esc(t("tgNoLogs"))}</div>`;
    return `<div class="terminal">${tail.map(l => `<div class="log-line ${esc(l.level)}"><span class="t">${esc(l.time)}</span><span class="m">${esc(l.msg)}</span></div>`).join("")}</div>`;
  }

  // ------------------------------------------------------------------ lab tab
  function sourceBadge(src) {
    const map = { llm: ["violet", "brain"], fallback: ["muted", "refresh"], manual: ["info", "key"], baseline: ["cyan", "target"], oos: ["muted", "file"] };
    const [cls] = map[src] || ["muted"];
    return `<span class="badge ${cls}">${esc(src || "—")}</span>`;
  }
  function oosShortName(id) {
    return ({ baseline: "V3 base", cand_v3_inclthu: "V3+Thu", cand_ad_3m_aucj_exthu: "3M aucj ✕Thu", cand_ad_3m_askwall_exthu: "3M wall ✕Thu", cand_ad_3m_aucj_inclthu: "3M aucj", cand_ad_3m_askwall_inclthu: "3M wall", cand_ad_4m_askwall_inclthu: "4M wall", cand_ad_2p5m_askwall_inclthu: "2.5M wall" }[id] || (id || "").slice(-14));
  }
  function heatStyle(v) {
    if (v == null || !isFinite(v)) return "";
    const a = clamp(Math.abs(v) / 160, 0.08, 0.55);
    return v >= 0 ? `background:rgba(52,211,153,${a.toFixed(2)});color:#d1fae5` : `background:rgba(251,113,133,${(a * 0.8).toFixed(2)});color:#ffe4e6`;
  }
  function labHtml(dv) {
    const lab = dv.lab, sp = lab.split || {}, oos = lab.oos || [], base = dv.base;
    const splitTotal = (dv.d.sessions || []).length || 1;
    const legacyN = (dv.d.sessions || []).filter(s => s.segment === "legacy" || s.segment === "pre-split").length;
    const trN = (sp.train_days || []).length, puN = (sp.purge_days || []).length, teN = (sp.test_days || []).length;
    const pct = n => (n / splitTotal * 100).toFixed(2) + "%";
    const counts = lab.counts || {};
    const oosPts = oos.map(e => {
      const isBase = e.run_id === "baseline", isCh = e.run_id === dv.testBest?.run_id;
      return { x: e.train?.net || 0, y: e.test?.net || 0, label: e.run_id, short: oosShortName(e.run_id), r: isBase || isCh ? 6.5 : 4.8, color: isBase ? "#22d3ee" : isCh ? "#34d399" : (e.archetype === "auction_drop" ? "#a78bfa" : "#fb7185"), showLabel: ["baseline", "cand_ad_4m_askwall_inclthu", "cand_ad_3m_askwall_inclthu", "cand_ad_3m_aucj_inclthu"].includes(e.run_id) };
    });
    const r1 = (lab.oos_round1 || []).filter(e => e.run_id !== "baseline");
    const lb = (lab.leaderboard || []).filter(x => state.lbFilter === "all" ? true : x.archetype === state.lbFilter);
    const lbArchetypes = Array.from(new Set((lab.leaderboard || []).map(x => x.archetype)));
    const runs = (lab.runs || []).slice().reverse().filter(x => state.runsFilter === "all" ? true : (x.source || "") === state.runsFilter).slice(0, 20);
    const icRows = lab.feature_screen?.ic || [];
    const fOutcome = lab.feature_screen?.outcome || [];
    const specRules = spec => {
      const p = spec?.params || {};
      return `<div class="rule-grid">
        <div class="rule"><div class="rl">min close</div><div class="rv">≥ ${nf(p.min_close, 2)}</div></div>
        <div class="rule"><div class="rl">min value</div><div class="rv">≥ ${fmtVal(p.min_value)} SAR</div></div>
        <div class="rule"><div class="rl">AucJ max</div><div class="rv">≤ ${nf(p.aucj_max, 2)}%</div></div>
        <div class="rule"><div class="rl">rank by</div><div class="rv">${esc(p.rank_mode || "aucj")}</div></div>
        <div class="rule"><div class="rl">Thursday</div><div class="rv">${p.exclude_thursday ? "excluded" : "included"}</div></div>
        <div class="rule"><div class="rl">max positions</div><div class="rv">${nf(p.max_positions, 0)}</div></div>
      </div>`;
    };
    const candCard = (e, kind) => {
      if (!e) return "";
      const isOos = e.run_id === dv.testBest?.run_id, isTr = e.run_id === dv.trainBest?.run_id;
      return `<div class="cand-card ${isOos ? "champion" : ""}">
        <div class="cand-head"><div><span class="cand-id">${esc(e.run_id)}</span><div class="small muted mt8">${esc(e.description || e.hypothesis || "")}</div></div>${badge(kind, isOos ? "good" : "violet", "award")}</div>
        <div class="cand-stats">
          <div class="cand-stat"><div class="l">${esc(t("train"))}</div><div class="v ${clsOf(e.train?.net)}">${sgn(e.train?.net, 2)}</div></div>
          <div class="cand-stat"><div class="l">${esc(t("test"))} OOS</div><div class="v ${clsOf(e.test?.net)}">${sgn(e.test?.net, 2)}</div></div>
          <div class="cand-stat"><div class="l">${esc(t("winRate"))}</div><div class="v">${nf(e.test?.win_rate_pct, 1)}%</div></div>
          <div class="cand-stat"><div class="l">PF</div><div class="v">${nf(e.test?.profit_factor, 2)}</div></div>
          <div class="cand-stat"><div class="l">${esc(t("trades"))}</div><div class="v">${nf(e.test?.closed_trades, 0)}</div></div>
          <div class="cand-stat"><div class="l">${esc(t("maxDD"))}</div><div class="v">${nf(e.test?.max_drawdown_pct, 2)}%</div></div>
          <div class="cand-stat"><div class="l">${esc(t("train"))} n</div><div class="v">${nf(e.train?.closed_trades, 0)}</div></div>
          <div class="cand-stat"><div class="l">OOS ${esc(t("eligible"))}</div><div class="v">${e.test?.eligible ? "yes" : "no"}</div></div>
        </div>
        <div class="mt12">${specRules(e.spec)}</div>
        <div class="mt12">${badge(t("shadow"), "violet", "lock")} ${badge(t("notApproved"), "warn")}</div>
      </div>`;
    };
    return `${alertsHtml(dv)}
    <div class="section-head"><div><h2 class="section-title">${icon("flask")}${esc(t("labTitle"))}<span class="en">RESEARCH LAB</span></h2><div class="section-sub">${esc(t("labSub"))}</div></div><span class="chip-row">${badge(t("labRuns") + " " + nf(counts.total, 0), "info")}${badge(t("labKept") + " " + nf(counts.kept, 0), "good")}${badge(t("labLlm") + " " + nf(counts.llm, 0), "violet")}</span></div>
    <div class="card">
      <div class="card-head bordered"><div><div class="card-title">${icon("layers")}${esc(t("splitTitle"))}</div><div class="card-sub">${esc(t("splitSub", { n: sp.total_sessions || dv.complete.length, p: (sp.purge_days || []).join(", "), tr: trN, te: teN }))}</div></div></div>
      <div class="card-body">
        <div class="split-vis">
          ${legacyN ? `<div class="split-seg legacy" style="width:${pct(legacyN)}">${esc(t("splitLegacy"))} (${legacyN})</div>` : ""}
          <div class="split-seg train" style="width:${pct(trN)}">${esc(t("splitTrain"))} ${trN} · ${esc((sp.train_days || [])[0] || "")} → ${esc((sp.train_days || []).slice(-1)[0] || "")}</div>
          <div class="split-seg purge" style="width:${pct(puN)}">${esc(t("splitPurge"))} ${puN}</div>
          <div class="split-seg test" style="width:${pct(teN)}">${esc(t("splitTest"))} ${teN} · ${esc((sp.test_days || [])[0] || "")} → ${esc((sp.test_days || []).slice(-1)[0] || "")}</div>
        </div>
        <div class="split-labels"><span>${esc((dv.d.sessions || [])[0]?.date || "")}</span><span>${esc(dv.ls.date || "")}</span></div>
        <div class="stat-strip mt12">
          <div class="stat"><div class="stat-label">${esc(t("labRuns"))}</div><div class="stat-value">${nf(counts.total, 0)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("labEligible"))}</div><div class="stat-value">${nf(counts.eligible, 0)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("labKept"))}</div><div class="stat-value">${nf(counts.kept, 0)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("labLlm"))}</div><div class="stat-value">${nf(counts.llm, 0)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("labFallback"))}</div><div class="stat-value">${nf(counts.fallback, 0)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("manual"))}</div><div class="stat-value">${nf(counts.manual, 0)}</div></div>
          <div class="stat"><div class="stat-label">auction_drop</div><div class="stat-value">${nf(counts.by_archetype?.auction_drop || 0, 0)}</div></div>
          <div class="stat"><div class="stat-label">ml_ridge</div><div class="stat-value">${nf(counts.by_archetype?.ml_ridge_ranker || 0, 0)}</div></div>
        </div>
      </div>
    </div>
    <div class="section">
      <div class="section-head"><div><h3 class="section-title">${icon("award")}${esc(t("oosTitle"))}<span class="en">OUT-OF-SAMPLE</span></h3><div class="section-sub">${esc(t("oosSub"))}</div></div><span class="chip-row">${base ? badge(`baseline ${sgn(base.train?.net, 2)} → ${sgn(base.test?.net, 2)}`, "info") : ""}${dv.testBest ? badge(`${oosShortName(dv.testBest.run_id)} ${sgn(dv.testBest.train?.net, 2)} → ${sgn(dv.testBest.test?.net, 2)}`, "good", "check") : ""}</span></div>
      <div class="grid-side">
        <div class="card">
          <div class="card-head bordered"><div><div class="card-title">${icon("chart")}${esc(t("oosTitle"))}</div><div class="card-sub">${esc(t("oosSub"))}</div></div><div class="legend"><span><i style="background:#22d3ee"></i>baseline</span><span><i style="background:#34d399"></i>OOS leader</span><span><i style="background:#a78bfa"></i>auction_drop</span><span><i style="background:#fb7185"></i>V3 / ML</span></div></div>
          <div class="card-body"><div class="chart-wrap">${CH.scatter(oosPts, { w: 560, h: 350 })}</div></div>
        </div>
        <div class="stack">
          ${candCard(dv.testBest, "OOS LEADER")}
          ${dv.trainBest && dv.trainBest.run_id !== dv.testBest?.run_id ? candCard(dv.trainBest, "BEST TRAIN") : ""}
        </div>
      </div>
      <div class="card mt16">
        <div class="card-head bordered"><div><div class="card-title">${icon("layers")}${esc(t("oosTitle"))}<span class="hint">${esc(t("oosSub"))}</span></div></div>${badge(esc(lab.oos_generated || ""), "muted")}</div>
        <div class="card-body tight">
          <div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("r1Run"))}</th><th>${esc(t("archetype"))}</th><th class="tnum">${esc(t("train"))} SAR</th><th class="tnum">${esc(t("col_testNet"))}</th><th class="tnum">${esc(t("col_testWr"))}%</th><th class="tnum">${esc(t("col_testPf"))}</th><th class="tnum">${esc(t("trades"))}</th><th class="tnum">${esc(t("col_testDd"))}%</th><th>${esc(t("eligible"))}</th></tr></thead><tbody>
            ${oos.map(e => { const dlt = (e.test?.net || 0) - (base?.test?.net || 0); return `<tr class="${e.run_id === dv.testBest?.run_id ? "hl" : ""}"><td><span class="mono ltr small">${esc(e.run_id)}</span></td><td>${badge(e.archetype || "—", e.archetype === "auction_drop" ? "violet" : "muted")}</td><td class="tnum">${sgn(e.train?.net, 2)}</td><td class="tnum"><span class="heat" style="${heatStyle(e.test?.net)}">${sgn(e.test?.net, 2)}</span></td><td class="tnum">${nf(e.test?.win_rate_pct, 2)}</td><td class="tnum">${nf(e.test?.profit_factor, 2)}</td><td class="tnum">${nf(e.test?.closed_trades, 0)}</td><td class="tnum">${nf(e.test?.max_drawdown_pct, 3)}</td><td>${e.test?.eligible ? badge(t("eligible"), "good") : badge(t("notEligible"), "bad")}<span class="small muted ltr"> ${e.run_id === "baseline" ? "" : sgn(dlt, 1)}</span></td></tr>`; }).join("")}
          </tbody></table></div>
        </div>
      </div>
      ${r1.length ? `<div class="card mt16">
        <div class="card-head bordered"><div><div class="card-title">${icon("alert")}${esc(t("r1Title"))}<span class="hint">${esc(t("r1Sub"))}</span></div></div>${badge("round 1 · rejected", "bad")}</div>
        <div class="card-body tight"><div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("r1Run"))}</th><th>${esc(t("archetype"))}</th><th class="tnum">${esc(t("train"))} SAR</th><th class="tnum">${esc(t("col_testNet"))}</th><th class="tnum">${esc(t("col_testWr"))}%</th><th class="tnum">${esc(t("col_testPf"))}</th><th class="tnum">${esc(t("trades"))}</th><th>${esc(t("description"))}</th></tr></thead><tbody>${r1.map(e => `<tr><td><span class="mono ltr small">${esc(e.run_id)}</span></td><td>${badge(e.archetype || "—", "muted")}</td><td class="tnum">${sgn(e.train_net, 2)}</td><td class="tnum"><span class="heat" style="${heatStyle(e.test_net)}">${sgn(e.test_net, 2)}</span></td><td class="tnum">${nf(e.test_wr, 2)}</td><td class="tnum">${nf(e.test_pf, 2)}</td><td class="tnum">${nf(e.test_trades, 0)}</td><td class="small muted">${esc((e.description || "").slice(0, 90))}</td></tr>`).join("")}</tbody></table></div></div>
      </div>` : ""}
    </div>
    <div class="section grid-side">
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("chart")}${esc(t("featureTitle"))}<span class="hint">${esc(t("featureSub"))}</span></div></div>${badge("train only", "violet")}</div>
        <div class="card-body">
          <div class="chart-wrap">${CH.icBars(icRows, { w: 640, h: 330 })}</div>
          <div class="small muted mt8"><b>${esc(t("featureOutcome"))}</b> ${fOutcome.slice(0, 3).map(esc).join(" · ")}</div>
        </div>
      </div>
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("book")}${esc(t("libraryTitle"))}<span class="hint">${esc(t("librarySub"))}</span></div></div><span class="badge muted">${(lab.docs || []).length} docs</span></div>
        <div class="card-body"><div class="doc-grid">${(lab.docs || []).slice(0, 8).map(dc => `<button class="doc-item" data-act="open-doc" data-doc="${escAttr(dc.id)}"><span class="doc-ico">${icon((dc.kind === "research" || dc.kind === "study") ? "code" : "file")}</span><span><span class="doc-name">${esc(dc.title || dc.name)}</span><span class="doc-meta">${esc(dc.name)} · ${esc(String(dc.modified || "").slice(0, 16))}</span></span></button>`).join("")}</div></div>
      </div>
    </div>
    <div class="section card">
      <div class="card-head bordered"><div><div class="card-title">${icon("award")}${esc(t("leaderboardTitle"))}<span class="hint">${esc(t("leaderboardSub"))}</span></div></div><div class="seg"><button class="seg-btn ${state.lbFilter === "all" ? "active" : ""}" data-act="lb-filter" data-filter="all">${esc(t("fAll"))}</button>${lbArchetypes.map(a => `<button class="seg-btn ${state.lbFilter === a ? "active" : ""}" data-act="lb-filter" data-filter="${escAttr(a)}">${esc(a)}</button>`).join("")}</div></div>
      <div class="card-body tight"><div class="table-wrap tall"><table class="data"><thead><tr><th>#</th><th>${esc(t("r1Run"))}</th><th>${esc(t("source"))}</th><th>${esc(t("archetype"))}</th><th class="tnum">${esc(t("score"))} (${esc(t("train"))})</th><th class="tnum">${esc(t("winRate"))}%</th><th class="tnum">PF</th><th class="tnum">${esc(t("trades"))}</th><th class="tnum">DD%</th><th class="tnum">${esc(t("col_testNet"))}</th><th>${esc(t("eligible"))}</th><th>${esc(t("description"))}</th></tr></thead><tbody>
        ${lb.slice(0, 20).map((x, i) => `<tr class="${x.oos ? "hl" : ""}"><td class="muted mono">${i + 1}</td><td><span class="mono ltr small">${esc(x.run_id)}</span></td><td>${sourceBadge(x.source)}</td><td>${badge(x.archetype || "—", x.archetype === "auction_drop" ? "violet" : "muted")}</td><td class="tnum ${clsOf(x.score)}">${sgn(x.score, 2)}</td><td class="tnum">${nf(x.win_rate_pct, 2)}</td><td class="tnum">${nf(x.profit_factor, 2)}</td><td class="tnum">${nf(x.closed_trades, 0)}</td><td class="tnum">${nf(x.max_drawdown_pct, 3)}</td><td class="tnum">${x.oos ? `<span class="heat" style="${heatStyle(x.oos.test_net)}">${sgn(x.oos.test_net, 2)}</span>` : `<span class="muted">—</span>`}</td><td>${x.eligible === "true" || x.eligible === true ? badge(t("eligible"), "good") : badge(t("notEligible"), "bad")}</td><td class="small muted ellipsis" style="max-width:260px" title="${escAttr(x.description || "")}">${esc((x.description || "").slice(0, 80))}</td></tr>`).join("")}
      </tbody></table></div></div>
    </div>
    <div class="section grid-side">
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("activity")}${esc(t("runsTitle"))}<span class="hint">${esc(t("runsSub"))}</span></div></div><div class="seg">${[["all", "fAll"], ["llm", "llm"], ["fallback", "fallback"], ["manual", "manual"]].map(([k, key]) => `<button class="seg-btn ${state.runsFilter === k ? "active" : ""}" data-act="runs-filter" data-filter="${k}">${esc(t(key))}</button>`).join("")}</div></div>
        <div class="card-body tight"><div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("r1Run"))}</th><th>${esc(t("source"))}</th><th>${esc(t("archetype"))}</th><th class="tnum">${esc(t("score"))}</th><th class="tnum">${esc(t("trades"))}</th><th class="tnum">PF</th><th>${esc(t("kept"))}</th></tr></thead><tbody>${runs.map(x => `<tr><td><span class="mono ltr small">${esc(x.run_id)}</span></td><td>${sourceBadge(x.source)}</td><td class="small">${esc(x.archetype || "")}</td><td class="tnum ${clsOf(x.score)}">${sgn(x.score, 2)}</td><td class="tnum">${nf(x.closed_trades, 0)}</td><td class="tnum">${nf(x.profit_factor, 2)}</td><td>${x.kept_bool ? badge(t("kept"), "good") : `<span class="muted small">${esc(t("rejected"))}</span>`}</td></tr>`).join("")}</tbody></table></div></div>
      </div>
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("file")}${esc(t("reportsTitle"))}<span class="hint">${esc(t("reportsSub"))}</span></div></div><span class="badge muted">${(lab.reports || []).length} files</span></div>
        <div class="card-body tight"><div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("type"))}</th><th>${esc(t("details"))}</th><th class="tnum">${esc(t("time"))}</th></tr></thead><tbody>${(lab.reports || []).slice(0, 28).map(r => `<tr><td><span class="cat ${escAttr(r.category)}">${esc(r.category)}</span></td><td><span class="small mono ltr">${esc(r.name)}</span><div class="small muted ellipsis" style="max-width:300px">${esc(r.headline || "")}</div></td><td class="tnum small">${esc(String(r.modified || "").slice(5, 16))}</td></tr>`).join("")}</tbody></table></div></div>
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ metastock tab
  function metaHtml(dv) {
    const ms = dv.ms || {};
    const tfs = ms.timeframes || [];
    if (!tfs.length) return `<div class="section-head"><div><h2 class="section-title">${icon("layers")}${esc(t("msTitle"))}</h2></div></div><div class="empty">${icon("db")}<b>${esc(t("msNoData"))}</b></div>`;
    const cross = ms.crosscheck || {}, daily = cross.daily || {}, aucj = cross.aucj || {};
    const studies = ms.studies || {}, rules = studies.rules || {};
    const matrix = (studies.matrix || {})["15min_value_x_aucj"] || {};
    const regime = studies.regime || {}, rob = studies.robustness || {};
    const hazim = (ms.hazim || {}).variants || {};
    const ex = ms.exit_study || {}, dh = ms.daily_history || {};
    const totalBars = tfs.reduce((a, x) => a + (x.bars || 0), 0);
    const maxElig = Math.max(...tfs.map(x => x.eligible || 0));
    const tfRow = x => `<tr><td><span class="mono ltr">${esc(x.name)}</span></td><td>${badge(x.kind || "", x.kind === "daily" ? "violet" : "info")}</td><td class="tnum">${nf(x.symbols_ok, 0)} / ${nf(x.symbols_total, 0)}</td><td class="tnum">${nf(x.eligible, 0)}</td><td class="tnum">${nf(x.bars, 0)}</td><td class="small mono ltr nowrap">${esc(x.first_date || "")} → ${esc(x.last_date || "")}</td><td class="tnum">${nf(x.n_dates, 0)}</td><td class="tnum">${nf(x.latest_count, 0)}</td><td class="tnum">${x.zero_byte_files ? `<span class="warn-c">${x.zero_byte_files}</span>` : "0"}</td><td>${x.emaster_truncated ? badge(t("msEma"), "warn") : badge("ok", "good")}</td><td class="tnum">${nf(x.eligible_coverage?.dates_per_symbol?.p50, 0)}</td></tr>`;
    const ruleRows = (tf, limit) => (rules[tf] || []).slice(0, limit).map(r => `<tr><td class="small">${esc(r.name)}</td><td class="tnum">${nf(r.trades, 0)}</td><td class="tnum">${nf(r.days, 0)}</td><td class="tnum">${nf(r.win_rate_pct, 2)}</td><td class="tnum">${nf(r.profit_factor, 2)}</td><td class="tnum"><span class="${clsOf(r.avg_net_pct)}">${sgn(r.avg_net_pct, 3)}</span></td><td class="tnum"><span class="${clsOf(r.total_net_sar)}">${sgn(r.total_net_sar, 0)}</span></td><td class="tnum">${sgn(r.return_on_10k_pct, 1)}</td><td class="tnum">${nf(r.max_drawdown_pct, 2)}</td></tr>`).join("");
    const matrixHead = ["-0.27", "-0.4", "-0.6", "-0.8", "-1.0"];
    const matrixRows = Object.entries(matrix).map(([v, row]) => `<tr><td class="tnum">≥ ${nf(Number(v) / 1e6, 2)}M</td>${matrixHead.map(k => { const c = row[k] || {}; return `<td class="tnum"><span class="${clsOf(c.avg_net_pct)}">${sgn(c.avg_net_pct, 2)}%</span><div class="small muted">${nf(c.trades, 0)} ص · WR ${nf(c.win_rate_pct, 0)}%</div></td>`; }).join("")}</tr>`).join("");
    const regRows = Object.entries(regime).flatMap(([rule, seg]) => Object.entries(seg).map(([k, v]) => `<tr><td>${esc(rule)}</td><td class="small">${esc(k)}</td><td class="tnum">${nf(v.signals, 0)}</td><td class="tnum"><span class="${clsOf(v.avg_net_pct)}">${sgn(v.avg_net_pct, 3)}</span></td><td class="tnum">${nf(v.win_rate_pct, 1)}</td><td class="tnum">${sgn(v.portfolio?.total_net_sar, 0)}</td></tr>`)).join("");
    const robRows = Object.entries(rob).flatMap(([rule, r]) => ["15min", "1min"].map(tf => { const a = r[tf + "_low_first"] || {}, b = r[tf + "_high_first"] || {}; return `<tr><td>${esc(rule)}</td><td>${esc(tf)}</td><td class="tnum">${nf(a.trades, 0)}</td><td class="tnum">${sgn(a.avg_net_pct, 3)}</td><td class="tnum">${sgn(b.avg_net_pct, 3)}</td><td class="tnum">${sgn(a.total_net_sar, 0)}</td><td class="tnum">${sgn(b.total_net_sar, 0)}</td></tr>`; })).join("");
    const hazBaseRows = ["Intraday_1min", "Intraday_15min"].map(k => { const b = (hazim[k] || {}).baseline || {}, h = (hazim[k] || {}).baseline_high_first || {}; return `<tr><td class="mono ltr small">${esc(k.replace("Intraday_", ""))}</td><td class="tnum">${nf(b.trades, 0)}</td><td class="tnum">${nf(b.fill_rate_pct, 1)}</td><td class="tnum">${nf(b.win_rate_pct, 1)}</td><td class="tnum">${nf(b.profit_factor, 2)}</td><td class="tnum">${sgn(b.avg_net_pct, 3)}</td><td class="tnum">${sgn(b.portfolio_net_sar, 0)}</td><td class="tnum">${sgn(b.portfolio_return_10k_pct, 1)}</td><td class="tnum">${nf(b.portfolio_maxdd_pct, 2)}</td><td class="tnum">${sgn(h.avg_net_pct, 3)}</td></tr>`; }).join("");
    const hazGridRow = (key) => ["Intraday_1min", "Intraday_15min"].map(tf => { const g = ((hazim[tf] || {}).grid || {})[key] || {}; return `<tr><td class="mono ltr small">${esc(tf.replace("Intraday_", ""))}</td><td>${Object.entries(g).map(([x, v]) => `<span class="chip-row" style="display:inline-flex;margin:2px 4px 2px 0"><span class="badge muted">${esc(x)}</span> <span class="small">${nf(v.trades, 0)} ص · <span class="${clsOf(v.avg_net_pct)}">${sgn(v.avg_net_pct, 2)}%</span> · PF ${nf(v.profit_factor, 2)}</span></span>`).join("")}</td></tr>`; }).join("");
    const exitGrid = (grid, label) => Object.entries(grid || {}).map(([x, v]) => `<tr><td class="tnum">${esc(label === "stop" ? "-" : label === "trigger" ? "+" : label === "trail" ? "-" : "")}${esc(x)}</td><td class="tnum">${nf(v.n, 0)}</td><td class="tnum"><span class="${clsOf(v.avg_net_pct)}">${sgn(v.avg_net_pct, 3)}</span></td><td class="tnum">${nf(v.win_rate_pct, 2)}</td><td class="tnum">${nf(v.profit_factor, 2)}</td></tr>`).join("");
    const dhBuckets = (dh.buckets || {});
    const dhRows = Object.entries(dhBuckets).map(([k, v]) => `<tr><td class="small">${esc(k)}</td><td class="tnum">${nf(v.n, 0)}</td><td class="tnum"><span class="${clsOf(v.next_open_to_close_avg_pct)}">${sgn(v.next_open_to_close_avg_pct, 3)}</span></td><td class="tnum">${nf(v.next_open_to_close_wr_pct, 1)}</td><td class="tnum">${sgn(v.next_close_to_close_avg_pct, 3)}</td><td class="tnum">${sgn(v.next_gap_avg_pct, 3)}</td></tr>`).join("");
    const exBase = ex.baseline || {};
    const sr = ms.strict_research || {};
    const srRows = (sr.results || []).flatMap(r => [
      `<tr><td><div class="cand-id">${esc(r.id)}</div><div class="small muted">${esc(r.path || "")}</div></td><td>${badge(t("msTrain250"), "muted")}</td><td class="tnum">${nf(r.train?.trades, 0)}</td><td class="tnum">${nf(r.train?.days, 0)}</td><td class="tnum">${nf(r.train?.win_rate_pct, 2)}</td><td class="tnum">${nf(r.train?.profit_factor, 3)}</td><td class="tnum"><span class="${clsOf(r.train?.avg_net_pct)}">${sgn(r.train?.avg_net_pct, 3)}</span></td><td class="tnum ${clsOf(r.train?.total_net_sar)}">${sgn(r.train?.total_net_sar, 0)}</td><td class="tnum">${nf(r.train?.max_drawdown_pct, 2)}</td><td>—</td></tr>`,
      `<tr class="${r.oos?.gate_pass ? "hl" : ""}"><td class="small muted">${esc(t("msOos251"))} — ${esc(r.name_ar || r.name_en || "")}</td><td>${badge(t("msOos251"), r.oos?.gate_pass ? "good" : "bad")}</td><td class="tnum">${nf(r.oos?.trades, 0)}</td><td class="tnum">${nf(r.oos?.days, 0)}</td><td class="tnum">${nf(r.oos?.win_rate_pct, 2)}</td><td class="tnum">${nf(r.oos?.profit_factor, 3)}</td><td class="tnum"><span class="${clsOf(r.oos?.avg_net_pct)}">${sgn(r.oos?.avg_net_pct, 3)}</span></td><td class="tnum ${clsOf(r.oos?.total_net_sar)}">${sgn(r.oos?.total_net_sar, 0)}</td><td class="tnum">${nf(r.oos?.max_drawdown_pct, 2)}</td><td>${r.oos?.gate_pass ? badge(t("msPass"), "good", "check") : badge(t("msFail"), "bad", "alert")}</td></tr>`
    ]).join("");
    const srCard = sr.results && sr.results.length ? `<div class="section card glow">
      <div class="card-head bordered"><div><div class="card-title">${icon("shield")}${esc(t("msStrictTitle"))}</div><div class="card-sub">${esc(t("msStrictSub"))}</div></div><span class="chip-row">${badge(t("msIndicative"), "bad", "alert")}${badge(esc(sr.gate ? `WR≥${sr.gate.win_rate_pct_min}% · PF≥${sr.gate.profit_factor_min} · DD≤${sr.gate.max_drawdown_pct_max}% · n≥${sr.gate.trades_min}` : ""), "muted")}</span></div>
      <div class="card-body tight">
        <div class="note mb12">${icon("info")}<span><b>${esc(t("msStrictGate"))}</b> · ${esc(t("msStrictNote"))}</span></div>
        <div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("msModel"))} / ${esc(t("msPeriod"))}</th><th>${esc(t("msPeriod"))}</th><th class="tnum">${esc(t("trades"))}</th><th class="tnum">${esc(t("msDays"))}</th><th class="tnum">${esc(t("winRate"))} %</th><th class="tnum">PF</th><th class="tnum">${esc(t("msAvgNet"))}</th><th class="tnum">${esc(t("msPort"))}</th><th class="tnum">DD %</th><th>${esc(t("msGate"))}</th></tr></thead><tbody>${srRows}</tbody></table></div>
        <div class="small muted mt8">${esc(state.lang === "ar" ? "فترة التدريب: 2024-12-29 → 2025-12-25 (250 جلسة) · العينة المستقبلية: 2025-12-28 → 2026-12-29 (251 جلسة) · تجميد النماذج: " + (sr.frozen_at || "—") + " · تقييم OOS: " + (sr.evaluated_at || "—") : "Train: 2024-12-29 → 2025-12-25 (250 sessions) · OOS: 2025-12-28 → 2026-12-29 (251 sessions) · frozen: " + (sr.frozen_at || "—") + " · OOS evaluated: " + (sr.evaluated_at || "—"))}</div>
      </div>
    </div>` : "";
    const msWarning = `<div class="ms-warning" role="alert">
      <div class="ms-warning-head">${icon("alert")}<span>${esc(t("msWarnTitle"))}</span><span class="badge bad lg">${esc(t("msResearchBadge"))}</span></div>
      <ul><li>${esc(t("msWarnB1"))}</li><li>${esc(t("msWarnB2"))}</li><li>${esc(t("msWarnB3"))}</li><li>${esc(t("msWarnB4"))}</li></ul>
      <div class="ms-warning-prod">${icon("lock")}<span>${esc(t("msWarnProduction"))}</span></div>
    </div>`;
    return `${alertsHtml(dv)}
    <div class="section-head"><div><h2 class="section-title">${icon("layers")}${esc(t("msTitle"))}<span class="en">METASTOCK HISTORY · INDICATIVE</span></h2><div class="section-sub">${esc(t("msSub"))}</div></div><span class="chip-row">${badge(t("msIndicative"), "bad", "alert")}${badge(`${t("msSource")}: TickerChart Live`, "violet")}${badge(`${t("msUpdated")}: ${ms.updated_at || "—"}`, "info", "clock")}</span></div>
    ${msWarning}
    ${srCard}
    <div class="section">${m1PaperCardHtml(dv)}</div>
    <div class="stat-strip mb12" style="margin-bottom:14px">
      <div class="stat"><div class="stat-label">${esc(t("msTimeframes"))}</div><div class="stat-value">${tfs.length}</div></div>
      <div class="stat"><div class="stat-label">${esc(t("msBars"))}</div><div class="stat-value">${fmtVal(totalBars)}</div></div>
      <div class="stat"><div class="stat-label">${esc(t("msEligible"))}</div><div class="stat-value">${nf(maxElig, 0)}</div></div>
      <div class="stat"><div class="stat-label">${esc(t("msRange"))}</div><div class="stat-value" style="font-size:11.5px">${esc(tfs.find(x => x.kind === "daily")?.first_date || "—")} → ${esc(tfs.find(x => x.kind === "daily")?.last_date || "—")}</div></div>
    </div>
    <div class="card">
      <div class="card-head bordered"><div><div class="card-title">${icon("db")}${esc(t("msTimeframes"))}<span class="hint">${esc(t("msDocs"))}</span></div></div><span class="badge muted">${esc(ms.source || "")}</span></div>
      <div class="card-body tight"><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("msTf"))}</th><th>${esc(t("msKind"))}</th><th class="tnum">${esc(t("msSymbols"))}</th><th class="tnum">${esc(t("msEligible"))}</th><th class="tnum">${esc(t("msBars"))}</th><th>${esc(t("msRange"))}</th><th class="tnum">${esc(t("msDates"))}</th><th class="tnum">${esc(t("msLatest"))}</th><th class="tnum">${esc(t("msZero"))}</th><th>${esc(t("msEma"))}</th><th class="tnum">${esc(t("msCoverage"))}</th></tr></thead><tbody>${tfs.map(tfRow).join("")}</tbody></table></div>
      <div class="note warn mt12">${icon("info")}<span>${(ms.notes || []).map(esc).join(" · ")}</span></div></div>
    </div>
    <div class="section grid2">
      <div class="card"><div class="card-head bordered"><div><div class="card-title">${icon("check")}${esc(t("msCrossTitle"))}</div><div class="card-sub">${esc(t("msCrossSub"))}</div></div><span class="badge good">2026-12-29</span></div><div class="card-body tight"><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("msField"))}</th><th class="tnum">${esc(t("msExact"))}</th><th class="tnum">${esc(t("msWithin01"))}</th><th class="tnum">${esc(t("msMedAbs"))}</th></tr></thead><tbody>${Object.entries((daily || {}).per_field || {}).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="tnum">${nf(v.exact_match_pct, 2)}</td><td class="tnum">${nf(v["within_0.1pct_pct"], 2)}</td><td class="tnum">${nf(v.median_abs_rel_pct, 3)}</td></tr>`).join("")}</tbody></table></div></div></div>
      <div class="card"><div class="card-head bordered"><div><div class="card-title">${icon("activity")}AucJ — MetaStock vs live V3 15:11:30</div><div class="card-sub">${esc(t("msCrossSub"))}</div></div></div><div class="card-body tight"><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("msTf2"))}</th><th class="tnum">n</th><th class="tnum">${esc(t("msCorr"))}</th><th class="tnum">${esc(t("msWithinPP"))}</th><th class="tnum">${esc(t("msSign"))}</th><th class="tnum">AucJ diff pp</th></tr></thead><tbody>${Object.entries(aucj || {}).map(([k, v]) => `<tr><td class="mono ltr small">${esc(k.replace("Intraday_", ""))}</td><td class="tnum">${nf(v.n, 0)}</td><td class="tnum">${nf(v.aucj_corr, 3)}</td><td class="tnum">${nf(v["aucj_within_0.1pp_pct"], 1)}</td><td class="tnum">${nf(v.sign_agreement_pct, 1)}</td><td class="tnum">${nf(v.aucj_median_abs_diff_pp, 3)}</td></tr>`).join("")}</tbody></table></div></div></div>
    </div>
    <div class="section card">
      <div class="card-head bordered"><div><div class="card-title">${icon("flask")}${esc(t("msStudiesTitle"))}<span class="hint">${esc(t("msStudiesSub"))}</span></div></div><span class="chip-row">${badge(t("msIndicative"), "bad", "alert")}${badge("15min · 501 " + t("daysWord"), "info")}${badge("1min · 68 " + t("daysWord"), "violet")}</span></div>
      <div class="card-body tight"><div class="table-wrap tall"><table class="data"><thead><tr><th>${esc(t("msTf"))}</th><th>${esc(t("msRule"))}</th><th class="tnum">${esc(t("trades"))}</th><th class="tnum">${esc(t("msDays"))}</th><th class="tnum">${esc(t("winRate"))} %</th><th class="tnum">PF</th><th class="tnum">${esc(t("msAvgNet"))}</th><th class="tnum">${esc(t("msPort"))}</th><th class="tnum">${esc(t("msRet"))}</th><th class="tnum">DD %</th></tr></thead><tbody>
      ${(["15min", "1min"].map(tf => (rules[tf] || []).slice(0, 7).map(r => `<tr><td>${badge(tf, tf === "15min" ? "info" : "violet")}</td><td class="small">${esc(r.name)}</td><td class="tnum">${nf(r.trades, 0)}</td><td class="tnum">${nf(r.days, 0)}</td><td class="tnum">${nf(r.win_rate_pct, 1)}</td><td class="tnum">${nf(r.profit_factor, 2)}</td><td class="tnum"><span class="${clsOf(r.avg_net_pct)}">${sgn(r.avg_net_pct, 3)}</span></td><td class="tnum ${clsOf(r.total_net_sar)}">${sgn(r.total_net_sar, 0)}</td><td class="tnum">${sgn(r.return_on_10k_pct, 1)}</td><td class="tnum">${nf(r.max_drawdown_pct, 2)}</td></tr>`).join("")).join(""))}
      </tbody></table></div>
      <div class="grid2 mt12">
        <div><div class="card-title mb8">${icon("layers")}${esc(t("msMatrixTitle"))}</div><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("value"))}</th>${matrixHead.map(x => `<th class="tnum">AucJ ≤ ${x}</th>`).join("")}</tr></thead><tbody>${matrixRows}</tbody></table></div></div>
        <div><div class="card-title mb8">${icon("activity")}${esc(t("msRegimeTitle"))}</div><div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("msRule"))}</th><th>${esc(t("msBucket"))}</th><th class="tnum">${esc(t("msSignals"))}</th><th class="tnum">${esc(t("msAvgNet"))}</th><th class="tnum">${esc(t("winRate"))} %</th><th class="tnum">${esc(t("msPort"))}</th></tr></thead><tbody>${regRows}</tbody></table></div></div>
      </div>
      <div class="mt12"><div class="card-title mb8">${icon("shield")}${esc(t("msRobTitle"))}</div><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("msRule"))}</th><th>${esc(t("msTf"))}</th><th class="tnum">${esc(t("trades"))}</th><th class="tnum">${esc(t("msAvgNet"))} low</th><th class="tnum">${esc(t("msAvgNet"))} high</th><th class="tnum">${esc(t("msPort"))} low</th><th class="tnum">${esc(t("msPort"))} high</th></tr></thead><tbody>${robRows}</tbody></table></div></div>
      </div>
    </div>
    <div class="section grid2">
      <div class="card champ">
        <div class="card-head bordered"><div><div class="card-title">${icon("shield")}${esc(t("msHazimTitle"))}</div><div class="card-sub">${esc(t("msHazimSub"))}</div></div><span class="chip-row">${badge(t("msIndicative"), "bad", "alert")}${badge(t("shadow"), "amber")}</span></div>
        <div class="card-body tight">
          <div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("msTf"))}</th><th class="tnum">${esc(t("trades"))}</th><th class="tnum">${esc(t("msFill"))}</th><th class="tnum">${esc(t("winRate"))} %</th><th class="tnum">PF</th><th class="tnum">${esc(t("msAvgNet"))}</th><th class="tnum">${esc(t("msPort"))}</th><th class="tnum">${esc(t("msRet"))}</th><th class="tnum">DD %</th><th class="tnum">high %</th></tr></thead><tbody>${hazBaseRows}</tbody></table></div>
          <div class="small muted bold mt12 mb8">${esc(t("msHazimTrap"))}</div><div class="table-wrap"><table class="data"><tbody>${hazGridRow("trap_pct")}</tbody></table></div>
          <div class="small muted bold mt12 mb8">${esc(t("msHazimAucj"))}</div><div class="table-wrap"><table class="data"><tbody>${hazGridRow("aucj_thr")}</tbody></table></div>
          <div class="small muted bold mt12 mb8">${esc(t("msHazimStop"))}</div><div class="table-wrap"><table class="data"><tbody>${hazGridRow("stop_pct")}</tbody></table></div>
        </div>
      </div>
      <div class="stack">
        <div class="card">
          <div class="card-head bordered"><div><div class="card-title">${icon("chart")}${esc(t("msExitTitle"))}</div><div class="card-sub">${esc(t("msExitSub"))}</div></div><span class="chip-row">${badge(t("msIndicative"), "bad", "alert")}${badge(`${exBase.n || 0} ${t("trades")}`, "info")}${badge(`${t("msAvgNet")}: ${nf(exBase.avg_net_pct, 3)}%`, "good")}${badge(`PF ${nf(exBase.profit_factor, 2)}`, "muted")}</span></div>
          <div class="card-body tight"><div class="grid2">
            <div><div class="small muted bold mb8">${esc(t("stop"))} %</div><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("stop"))}</th><th class="tnum">n</th><th class="tnum">${esc(t("msAvgNet"))}</th><th class="tnum">${esc(t("winRate"))} %</th><th class="tnum">PF</th></tr></thead><tbody>${exitGrid(ex.grid_stop, "stop")}</tbody></table></div></div>
            <div><div class="small muted bold mb8">${esc(t("trigger"))} %</div><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("trigger"))}</th><th class="tnum">n</th><th class="tnum">${esc(t("msAvgNet"))}</th><th class="tnum">${esc(t("winRate"))} %</th><th class="tnum">PF</th></tr></thead><tbody>${exitGrid(ex.grid_trigger, "trigger")}</tbody></table></div></div>
            <div><div class="small muted bold mb8">trail %</div><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("stop"))}</th><th class="tnum">n</th><th class="tnum">${esc(t("msAvgNet"))}</th><th class="tnum">${esc(t("winRate"))} %</th><th class="tnum">PF</th></tr></thead><tbody>${exitGrid(ex.grid_trail, "trail")}</tbody></table></div></div>
            <div><div class="small muted bold mb8">${esc(t("exit"))}</div><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("time"))}</th><th class="tnum">n</th><th class="tnum">${esc(t("msAvgNet"))}</th><th class="tnum">${esc(t("winRate"))} %</th><th class="tnum">PF</th></tr></thead><tbody>${exitGrid(ex.grid_time, "")}</tbody></table></div></div>
          </div></div>
        </div>
        <div class="card">
          <div class="card-head bordered"><div><div class="card-title">${icon("book")}${esc(t("msDailyTitle"))}</div><div class="card-sub">${esc(t("msDailySub"))}</div></div><span class="badge muted">${nf(dh.universe?.rows_with_outcomes, 0)} rows</span></div>
          <div class="card-body tight"><div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("msBucket"))}</th><th class="tnum">n</th><th class="tnum">${esc(t("msNextOC"))}</th><th class="tnum">${esc(t("winRate"))} %</th><th class="tnum">CC %</th><th class="tnum">${esc(t("msNextGap"))}</th></tr></thead><tbody>${dhRows}</tbody></table></div></div>
        </div>
      </div>
    </div>
    <div class="section card">
      <div class="card-head bordered"><div><div class="card-title">${icon("book")}${esc(t("msDocs"))}<span class="hint">${esc(t("librarySub"))}</span></div></div></div>
      <div class="card-body"><div class="doc-grid">${(ms.docs || []).map(dc => `<button class="doc-item" data-act="open-doc" data-doc="${escAttr(dc.id)}"><span class="doc-ico">${icon("file")}</span><span><span class="doc-name">${esc(dc.title || dc.name)}</span><span class="doc-meta">${esc(dc.name)} · ${esc(String(dc.modified || "").slice(0, 16))}</span></span></button>`).join("")}</div></div>
    </div>`;
  }

  // ------------------------------------------------------------------ live paper room tab
  function paperHtml(dv) {
    const p = dv.pr || {};
    if (!p.exists) {
      return `${alertsHtml(dv)}<div class="section-head"><div><h2 class="section-title">${icon("award")}${esc(t("paperTitle"))}<span class="en">LIVE PAPER ROOM</span></h2><div class="section-sub">${esc(t("paperSub"))}</div></div></div><div class="empty">${icon("award")}<b>${esc(t("paperNoData"))}</b></div>`;
    }
    const open = (p.open_positions || []).slice().sort((a, b) => String(b.entry_date || "").localeCompare(String(a.entry_date || "")) || String(b.entry_time || "").localeCompare(String(a.entry_time || ""))), ct = p.closed_today || [], cr = p.closed_recent || [], daily = p.daily || [], books = p.books || {}, cash = p.cash || {};
    const unrPct = p.invested > 0 ? p.unrealized_pnl / p.invested * 100 : 0;
    const v3SSBox = (ss) => {
      if (!ss || !ss.exists) return "";
      const f = ss.full || {}, c = ss.clean || {};
      const pfTxt = x => (x.pf == null ? "—" : (x.pf >= 999 ? "∞" : nf(x.pf, 2)));
      const wrTxt = x => (x.win_rate_pct == null ? "—" : nf(x.win_rate_pct, 1) + "%");
      const col = (title, x, cls) => `<div class="v3-ss-col ${cls}"><div class="v3-ss-col-title">${esc(title)}</div>
        <div class="v3-ss-metrics">
          <span>${esc(t("v3SSTrades"))}: <b>${nf(x.trades, 0)}</b></span>
          <span>${esc(t("v3SSWr"))}: <b>${wrTxt(x)}</b></span>
          <span>${esc(t("v3SSPf"))}: <b>${pfTxt(x)}</b></span>
          <span>${esc(t("v3SSNet"))}: <b class="${clsOf(x.net_pnl)}">${sgn(x.net_pnl, 2)}</b> <small>SAR</small></span>
          <span>${esc(t("v3SSDd"))}: <b>${nf(x.max_dd_sar, 2)}</b> <small>SAR</small></span>
        </div></div>`;
      return `<div class="v3-ss-box">
        <div class="v3-ss-head"><b>${icon("shield")}${esc(t("v3SSBoxTitle"))}</b><span class="hint">${esc(t("v3SSBoxSub"))}</span></div>
        <div class="v3-ss-grid">${col(t("v3SSFull"), f, "full")}${col(t("v3SSClean"), c, "clean")}</div>
        <div class="v3-ss-foot"><span>${esc(t("v3SSExcluded"))}: <b>${nf(ss.excluded_trades, 0)}</b> (${esc(t("v3SSWr"))} ${nf(ss.excluded_wins, 0)})</span><span>${esc(t("v3SSUnknown"))}: ${nf(ss.unknown_trades, 0)}</span><span class="muted">${esc(ss.note || "")}</span></div>
      </div>`;
    };
    const bookCard = (bk, label, ico) => {
      const b = books[bk] || {};
      return `<div class="card"><div class="card-head bordered"><div><div class="card-title">${icon(ico)}${esc(label)}</div><div class="card-sub">${esc(t("paperCapital"))}: ${nf(b.capital, 0)} SAR</div></div><span class="chip-row">${badge(t("paperOpenCount") + ": " + nf(b.open_count, 0), "info")}${badge(t("paperClosedCount") + ": " + nf(b.closed_count, 0), "muted")}</span></div><div class="card-body"><div class="stat-strip">
        <div class="stat"><div class="stat-label">${esc(t("paperCash"))}</div><div class="stat-value">${nf(b.cash, 2)}</div></div>
        <div class="stat"><div class="stat-label">${esc(t("paperInvested"))}</div><div class="stat-value">${nf(b.invested, 2)}</div></div>
        <div class="stat"><div class="stat-label">${esc(t("paperRealized"))}</div><div class="stat-value ${clsOf(b.realized_pnl)}">${sgn(b.realized_pnl, 2)}</div></div>
        <div class="stat"><div class="stat-label">${esc(t("paperUnrealized"))}</div><div class="stat-value ${clsOf(b.unrealized_pnl)}">${sgn(b.unrealized_pnl, 2)}</div></div>
        <div class="stat"><div class="stat-label">${esc(t("paperTotalPnl"))}</div><div class="stat-value ${clsOf(b.total_pnl)}">${sgn(b.total_pnl, 2)}</div></div>
        <div class="stat"><div class="stat-label">${esc(t("paperReturn"))}</div><div class="stat-value ${clsOf(b.total_pnl)}">${sgn(b.total_pnl / (b.capital || 1) * 100, 2)}%</div></div>
      </div>${bk === "V3" ? v3SSBox(p.v3_shooting_star) + askSpoofBoxHtml(p.v3_ask_spoof) : ""}</div></div>`;
    };
    const openRows = open.length ? open.map(x => `<tr>
      <td>${badge(x.book || "", x.book === "V3" ? "info" : x.book === "Hazim" ? "amber" : "violet")}</td>
      <td><span class="sym ${x.book === "Hazim" ? "shadow" : ""}">${esc(x.sym)}</span></td><td class="small">${esc(x.name || "")}</td>
      <td class="small mono ltr">${esc(x.entry_date || "")} ${esc(x.entry_time || "")}</td>
      <td class="tnum">${nf(x.entry, 2)}</td><td class="tnum">${nf(x.qty, 0)}</td><td class="tnum">${nf(x.invested, 2)}</td>
      <td class="tnum">${nf(x.last_mark ?? x.entry, 2)}</td>
      <td class="tnum ${clsOf(x.unrealized_sar)}">${sgn(x.unrealized_sar, 2)} <span class="small">(${sgn(x.unrealized_pct, 2)}%)</span></td>
      <td class="tnum">${nf(x.stop, 2)}</td><td class="tnum">${nf(x.trigger, 2)}</td><td>${x.activated ? badge("trail on", "good") : badge(x.status || "open", "violet")}</td></tr>`).join("") : `<tr><td colspan="12"><div class="small muted" style="padding:6px 2px">${esc(t("paperNoOpen"))}</div></td></tr>`;
    const closedRow = x => `<tr><td class="small mono ltr">${esc(x.exit_date || "")} ${esc(x.exit_time || "")}</td><td>${badge(x.book || "", x.book === "V3" ? "info" : "amber")}</td><td><span class="sym ${x.book === "Hazim" ? "shadow" : ""}">${esc(x.sym)}</span></td><td class="small">${esc(x.name || "")}</td><td class="tnum">${nf(x.entry, 2)} → ${nf(x.exit_price, 2)}</td><td>${badge(x.exit_reason || "", x.exit_reason === "target" ? "good" : x.exit_reason === "stop" ? "bad" : x.exit_reason === "time" ? "amber" : "violet")}</td><td class="tnum ${clsOf(x.net_pct)}">${sgn(x.net_pct, 3)}%</td><td class="tnum ${clsOf(x.net_pnl)}">${sgn(x.net_pnl, 2)}</td></tr>`;
    const ctRows = ct.length ? ct.map(closedRow).join("") : `<tr><td colspan="8"><div class="small muted" style="padding:6px 2px">${esc(t("paperNoClosedToday"))}</div></td></tr>`;
    const crRows = cr.length ? cr.map(closedRow).join("") : `<tr><td colspan="8"><div class="small muted" style="padding:6px 2px">${esc(t("paperNoClosed"))}</div></td></tr>`;
    const dailyRows = daily.slice().reverse().map(d => `<tr><td class="mono nowrap">${esc(d.date)}</td><td class="tnum">${nf(d.cash, 2)}</td><td class="tnum">${nf(d.market_value, 2)}</td><td class="tnum">${nf(d.equity, 2)}</td><td class="tnum ${clsOf(d.realized_cum)}">${sgn(d.realized_cum, 2)}</td><td class="tnum ${clsOf(d.unrealized)}">${sgn(d.unrealized, 2)}</td><td class="tnum ${clsOf(d.total_pnl)}">${sgn(d.total_pnl, 2)}</td><td class="tnum">${nf(d.open_positions, 0)}</td></tr>`).join("");
    const r4 = p.r4_axis4 || {};
    const r4Open = (r4.open_positions || []).slice().sort((a, b) => String(b.entry_date || "").localeCompare(String(a.entry_date || "")) || String(b.entry_time || "").localeCompare(String(a.entry_time || ""))), r4Closed = r4.closed_recent || [], r4C = r4.counts || {};
    const r4Book = b => b === "GAP_IDLE" ? t("r4BookGap") : t("r4BookM1");
    const r4OpenRows = r4Open.length ? r4Open.map(x => `<tr>
      <td>${badge(r4Book(x.book), x.book === "GAP_IDLE" ? "amber" : "info")}</td>
      <td><span class="sym">${esc(x.sym)}</span></td><td class="small">${esc(x.name || "")}</td>
      <td class="small mono ltr">${esc(x.entry_date || "")} ${esc(x.entry_time || "")}</td>
      <td class="tnum">${nf(x.entry, 2)}</td><td class="tnum">${nf(x.qty, 0)}</td><td class="tnum">${nf(x.invested, 2)}</td>
      <td class="tnum">${nf(x.last_mark ?? x.entry, 2)}</td>
      <td class="tnum ${clsOf(x.unrealized_sar)}">${sgn(x.unrealized_sar, 2)} <span class="small">(${sgn(x.unrealized_pct, 2)}%)</span></td>
      <td class="tnum">${nf(x.target, 2)} / ${nf(x.stop, 2)}</td></tr>`).join("") : `<tr><td colspan="10"><div class="small muted" style="padding:6px 2px">${esc(t("r4NoOpen"))}</div></td></tr>`;
    const r4ClosedRows = r4Closed.length ? r4Closed.slice(0, 20).map(x => `<tr>
      <td class="small mono ltr">${esc(x.exit_date || "")} ${esc(x.exit_time || "")}</td>
      <td>${badge(r4Book(x.book), x.book === "GAP_IDLE" ? "amber" : "info")}</td>
      <td><span class="sym">${esc(x.sym)}</span></td><td class="small">${esc(x.name || "")}</td>
      <td class="tnum">${nf(x.entry, 2)} → ${nf(x.exit_price, 2)}</td>
      <td>${badge(x.exit_reason || "", x.exit_reason === "target" ? "good" : x.exit_reason === "stop" ? "bad" : x.exit_reason === "time" ? "amber" : "violet")}</td>
      <td class="tnum ${clsOf(x.net_pct)}">${sgn(x.net_pct, 3)}%</td><td class="tnum ${clsOf(x.net_pnl)}">${sgn(x.net_pnl, 2)}</td></tr>`).join("") : `<tr><td colspan="8"><div class="small muted" style="padding:6px 2px">${esc(t("r4NoClosed"))}</div></td></tr>`;
    const r4Card = `<div class="section card">
      <div class="card-head bordered"><div><div class="card-title">${icon("layers")}${esc(t("r4Title"))}<span class="en">R4_AXIS4 · PAPER ONLY</span></div><div class="card-sub">${esc(t("r4Sub"))}</div></div>
        <span class="chip-row">${badge(t("r4PaperOnly"), "violet", "lock")}${badge(`${t("paperUpdated")}: ${r4.updated || "—"}`, "info", "clock")}${badge(r4.identity_ok ? "accounting ✓" : "check accounting", r4.identity_ok ? "good" : "warn")}</span></div>
      <div class="card-body">
        ${r4.exists ? `<div class="stat-strip mb12">
          <div class="stat"><div class="stat-label">${esc(t("r4Capital"))}</div><div class="stat-value">${nf(r4.capital, 0)} <span class="small">SAR</span></div></div>
          <div class="stat"><div class="stat-label">${esc(t("r4IdleCash"))}</div><div class="stat-value">${nf(r4.idle_cash, 2)} <span class="small">SAR</span></div></div>
          <div class="stat"><div class="stat-label">${esc(t("r4Open"))}</div><div class="stat-value">${nf(r4C.open, 0)} <span class="small">(M1 ${nf(r4C.open_m1, 0)} · GAP ${nf(r4C.open_gap, 0)})</span></div></div>
          <div class="stat"><div class="stat-label">${esc(t("r4Closed"))}</div><div class="stat-value">${nf(r4C.closed, 0)} <span class="small">(M1 ${nf(r4C.closed_m1, 0)} · GAP ${nf(r4C.closed_gap, 0)})</span></div></div>
          <div class="stat"><div class="stat-label">${esc(t("r4TotalPnl"))}</div><div class="stat-value ${clsOf(r4.total_pnl)}">${sgn(r4.total_pnl, 2)} <span class="small">SAR</span></div></div>
          <div class="stat"><div class="stat-label">${esc(t("r4Equity"))}</div><div class="stat-value">${nf(r4.equity, 2)} <span class="small">SAR</span></div></div>
          <div class="stat"><div class="stat-label">${esc(t("r4Return"))}</div><div class="stat-value ${clsOf(r4.total_pnl)}">${sgn(r4.return_pct, 2)}%</div></div>
        </div>
        <div class="small muted mb12">${esc(t("r4Ledger"))}${r4.last_session && r4.last_session.date ? ` · ${esc(t("r4LastSession"))}: <b class="mono ltr">${esc(r4.last_session.date)}</b>` : ` · ${esc(t("r4Waiting"))}`}</div>
        <div class="table-wrap mb12"><table class="data"><thead><tr><th>${esc(t("paperBook"))}</th><th>${esc(t("symbol"))}</th><th>${esc(t("name"))}</th><th>${esc(t("date"))}</th><th class="tnum">${esc(t("entry"))}</th><th class="tnum">${esc(t("qty"))}</th><th class="tnum">${esc(t("paperInvested"))}</th><th class="tnum">${esc(t("paperMark"))}</th><th class="tnum">${esc(t("paperUnrCol"))}</th><th class="tnum">${esc(t("target"))} / ${esc(t("stop"))}</th></tr></thead><tbody>${r4OpenRows}</tbody></table></div>
        <div class="card-title" style="font-size:12px;margin:8px 0 4px">${icon("check")}${esc(t("r4ClosedTitle"))}</div>
        <div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("exit"))}</th><th>${esc(t("paperBook"))}</th><th>${esc(t("symbol"))}</th><th>${esc(t("name"))}</th><th class="tnum">${esc(t("entry"))} → ${esc(t("exit"))}</th><th>${esc(t("reason"))}</th><th class="tnum">%</th><th class="tnum">${esc(t("msPort"))}</th></tr></thead><tbody>${r4ClosedRows}</tbody></table></div>`
        : `<div class="empty"><b>${esc(t("r4Waiting"))}</b></div>`}
      </div>
    </div>`;
    const r5 = p.r5_gap || {};
    const r5Fwd = r5.forward_test || {};
    const r5FwdPct = Math.max(0, Math.min(100, Number(r5Fwd.progress_pct) || 0));
    const r5FwdSessions = Number(r5Fwd.live_sessions) || 0;
    const r5FwdTarget = Number(r5Fwd.target_sessions) || 10;
    const r5FwdChecks = r5Fwd.checks || {};
    const r5FwdReady = r5Fwd.ready === true;
    const r5FwdAskwallCell = v => `<td class="tnum mono ltr">${v == null ? "—" : nf(v, 0)}</td>`;
    const r5FwdHtml = `<div class="r5-fwd ${r5FwdReady ? "ready" : ""}">
      <div class="r5-fwd-head">
        <div><div class="r5-fwd-title">${icon("award")}${esc(t("r5FwdTitle"))}</div>
          <div class="small muted">${esc(t("r5FwdGate"))} · ${esc(t("r5FwdStart"))}</div></div>
        ${r5FwdReady ? badge(t("r5FwdReady"), "good", "check") : badge(t("r5FwdCollecting"), "warn", "clock")}
      </div>
      <div class="r5-fwd-meter"><span style="width:${r5FwdPct}%"></span></div>
      <div class="small muted mb8">${esc(t("r5FwdSessions"))}: <b class="mono ltr">${r5FwdSessions} / ${r5FwdTarget}</b> ${esc(t("r5FwdOf"))} · ${r5FwdPct}%</div>
      <div class="r5-fwd-stats">
        <div class="r5-fwd-stat"><div class="l">${esc(t("r5FwdWr"))}</div><div class="v ${r5FwdChecks.win_rate ? "pos" : ""}">${r5Fwd.win_rate_pct == null ? "—" : nf(r5Fwd.win_rate_pct, 2) + "%"}</div></div>
        <div class="r5-fwd-stat"><div class="l">${esc(t("r5FwdPf"))}</div><div class="v ${r5FwdChecks.profit_factor ? "pos" : ""}">${r5Fwd.profit_factor == null ? "—" : (Number(r5Fwd.profit_factor) >= 999 ? "999*" : nf(r5Fwd.profit_factor, 2))}</div></div>
        <div class="r5-fwd-stat"><div class="l">${esc(t("r5FwdNet"))}</div><div class="v ${clsOf(r5Fwd.net_pnl)}">${sgn(r5Fwd.net_pnl, 2)} <span class="small">SAR</span></div></div>
        <div class="r5-fwd-stat"><div class="l">${esc(t("r5Closed"))}</div><div class="v">${nf(r5Fwd.closed_trades, 0)}</div></div>
      </div>
    </div>`;
    const r5Obs = r5.observation_branches || {};
    const r5ObsItem = (key, label, cls) => {
      const b = r5Obs[key] || {};
      const pf = b.profit_factor == null ? "—" : (Number(b.profit_factor) >= 999 ? "999*" : nf(b.profit_factor, 2));
      const wr = b.win_rate_pct == null ? "—" : nf(b.win_rate_pct, 1) + "%";
      return `<div class="r5-obs-item ${cls}">
        <div class="r5-obs-name">${esc(label)}</div>
        <div class="r5-obs-vals">
          <span>${esc(t("r5ObsSignals"))}: <b class="mono ltr">${nf(b.signals, 0)}</b></span>
          <span>${esc(t("r5ObsClosed"))}: <b class="mono ltr">${nf(b.closed, 0)}</b></span>
          <span>WR: <b class="mono ltr">${wr}</b></span>
          <span>PF: <b class="mono ltr">${pf}</b></span>
          <span>${esc(t("r5FwdNet"))}: <b class="mono ltr ${clsOf(b.net_pnl)}">${sgn(b.net_pnl, 2)}</b></span>
        </div></div>`;
    };
    const r5ObsHtml = `<div class="r5-obs">
      <div class="r5-obs-title">${icon("activity")}${esc(t("r5ObsTitle"))}</div>
      <div class="r5-obs-grid">
        ${r5ObsItem("vol_ratio_elite", t("r5ObsElite"), "elite")}
        ${r5ObsItem("vol_asym_balanced", t("r5ObsBalanced"), "balanced")}
        ${r5ObsItem("golden_combo", t("r5ObsGolden"), "golden")}
        ${r5ObsItem("tal_heavy_buy", t("r5ObsTal"), "tal")}
      </div>
    </div>`;
    const r5Open = (r5.open_positions || []).slice().sort((a, b) => String(b.entry_date || "").localeCompare(String(a.entry_date || "")) || String(b.entry_time || "").localeCompare(String(a.entry_time || ""))), r5Closed = r5.closed_recent || [];
    const r5OpenRows = r5Open.length ? r5Open.map(x => `<tr>
      <td><span class="sym">${esc(x.sym)}</span></td><td class="small">${esc(x.name || "")}</td>
      <td class="small mono ltr">${esc(x.entry_date || "")} ${esc(x.entry_time || "")}</td>
      <td class="tnum">${nf(x.gap, 2)}%</td>${r5FwdAskwallCell(x.prev_askwall)}<td class="tnum">${nf(x.entry, 2)}</td><td class="tnum">${nf(x.qty, 0)}</td><td class="tnum">${nf(x.invested, 2)}</td>
      <td class="tnum">${nf(x.last_mark ?? x.entry, 2)}</td>
      <td class="tnum ${clsOf(x.unrealized_sar)}">${sgn(x.unrealized_sar, 2)} <span class="small">(${sgn(x.unrealized_pct, 2)}%)</span></td>
      <td class="tnum">${nf(x.target, 2)} / ${nf(x.stop, 2)}</td></tr>`).join("") : `<tr><td colspan="11"><div class="small muted" style="padding:6px 2px">${esc(t("r5NoOpen"))}</div></td></tr>`;
    const r5ClosedRows = r5Closed.length ? r5Closed.slice(0, 20).map(x => `<tr>
      <td class="small mono ltr">${esc(x.exit_date || "")} ${esc(x.exit_time || "")}</td>
      <td><span class="sym">${esc(x.sym)}</span></td><td class="small">${esc(x.name || "")}</td>${r5FwdAskwallCell(x.prev_askwall)}
      <td class="tnum">${nf(x.entry, 2)} → ${nf(x.exit_price, 2)}</td>
      <td>${badge(x.exit_reason || "", x.exit_reason === "target" ? "good" : x.exit_reason === "stop" ? "bad" : x.exit_reason === "time" ? "amber" : "violet")}</td>
      <td class="tnum ${clsOf(x.net_pct)}">${sgn(x.net_pct, 3)}%</td><td class="tnum ${clsOf(x.net_pnl)}">${sgn(x.net_pnl, 2)}</td></tr>`).join("") : `<tr><td colspan="8"><div class="small muted" style="padding:6px 2px">${esc(t("r5NoClosed"))}</div></td></tr>`;
    const r5Card = `<div class="section card">
      <div class="card-head bordered"><div><div class="card-title">${icon("bolt")}${esc(t("r5Title"))}<span class="en">R5 · PAPER ONLY</span></div><div class="card-sub">${esc(t("r5Sub"))}</div></div>
        <span class="chip-row">${badge(t("r5PaperOnly"), "violet", "lock")}${badge(`${t("paperUpdated")}: ${r5.updated || "—"}`, "info", "clock")}${badge(r5.identity_ok ? "accounting ✓" : "check accounting", r5.identity_ok ? "good" : "warn")}</span></div>
      <div class="card-body">
        ${r5FwdHtml}
        ${filterABoxHtml(r5Obs.range_filter_a)}
        ${r5ObsHtml}
        ${r5.exists ? `<div class="stat-strip mb12">
          <div class="stat"><div class="stat-label">${esc(t("r5Capital"))}</div><div class="stat-value">${nf(r5.capital, 0)} <span class="small">SAR</span></div></div>
          <div class="stat"><div class="stat-label">${esc(t("r5Slots"))}</div><div class="stat-value">${nf(r5.slots_used, 0)} / ${nf(r5.slots_total, 0)} <span class="small">(${esc(t("r5SlotSize"))} ${nf(r5.slot_size, 0)})</span></div></div>
          <div class="stat"><div class="stat-label">${esc(t("r5Open"))}</div><div class="stat-value">${nf((r5.counts || {}).open, 0)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("r5Closed"))}</div><div class="stat-value">${nf((r5.counts || {}).closed, 0)}</div></div>
          <div class="stat"><div class="stat-label">${esc(t("r5TotalPnl"))}</div><div class="stat-value ${clsOf(r5.total_pnl)}">${sgn(r5.total_pnl, 2)} <span class="small">SAR</span></div></div>
          <div class="stat"><div class="stat-label">${esc(t("r5Equity"))}</div><div class="stat-value">${nf(r5.equity, 2)} <span class="small">SAR</span></div></div>
          <div class="stat"><div class="stat-label">${esc(t("r5Return"))}</div><div class="stat-value ${clsOf(r5.total_pnl)}">${sgn(r5.return_pct, 2)}%</div></div>
        </div>
        <div class="small muted mb12">${esc(t("r5Ledger"))}${r5.last_session && r5.last_session.date ? ` · ${esc(t("r5LastSession"))}: <b class="mono ltr">${esc(r5.last_session.date)}</b>` : ` · ${esc(t("r5Waiting"))}`}</div>
        <div class="table-wrap mb12"><table class="data"><thead><tr><th>${esc(t("symbol"))}</th><th>${esc(t("name"))}</th><th>${esc(t("date"))}</th><th class="tnum">gap %</th><th class="tnum">${esc(t("r5Askwall"))}</th><th class="tnum">${esc(t("entry"))}</th><th class="tnum">${esc(t("qty"))}</th><th class="tnum">${esc(t("paperInvested"))}</th><th class="tnum">${esc(t("paperMark"))}</th><th class="tnum">${esc(t("paperUnrCol"))}</th><th class="tnum">${esc(t("target"))} / ${esc(t("stop"))}</th></tr></thead><tbody>${r5OpenRows}</tbody></table></div>
        <div class="card-title" style="font-size:12px;margin:8px 0 4px">${icon("check")}${esc(t("r5ClosedTitle"))}</div>
        <div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("exit"))}</th><th>${esc(t("symbol"))}</th><th>${esc(t("name"))}</th><th class="tnum">${esc(t("r5Askwall"))}</th><th class="tnum">${esc(t("entry"))} → ${esc(t("exit"))}</th><th>${esc(t("reason"))}</th><th class="tnum">%</th><th class="tnum">${esc(t("msPort"))}</th></tr></thead><tbody>${r5ClosedRows}</tbody></table></div>`
        : `<div class="empty"><b>${esc(t("r5Waiting"))}</b></div>`}
      </div>
    </div>`;
    return `${alertsHtml(dv)}
    <div class="section-head"><div><h2 class="section-title">${icon("award")}${esc(t("paperTitle"))}<span class="en">LIVE PAPER ROOM</span></h2><div class="section-sub">${esc(t("paperSub"))}</div></div><span class="chip-row">${badge(t("paperPaperOnly"), "violet", "lock")}${badge(`${t("paperUpdated")}: ${p.updated || "—"}`, "info", "clock")}${badge("V3 · Hazim", "muted")}</span></div>
    <div class="hero-grid">
      ${kpiCard({ accent: "cyan", ico: "award", label: t("paperEquity"), value: `${nf(p.equity, 2)}<small>SAR</small>`, sub: `${esc(t("paperReturn"))}: <span class="${clsOf(p.total_pnl)}">${sgn(p.return_pct, 2)}%</span> · ${esc(t("paperPaperOnly"))}`, foot: `${badge("V3 + Hazim", "info")}${badge(t("paperInvested") + " " + nf(p.invested, 0), "muted")}` })}
      ${kpiCard({ accent: "blue", ico: "db", label: t("paperCash"), value: `${nf(cash.total, 2)}<small>SAR</small>`, sub: `V3: <span class="mono ltr">${nf(cash.V3, 2)}</span> · Hazim: <span class="mono ltr">${nf(cash.Hazim, 2)}</span>`, foot: `${badge(t("paperInvested") + " " + nf(p.invested, 2), "muted")}` })}
      ${kpiCard({ accent: "violet", ico: "layers", label: t("paperInvested"), value: `${nf(p.invested, 2)}<small>SAR</small>`, sub: `${esc(t("paperOpenCount"))}: ${nf(p.counts.open, 0)} · ${esc(t("paperClosedCount"))}: ${nf(p.counts.closed, 0)}`, foot: `${badge(t("paperMark") + " " + nf(p.market_value, 0), "muted")}` })}
      ${kpiCard({ accent: p.unrealized_pnl >= 0 ? "green" : "red", ico: "activity", label: t("paperUnrealized"), value: `<span class="${clsOf(p.unrealized_pnl)}">${sgn(p.unrealized_pnl, 2)}</span><small>SAR</small>`, sub: `${esc(t("paperOpenTitle"))} · ${sgn(unrPct, 2)}%`, foot: `${badge(t("paperPaperOnly"), "muted")}` })}
      ${kpiCard({ accent: p.realized_pnl >= 0 ? "green" : "red", ico: "check", label: t("paperRealized"), value: `<span class="${clsOf(p.realized_pnl)}">${sgn(p.realized_pnl, 2)}</span><small>SAR</small>`, sub: `${esc(t("paperClosedTodayTitle"))}: ${nf(p.counts.closed_today, 0)} · ${esc(t("paperClosedCount"))}: ${nf(p.counts.closed, 0)}`, foot: `${badge("0.310% cost", "muted")}` })}
      ${kpiCard({ accent: p.total_pnl >= 0 ? "green" : "red", ico: "target", label: t("paperTotalPnl"), value: `<span class="${clsOf(p.total_pnl)}">${sgn(p.total_pnl, 2)}</span><small>SAR</small>`, sub: `20,000 → ${nf(p.equity, 2)} SAR`, foot: `${badge(t("paperReturn") + " " + sgn(p.return_pct, 2) + "%", p.total_pnl >= 0 ? "good" : "bad")}${badge(p.identity_ok ? "accounting ✓" : "check accounting", p.identity_ok ? "good" : "warn")}` })}
    </div>
    ${r4Card}
    ${r5Card}
    <div class="section grid2">
      ${bookCard("V3", t("paperBookV3"), "target")}
      ${bookCard("Hazim", t("paperBookHazim"), "shield")}
    </div>
    <div class="section card">
      <div class="card-head bordered"><div><div class="card-title">${icon("layers")}${esc(t("paperOpenTitle"))}<span class="hint">${esc(t("paperOpenSub"))}</span></div></div><span class="chip-row">${badge(t("paperOpenCount") + " " + nf(open.length, 0), "info")}${badge(t("paperUnrealized") + " " + sgn(p.unrealized_pnl, 2), p.unrealized_pnl >= 0 ? "good" : "bad")}</span></div>
      <div class="card-body tight"><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("paperBook"))}</th><th>${esc(t("symbol"))}</th><th>${esc(t("name"))}</th><th>${esc(t("date"))}</th><th class="tnum">${esc(t("entry"))}</th><th class="tnum">${esc(t("qty"))}</th><th class="tnum">${esc(t("paperInvested"))}</th><th class="tnum">${esc(t("paperMark"))}</th><th class="tnum">${esc(t("paperUnrCol"))}</th><th class="tnum">${esc(t("stop"))}</th><th class="tnum">${esc(t("trigger"))}</th><th>${esc(t("status"))}</th></tr></thead><tbody>${openRows}</tbody></table></div></div>
    </div>
    <div class="section grid-side">
      <div class="card"><div class="card-head bordered"><div><div class="card-title">${icon("chart")}${esc(t("paperCurveTitle"))}</div><div class="card-sub">${esc(t("paperCurveSub"))}</div></div><span class="chip-row">${badge(t("paperTotalPnl") + " " + sgn(p.total_pnl, 2), p.total_pnl >= 0 ? "good" : "bad")}</span></div><div class="card-body"><div class="chart-wrap">${CH.pnlCurve(daily, { w: 760, h: 250 })}</div></div></div>
      <div class="card"><div class="card-head bordered"><div><div class="card-title">${icon("check")}${esc(t("paperClosedTodayTitle"))}</div><div class="card-sub">${esc(p.closed_today_date || "")}</div></div><span class="badge ${ct.length ? "good" : "muted"}">${nf(ct.length, 0)}</span></div><div class="card-body tight"><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("exit"))}</th><th>${esc(t("paperBook"))}</th><th>${esc(t("symbol"))}</th><th>${esc(t("name"))}</th><th class="tnum">${esc(t("entry"))} → ${esc(t("exit"))}</th><th>${esc(t("reason"))}</th><th class="tnum">%</th><th class="tnum">${esc(t("msPort"))}</th></tr></thead><tbody>${ctRows}</tbody></table></div></div></div>
    </div>
    <div class="section grid2">
      <div class="card"><div class="card-head bordered"><div><div class="card-title">${icon("activity")}${esc(t("paperClosedRecentTitle"))}</div></div><span class="badge muted">${nf(cr.length, 0)}</span></div><div class="card-body tight"><div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("exit"))}</th><th>${esc(t("paperBook"))}</th><th>${esc(t("symbol"))}</th><th>${esc(t("name"))}</th><th class="tnum">${esc(t("entry"))} → ${esc(t("exit"))}</th><th>${esc(t("reason"))}</th><th class="tnum">%</th><th class="tnum">${esc(t("msPort"))}</th></tr></thead><tbody>${crRows}</tbody></table></div></div></div>
      <div class="card"><div class="card-head bordered"><div><div class="card-title">${icon("book")}${esc(t("paperDailyTitle"))}</div><div class="card-sub">${esc(t("paperCurveSub"))}</div></div><span class="badge muted">${daily.length} ${esc(t("daysWord"))}</span></div><div class="card-body tight"><div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("date"))}</th><th class="tnum">${esc(t("paperCash"))}</th><th class="tnum">${esc(t("paperMarketValue"))}</th><th class="tnum">${esc(t("paperEquity"))}</th><th class="tnum">${esc(t("paperRealized"))}</th><th class="tnum">${esc(t("paperUnrealized"))}</th><th class="tnum">${esc(t("paperTotalPnl"))}</th><th class="tnum">${esc(t("paperDailyOpen"))}</th></tr></thead><tbody>${dailyRows}</tbody></table></div></div></div>
    </div>
    <div class="section card"><div class="card-head bordered"><div class="card-title">${icon("shield")}${esc(t("paperRulesTitle"))}</div></div><div class="card-body"><div class="note">${icon("info")}<span>${esc(t("paperRulesText"))}</span></div></div></div>`;
  }

  // ------------------------------------------------------------------ comprehensive trades log tab (#trades)
  function tradesHtml(dv) {
    const tr = dv.tr || {};
    const s = tr.summary || {};
    const prod = s.production || {}, lab = s.lab || {}, grand = s.grand || { all: 0 }, hist = s.historical || {};
    const f = state.tradeLog || { strategy: "all", status: "all", q: "" };
    const all = tr.trades || [];
    const query = String(f.q || "").trim().toLowerCase();
    const list = all.filter(x => {
      if (f.strategy && f.strategy !== "all" && x.strategy !== f.strategy) return false;
      if (f.status && f.status !== "all" && x.status !== f.status) return false;
      if (query && !((String(x.sym || "") + " " + String(x.name || "")).toLowerCase().includes(query))) return false;
      return true;
    });
    const stratBadge = x => {
      const col = { v3_prod: "info", hazim_prod: "amber", r5: "good", r4: "violet", m1: "muted", v3_hist: "amber" }[x.strategy] || "muted";
      const label = state.lang === "ar" ? (x.strategy_label || x.strategy) : (x.strategy_label_en || x.strategy_label || x.strategy);
      return badge(label, col) + (x.strategy === "v3_hist" ? ` ${badge(t("tlogBacktest"), "amber")}` : "") + (x.subbook ? ` <span class="small muted">${esc(x.subbook)}</span>` : "");
    };
    const sumCard = (title, m, ico) => `<div class="card"><div class="card-head bordered"><div><div class="card-title">${icon(ico)}${esc(title)}</div></div><span class="chip-row">${badge(t("tlogOpen") + " " + nf(m.open, 0), "info")}${badge(t("tlogClosed") + " " + nf(m.closed, 0), "muted")}</span></div><div class="card-body"><div class="stat-strip">
      <div class="stat"><div class="stat-label">${esc(t("tlogOpen"))} / ${esc(t("tlogClosed"))}</div><div class="stat-value">${nf(m.open, 0)} / ${nf(m.closed, 0)}</div></div>
      <div class="stat"><div class="stat-label">${esc(t("tlogWr"))}<small class="stat-hint">WR · ${esc(t("tlogWr"))}</small></div><div class="stat-value">${m.closed ? nf(m.win_rate_pct, 2) + "%" : "—"}</div></div>
      <div class="stat"><div class="stat-label">${esc(t("tlogPf"))}<small class="stat-hint">PF · ${esc(t("tlogPf"))}</small></div><div class="stat-value">${m.profit_factor == null ? "—" : nf(m.profit_factor, 3)}</div></div>
      <div class="stat"><div class="stat-label">${esc(t("tlogNet"))}</div><div class="stat-value ${clsOf(m.net_sar)}">${sgn(m.net_sar, 2)}</div></div>
    </div></div></div>`;
    const strategies = tr.strategies || [{ key: "all", label: "الكل", label_en: "All" }];
    const stratBtns = strategies.map(x => `<button class="seg-btn ${f.strategy === x.key ? "active" : ""}" data-act="tlog-strategy" data-filter="${escAttr(x.key)}">${esc(state.lang === "ar" ? (x.label || x.key) : (x.label_en || x.label || x.key))}</button>`).join("");
    const statusBtns = [["all", "tlogStatusAll"], ["open", "tlogOpenStatus"], ["closed", "tlogClosedStatus"]].map(([k, key]) => `<button class="seg-btn ${f.status === k ? "active" : ""}" data-act="tlog-status" data-filter="${k}">${esc(t(key))}</button>`).join("");
    const radarHtml = (rad) => {
      if (!rad) return "";
      const cnt = rad.counts || {};
      const alerts = rad.alerts || [];
      const st = rad.status || (alerts.length ? "alert" : "clear");
      if (st === "no_data") return `<div class="section card event-radar no-data"><div class="card-body"><div class="note">${icon("info")}<span>${esc(t("radarNoData"))}</span></div></div></div>`;
      const kindBadge = a => a.kind === "corporate_action" ? badge(t("radarCorporateAction"), "violet", "clock") : badge(t("radarAnnouncement"), "amber", "alert");
      const tagBadges = a => {
        const arr = [];
        for (const x of (a.open_in || [])) arr.push(badge(`${t("radarForOpen")}: ${x}`, "info"));
        for (const x of (a.planned_in || [])) arr.push(badge(`${t("radarForPlanned")}: ${x}`, "good"));
        return arr.join(" ");
      };
      const body = alerts.length ? `<div class="event-radar-list">${alerts.map(a => `<div class="event-radar-item ${a.kind === "corporate_action" ? "ca" : "ann"}">
          <div class="event-radar-main"><span class="sym">${esc(a.sym || "")}</span> <b>${esc(a.name || "")}</b> ${kindBadge(a)} <span class="mono ltr">${esc(a.date || "")}</span> <span class="small muted">${esc(a.category || "")}${a.event_type && a.event_type !== a.category ? " · " + esc(a.event_type) : ""}</span></div>
          <div class="event-radar-title">${esc(a.title || "")}</div>
          <div class="event-radar-tags">${tagBadges(a)}</div>
        </div>`).join("")}</div>` : `<div class="small muted">${esc(t("radarClear"))}</div>`;
      return `<div class="section card event-radar ${alerts.length ? "has-alert" : "clear"}">
        <div class="card-head bordered"><div><div class="card-title">${icon("shield")}${esc(t("radarTitle"))}</div><div class="card-sub">${esc(t("radarSub"))}</div></div>
        <span class="chip-row">${alerts.length ? badge(`${alerts.length} ${t("radarAlerts")}`, "bad", "alert") : badge(t("radarClear"), "good", "check")}${badge(`${t("radarTracked")}: ${nf(cnt.tracked_symbols, 0)} (${nf(cnt.open_symbols, 0)} ${t("radarOpen")} · ${nf(cnt.planned_symbols, 0)} ${t("radarPlanned")})`, "muted")}${badge(t("radarWindow"), "info", "clock")}<span class="small muted ltr mono">${esc(rad.window?.recent_since || "")} → ${esc(rad.window?.upcoming_until || "")}</span></span></div>
        <div class="card-body">${body}<div class="event-radar-src small muted">${esc(t("radarSource"))}${rad.news_generated_at ? " · " + esc(rad.news_generated_at) : ""}</div></div>
      </div>`;
    };
    const rows = list.length ? list.map(x => {
      const isOpen = x.status === "open";
      const targetTxt = [x.target, x.trigger].filter(v => v !== null && v !== undefined).map(v => nf(v, 2)).join(" / ");
      const exitCell = isOpen ? badge(t("tlogOpenStatus"), "info") : `<span class="mono ltr">${esc(x.exit_date || "")} ${esc(x.exit_time || "")}</span>`;
      const reason = isOpen ? badge(t("tlogOpenStatus"), "info") : badge(x.exit_reason || "—", x.exit_reason === "target" ? "good" : x.exit_reason === "stop" ? "bad" : x.exit_reason === "time" ? "amber" : "violet");
      const rowCls = x.status === "closed" ? (x.pnl > 0 ? "row-profit" : x.pnl < 0 ? "row-loss" : "") : "row-open";
      return `<tr class="${rowCls}">
        <td class="small mono ltr">${esc(x.entry_date || "")}<br><span class="muted">${esc(x.entry_time || "")}</span></td>
        <td class="small mono ltr">${exitCell}</td>
        <td>${stratBadge(x)}</td>
        <td><span class="sym">${esc(x.sym || "")}</span> <span class="small">${esc(x.name || "")}</span></td>
        <td class="tnum">${nf(x.alloc, 2)}</td><td class="tnum">${nf(x.entry, 2)}</td><td class="tnum">${nf(x.stop, 2)}</td>
        <td class="tnum">${targetTxt || "—"}</td><td class="tnum">${isOpen ? "—" : nf(x.exit_price, 2)}</td>
        <td>${reason}</td>
        <td class="tnum ${clsOf(x.net_pct)}">${x.net_pct == null ? "—" : sgn(x.net_pct, 2) + "%"}</td>
        <td class="tnum ${clsOf(x.pnl)}">${x.pnl == null ? "—" : sgn(x.pnl, 2)}</td></tr>`;
    }).join("") : `<tr><td colspan="12"><div class="small muted" style="padding:6px 2px">${esc(t("tlogNoRows"))}</div></td></tr>`;
    return `<div class="section-head"><div><h2 class="section-title">${icon("book")}${esc(t("tlogTitle"))}<span class="en">#TRADES</span></h2><div class="section-sub">${esc(t("tlogSub"))}</div></div><span class="chip-row">${badge(`${nf(list.length, 0)} / ${nf(all.length, 0)}`, "muted")}${badge(tr.generated_at || "—", "info", "clock")}</span></div>
    ${radarHtml(tr.event_radar)}
    <div class="section grid2">
      ${sumCard(t("tlogProd"), prod, "target")}
      ${sumCard(t("tlogLab"), lab, "flask")}
    </div>
    <div class="section">${sumCard(t("tlogGrand"), grand, "award")}</div>
    <div class="section">${sumCard(t("tlogHist"), hist, "layers")}<div class="note mt12">${icon("info")}<span>${esc(t("tlogHistNote"))}</span></div></div>
    <div class="section card trades-filter-card"><div class="card-head bordered"><div><div class="card-title">${icon("search")}${esc(t("tlogTitle"))}</div></div><span class="chip-row">${badge(t("tlogStrategy") + ": " + (state.lang === "ar" ? ((strategies.find(z => z.key === f.strategy) || {}).label || f.strategy) : ((strategies.find(z => z.key === f.strategy) || {}).label_en || f.strategy)), "info")}</span></div><div class="card-body"><div class="trades-toolbar">
      <div class="seg trades-seg">${stratBtns}</div>
      <div class="seg trades-seg">${statusBtns}</div>
      <div class="search-box">${icon("search")}<input id="tlog-q" type="search" placeholder="${escAttr(t("tlogSearch"))}" value="${escAttr(f.q || "")}" autocomplete="off"></div>
    </div></div></div>
    <div class="section card"><div class="card-body tight"><div class="table-wrap tall trades-table-wrap"><table class="data trades-log-table"><thead><tr>
      <th>${esc(t("tlogEntryDate"))}</th><th>${esc(t("tlogExitDate"))}</th><th>${esc(t("tlogStrategy"))}</th><th>${esc(t("tlogSymbol"))}</th>
      <th class="tnum">${esc(t("tlogAlloc"))}</th><th class="tnum">${esc(t("tlogBuy"))}</th><th class="tnum">${esc(t("tlogStop"))}</th><th class="tnum">${esc(t("tlogTarget"))}</th>
      <th class="tnum">${esc(t("tlogExitPx"))}</th><th>${esc(t("tlogReason"))}</th><th class="tnum">${esc(t("tlogNetPct"))}</th><th class="tnum">${esc(t("tlogPnl"))}</th>
    </tr></thead><tbody>${rows}</tbody></table></div></div></div>
    <div class="section card"><div class="card-body"><div class="note">${icon("info")}<span>${esc(t("tlogNote"))}</span></div></div></div>`;
  }

  // ------------------------------------------------------------------ forward tab
  function forwardHtml(dv) {
    const fwd = dv.fwd, oos = dv.lab.oos || [];
    const wd = fwd.sessions || [];
    const cands = fwd.candidates || {};
    const rulesOf = spec => {
      const p = spec?.params || {};
      if (spec?.archetype === "v3_rule_variant") return `<div class="rule-grid"><div class="rule"><div class="rl">min close</div><div class="rv">≥ ${nf(p.min_close, 2)}</div></div><div class="rule"><div class="rl">arms</div><div class="rv">${esc((p.use_arms || []).join(", "))}</div></div><div class="rule"><div class="rl">Thursday</div><div class="rv">${p.exclude_thursday ? "excluded" : "included"}</div></div><div class="rule"><div class="rl">rank</div><div class="rv">${esc(p.rank_mode || "arms_aucj")}</div></div></div>`;
      return `<div class="rule-grid"><div class="rule"><div class="rl">min close</div><div class="rv">≥ ${nf(p.min_close, 2)}</div></div><div class="rule"><div class="rl">min value</div><div class="rv">≥ ${fmtVal(p.min_value)} SAR</div></div><div class="rule"><div class="rl">AucJ max</div><div class="rv">≤ ${nf(p.aucj_max, 2)}%</div></div><div class="rule"><div class="rl">rank by</div><div class="rv">${esc(p.rank_mode || "aucj")}</div></div><div class="rule"><div class="rl">Thursday</div><div class="rv">${p.exclude_thursday ? "excluded" : "included"}</div></div><div class="rule"><div class="rl">max positions</div><div class="rv">${nf(p.max_positions, 0)}</div></div></div>`;
    };
    return `${alertsHtml(dv)}
    <div class="section-head"><div><h2 class="section-title">${icon("rocket")}${esc(t("fwdTitle"))}<span class="en">FORWARD VALIDATION</span></h2><div class="section-sub">${esc(t("fwdSub"))}</div></div><span class="chip-row">${badge(t("fwdStatus") + ": " + (fwd.status || "—"), wd.length ? "good" : "amber")}${badge(t("shadow"), "violet")}${badge(t("notApproved"), "warn")}</span></div>
    <div class="grid-side">
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("clock")}${esc(t("fwdStatus"))}</div><div class="card-sub">${esc(t("fwdSub"))}</div></div><span class="badge ${wd.length ? "good" : "amber"}">${esc(fwd.status || "")}</span></div>
        <div class="card-body">
          <div class="stat-strip mb12">
            <div class="stat"><div class="stat-label">${esc(t("fwdStartAfter"))}</div><div class="stat-value">${esc(fwd.start_after || "2026-12-29")}</div></div>
            <div class="stat"><div class="stat-label">${esc(t("fwdSessions"))}</div><div class="stat-value">${nf(wd.length, 0)}</div></div>
            <div class="stat"><div class="stat-label">${esc(t("fwdCandidates"))}</div><div class="stat-value">${Object.keys(cands).length}</div></div>
            <div class="stat"><div class="stat-label">${esc(t("fwdApproval"))}</div><div class="stat-value neg" style="font-size:12px">${esc(t("notApproved"))}</div></div>
          </div>
          ${wd.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("date"))}</th><th class="tnum">net</th></tr></thead><tbody>${wd.map(x => `<tr><td class="mono">${esc(x)}</td><td class="tnum">${esc(x)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">${icon("clock")}<b>${esc(t("fwdWaitTitle"))}</b>${esc(t("fwdWaitBody"))}</div>`}
          <div class="note violet mt12">${icon("lock")}<span><b>${esc(t("fwdNotApproved"))}</b> — ${esc(t("fwdNotApprovedBody"))}</span></div>
          <div class="flex gap6 wrap mt12"><button class="btn sm" data-act="open-doc" data-doc="forward_validation">${icon("book")}${esc(t("fwdDoc"))}</button>${badge("studies/forward_tracker.py", "muted", "code")}</div>
        </div>
      </div>
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("clock")}${esc(t("fwdLedgerTitle"))}</div><div class="card-sub">${esc(t("fwdSub"))}</div></div></div>
        <div class="card-body">
          <div class="empty"><b>${esc(t("fwdWaitTitle"))}</b>${esc(t("fwdWaitBody"))}</div>
          <hr class="sep">
          <div class="kv">
            <div class="kv-row"><span class="k">${esc(t("fwdStartAfter"))}</span><span class="v">${esc(fwd.start_after || "2026-12-29")}</span></div>
            <div class="kv-row"><span class="k">${esc(t("fwdSessions"))}</span><span class="v">${nf(wd.length, 0)}</span></div>
            <div class="kv-row"><span class="k">${esc(t("fwdStatus"))}</span><span class="v">${esc(fwd.status || "")}</span></div>
            <div class="kv-row"><span class="k">${esc(t("lastSync"))}</span><span class="v">${esc(fwd.ledger_generated || "—")}</span></div>
          </div>
        </div>
      </div>
    </div>
    <div class="section">
      <div class="section-head"><div><h3 class="section-title">${icon("lock")}${esc(t("fwdCandidates"))}<span class="en">FROZEN · PAPER ONLY</span></h3><div class="section-sub">${esc(t("fwdSub"))}</div></div></div>
      <div class="grid2">
        ${Object.entries(cands).map(([rid, c]) => { const ev = oos.find(e => e.run_id === rid); return `<div class="cand-card ${rid === dv.testBest?.run_id ? "champion" : ""}">
          <div class="cand-head"><div><span class="cand-id">${esc(rid)}</span><div class="small muted mt8">${esc(c.role || "")}</div></div><div class="chip-row">${badge(t("shadow"), "violet")}${ev ? badge(`train ${sgn(ev.train?.net, 1)} → OOS ${sgn(ev.test?.net, 1)}`, clsOf(ev.test?.net) === "pos" ? "good" : "muted") : ""}</div></div>
          <div class="mt12">${rulesOf(c.spec)}</div>
          <div class="mt12 small muted">${esc(c.spec?.hypothesis || c.spec?.description || "")}</div>
        </div>`; }).join("")}
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ data tab
  function sessionsTableHtml(dv) {
    const segBadge = s => ({ train: ["violet", t("splitTrain")], purge: ["amber", t("splitPurge")], test: ["info", t("splitTest")], legacy: ["muted", t("splitLegacy")], "pre-split": ["muted", t("splitLegacy")] }[s] || ["muted", s || "—"]);
    const list = dv.sortedSessions.filter(s => state.sessFilter === "all" ? true : state.sessFilter === "complete" ? s.core_complete : state.sessFilter === "legacy" ? !s.core_complete : s.segment === state.sessFilter);
    return `<div class="card">
      <div class="card-head bordered"><div><div class="card-title">${icon("db")}${esc(t("sessionsTitle"))}<span class="hint">${esc(t("sessionsSub"))}</span></div></div><div class="seg">${[["all", "fAll"], ["complete", "complete"], ["legacy", "incomplete"], ["train", "splitTrain"], ["test", "splitTest"]].map(([k, key]) => `<button class="seg-btn ${state.sessFilter === k ? "active" : ""}" data-act="sess-filter" data-filter="${k}">${esc(t(key))}</button>`).join("")}</div></div>
      <div class="card-body tight"><div class="table-wrap tall"><table class="data"><thead><tr><th>${esc(t("date"))}</th><th>${esc(t("splitTrain"))}</th><th>${esc(t("status"))}</th><th class="tnum">${esc(t("rawSymbols"))}</th><th class="tnum">ticks</th><th>${esc(t("span"))}</th><th class="tnum">${esc(t("gaps"))}</th><th class="tnum">MB</th><th class="tnum">V3 ${esc(t("trades"))}</th><th class="tnum">V3 ${esc(t("netSAR"))}</th><th class="tnum">files</th></tr></thead><tbody>
        ${list.map(s => { const [sc, sl] = segBadge(s.segment); const cov = s.first_time ? `${s.first_time} → ${s.last_time}` : "—"; return `<tr class="${s.core_complete ? "" : "dim"}"><td class="mono nowrap">${esc(s.date)} <span class="muted small">${esc(s.weekday || "")}</span></td><td>${badge(sl, sc)}</td><td>${s.core_complete ? badge(t("complete"), "good", "check") : badge(t("incomplete"), "warn", "alert")}</td><td class="tnum">${nf(s.symbols, 0)}</td><td class="tnum">${nf(s.quotes_rows, 0)}</td><td class="small mono ltr">${esc(cov)}</td><td class="tnum">${s.core_complete ? nf(s.gaps_over_90s ?? 0, 0) : "—"}</td><td class="tnum">${nf(s.core_size_mb ?? s.size_mb, 1)}</td><td class="tnum">${s.v3 ? nf(s.v3.trades, 0) : "—"}</td><td class="tnum ${clsOf(s.v3?.pnl_net)}">${s.v3 ? sgn(s.v3.pnl_net, 2) : "—"}</td><td class="tnum">${Object.keys(s.files || {}).length}</td></tr>`; }).join("")}
      </tbody></table></div></div>
    </div>`;
  }
  function dataHtml(dv) {
    const col = dv.col, br = dv.br, sys = dv.sys, mach = sys.machine || {}, ls = dv.ls;
    const tasks = [[t("taskMain"), col.schedule], [t("taskGuard"), col.guard]].filter(x => x[1]);
    const files = ls.core_files || {};
    const totalBytes = Object.values(files).reduce((a, f) => a + (f.bytes || 0), 0) || 1;
    const fileRows = Object.entries(files).map(([name, f]) => `<div class="pick-row"><span class="pick-rank">${icon("db")}</span><div class="pick-main"><div class="pick-name"><b class="ltr">${esc(name)}.parquet</b>${badge(`${nf(f.rows, 0)} rows`, "info")}</div><div class="pick-meta"><span>updated <b>${esc(String(f.mtime || "").slice(11))}</b></span><span>${nf((f.bytes || 0) / 1e6, 2)} MB</span></div><div class="meter"><span style="width:${((f.bytes || 0) / totalBytes * 100).toFixed(1)}%"></span></div></div><div class="pick-price"><div class="p">${nf((f.bytes || 0) / 1e6, 2)}</div><div class="q">MB</div></div></div>`).join("");
    return `${alertsHtml(dv)}
    <div class="section-head"><div><h2 class="section-title">${icon("db")}${esc(t("dataTitle"))}<span class="en">DATA & COLLECTOR</span></h2><div class="section-sub">${esc(t("dataSub"))}</div></div><span class="chip-row">${badge(t("lastSync") + ": " + (col.last_log_time || "—"), "muted")}${badge(col.log_file || "no log yet", col.log_file ? "info" : "muted")}</span></div>
    <div class="grid-side">
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("terminal")}${esc(t("logTitle"))}<span class="hint">${esc(t("logSub"))}</span></div></div><span class="chip-row">${col.status === "RECORDING" ? badge(t("recording"), "good", "activity") : badge(t(dv.col.status === "IDLE" ? "idle" : dv.col.status === "STALE" ? "stale" : "notStarted"), "muted")}${badge(`errors ${nf(col.log_errors || 0)} · warns ${nf(col.log_warns || 0)}`, (col.log_errors || 0) ? "bad" : (col.log_warns || 0) ? "warn" : "good")}</span></div>
        <div class="card-body">${logTerminalHtml(dv, 26)}${col.log_tail?.length ? `<div class="small muted mt8">${esc(col.log_tail.length)} lines buffered · ${esc(col.log_file || "")}</div>` : ""}</div>
      </div>
      <div class="stack">
        <div class="card">
          <div class="card-head bordered"><div><div class="card-title">${icon("activity")}${esc(t("collectorTitle"))}</div><div class="card-sub">${esc(t("collectorSub"))}</div></div></div>
          <div class="card-body"><div class="kv">
            <div class="kv-row"><span class="k">${esc(t("status"))}</span><span class="v">${esc(col.status || "—")}${col.in_session_window ? " · in window" : ""}</span></div>
            <div class="kv-row"><span class="k">${esc(t("nextOpen"))}</span><span class="v">${esc(col.next_open || "live now")}${(col.seconds_to_next_open ?? 0) > 0 ? ` · ${esc(fmtCountdown(Math.max(0, col.seconds_to_next_open - (Date.now() - state.snapshotAt) / 1000)))}` : ""}</span></div>
            <div class="kv-row"><span class="k">${esc(t("session"))} 09:28–15:22</span><span class="v">${esc((col.session_times?.start || "09:28") + " → " + (col.session_times?.stop || "15:22"))}</span></div>
            <div class="kv-row"><span class="k">Lock</span><span class="v">${col.lock?.exists ? "present" : "none"}</span></div>
            <div class="kv-row"><span class="k">${esc(t("first_live"))}</span><span class="v">${esc(col.first_live_session || "—")}</span></div>
          </div>
          ${tasks.length ? `<hr class="sep"><div class="small muted bold mb8">${esc(t("machineTitle"))}</div><div class="kv">${tasks.map(([lab, tk]) => `<div class="kv-row"><span class="k">${esc(lab)}</span><span class="v">${esc(tk?.state || "—")}${tk?.next_run ? " · " + esc(tk.next_run) : ""}</span></div>`).join("")}</div>` : ""}
          </div>
        </div>
        <div class="card">
          <div class="card-head bordered"><div><div class="card-title">${icon("browser")}${esc(t("browserTitle"))}</div><div class="card-sub">${esc(t("browserSub"))}</div></div><span class="chip-row">${br.process_running ? badge(t("running"), "good", "activity") : badge(t("idle"), "muted")}${br.version ? badge(br.version, "info") : ""}</span></div>
          <div class="card-body"><div class="kv">
            <div class="kv-row"><span class="k">engine</span><span class="v">${esc(br.engine || "agent-browser")}</span></div>
            <div class="kv-row"><span class="k">${esc(t("session"))}</span><span class="v">${esc(br.session || "—")} · ${br.headed ? "headed" : "headless"}</span></div>
            <div class="kv-row"><span class="k">URL</span><span class="v" style="font-size:10.5px">${esc(br.url || "—")}</span></div>
            <div class="kv-row"><span class="k">profile</span><span class="v">${esc(br.profile?.path || "—")} · ${nf(br.profile?.files, 0)} files · ${nf(br.profile?.size_mb, 1)} MB</span></div>
            <div class="kv-row"><span class="k">viewport</span><span class="v">${esc(br.viewport || "—")} · min rows ${esc(br.min_rows ?? "—")}</span></div>
            <div class="kv-row"><span class="k">process</span><span class="v">${br.process ? `pid ${br.process.id} · ${nf(br.process.mem_mb, 1)} MB · since ${esc(br.process.started || "—")}` : "not running"}</span></div>
          </div></div>
        </div>
      </div>
    </div>
    <div class="section grid-side">
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("chart")}${esc(t("sessionActivityTitle"))}</div><div class="card-sub">${esc(t("sessionActivitySub"))}</div></div></div>
        <div class="card-body"><div class="chart-wrap">${CH.sessionActivity(dv.sortedSessions.slice().reverse(), { w: 900, h: 170 })}</div></div>
      </div>
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("file")}${esc(t("filesTitle"))}<span class="hint">${esc(t("filesSub"))}</span></div></div><span class="badge info">${esc(ls.date || "")}</span></div>
        <div class="card-body">${fileRows || `<div class="empty">${esc(t("noData"))}</div>`}
          <div class="note mt12">${icon("info")}<span>${esc(ls.coverage?.first_time || "—")} → ${esc(ls.coverage?.last_time || "—")} · ${nf(ls.symbols?.quotes_symbols ?? ls.symbols?.eligible, 0)} raw symbols · ${nf(ls.coverage?.gaps_over_90s ?? 0, 0)} gaps &gt; 90s · legacy extras ignored (old engine).</span></div>
        </div>
      </div>
    </div>
    <div class="section">${sessionsTableHtml(dv)}</div>`;
  }

  // ------------------------------------------------------------------ system tab
  function systemHtml(dv) {
    const tests = dv.tests || {}, checks = tests.checks || [], chk = tests.checks || [];
    const passed = tests.passed || 0, total = tests.total || 0, pct = total ? Math.round((passed / total) * 100) : 0;
    const groups = {};
    chk.forEach(c => { (groups[c.group] = groups[c.group] || []).push(c); });
    const mach = dv.sys.machine || {}, power = mach.power || {};
    const tasks = [[t("taskMain"), dv.col.schedule], [t("taskGuard"), dv.col.guard]].filter(x => x[1]);
    const runs = state.ghRuns || [];
    const runBadge = r => { const c = r.conclusion || r.status || ""; const cls = c === "success" ? "good" : c === "failure" ? "bad" : c === "in_progress" || c === "queued" ? "info" : "muted"; return badge(c || "—", cls); };
    const sleepTxt = v => v == null ? "—" : (v === 0 ? t("disabled") : `${nf(v, 1)} ${t("minutes")}`);
    const ghUrl = state.user && CFG.publicRepo ? `https://github.com/${CFG.publicRepo}` : (CFG.publicRepo ? `https://github.com/${CFG.publicRepo}` : null);
    return `${alertsHtml(dv)}
    <div class="section-head"><div><h2 class="section-title">${icon("cpu")}${esc(t("sysTitle"))}<span class="en">SYSTEM & TESTS</span></h2><div class="section-sub">${esc(t("sysSub"))}</div></div><span class="chip-row">${badge(`tests ${passed}/${total}`, (tests.failed || 0) ? "bad" : "good", "check")}${badge(state.localMode ? t("localModeShort") : (state.user ? "@" + state.user.login : t("privateData")), "info", "lock")}</span></div>
    <div class="grid-side">
      <div class="card">
        <div class="card-head bordered"><div><div class="card-title">${icon("shield")}${esc(t("checksTitle"))}<span class="hint">${esc(t("checksSub", { p: passed, w: tests.warnings || 0, f: tests.failed || 0 }))}</span></div></div><div class="checks-summary"><div class="ring ${(tests.failed || 0) ? "bad" : (tests.warnings || 0) ? "warn" : ""}" style="--p:${pct}"><span>${pct}%</span></div></div></div>
        <div class="card-body tight">
          ${Object.entries(groups).map(([g, list]) => `<div class="small muted bold mt8 mb8" style="text-transform:uppercase;letter-spacing:.06em">${esc(g)}</div><div class="table-wrap mb12"><table class="data"><tbody>${list.map(c => `<tr><td style="width:26px">${c.status === "pass" ? `<span class="pos">${icon("check")}</span>` : c.status === "warn" ? `<span class="warn-c">${icon("alert")}</span>` : `<span class="neg">${icon("alert")}</span>`}</td><td><div class="small" style="font-weight:600">${esc(c.name)}</div><div class="small muted">${esc(c.detail || "")}</div></td><td class="tnum small muted">${nf(c.ms, 1)} ms</td></tr>`).join("")}</tbody></table></div>`).join("")}
        </div>
      </div>
      <div class="stack">
        <div class="card">
          <div class="card-head bordered"><div><div class="card-title">${icon("github")}${esc(t("ghTitle"))}<span class="hint">${esc(t("ghSub"))}</span></div></div><div class="chip-row">${CFG.publicRepo ? `<a class="btn sm" href="https://github.com/${escAttr(CFG.publicRepo)}" target="_blank" rel="noopener">${icon("github")}${esc(t("ghRepo"))}</a><a class="btn sm" href="https://github.com/${escAttr(CFG.publicRepo)}/actions" target="_blank" rel="noopener">${icon("activity")}${esc(t("ghActions"))}</a>` : badge(t("ghNotConfigured"), "muted")}</div></div>
          <div class="card-body">
            ${state.ghCommit ? `<div class="kv mb12"><div class="kv-row"><span class="k">${esc(t("ghCommit"))}</span><span class="v"><a href="${escAttr(state.ghCommit.url || "#")}" target="_blank" rel="noopener">${esc(state.ghCommit.sha)}</a> · ${esc(String(state.ghCommit.date || "").slice(0, 16))}</span></div><div class="kv-row"><span class="k">message</span><span class="v" style="max-width:340px;white-space:normal">${esc(state.ghCommit.message || "")}</span></div></div>` : ""}
            ${runs.length ? `<div class="table-wrap mid"><table class="data"><thead><tr><th>${esc(t("ghWorkflow"))}</th><th>${esc(t("ghEvent"))}</th><th>${esc(t("ghConclusion"))}</th><th class="tnum">${esc(t("ghWhen"))}</th><th></th></tr></thead><tbody>${runs.map(r => `<tr><td><div class="small" style="font-weight:600">${esc(r.name || "")}</div><div class="small muted">${esc(r.title || "")} ${r.run_number ? "#" + r.run_number : ""}</div></td><td class="small">${esc(r.event || "")}</td><td>${runBadge(r)}</td><td class="tnum small">${esc(String(r.created_at || "").slice(5, 16).replace("T", " "))}</td><td><a href="${escAttr(r.html_url || "#")}" target="_blank" rel="noopener" title="${esc(t("ghOpen"))}">${icon("external")}</a></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">${icon("github")}<b>${state.localMode ? t("ghNotConfigured") : t("ghNoRuns")}</b>${state.ghError ? esc(state.ghError) : ""}</div>`}
            <div class="kv mt12">
              <div class="kv-row"><span class="k">data repo</span><span class="v">${esc(CFG.dataRepo || "— (local mode)")}</span></div>
              <div class="kv-row"><span class="k">pages</span><span class="v">${esc(CFG.pagesUrl || "—")}</span></div>
              <div class="kv-row"><span class="k">snapshot generated</span><span class="v">${esc(dv.d.meta?.generated_at || "—")} · ${nf(JSON.stringify(state.snapshot || {}).length / 1024, 0)} KB</span></div>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-head bordered"><div><div class="card-title">${icon("cpu")}${esc(t("machineTitle"))}</div><div class="card-sub">${esc(t("machineSub"))}</div></div></div>
          <div class="card-body"><div class="kv">
            <div class="kv-row"><span class="k">OS</span><span class="v">${esc(mach.os || "—")} ${esc(mach.version || "")}</span></div>
            <div class="kv-row"><span class="k">CPU / RAM</span><span class="v">${esc(mach.cpu_count ?? "—")} cores · ${nf(mach.ram_total_gb, 1)} GB (${nf(mach.ram_free_gb, 1)} free)</span></div>
            <div class="kv-row"><span class="k">disk C:</span><span class="v">${nf(mach.disk_free_gb, 1)} GB free / ${nf(mach.disk_total_gb, 1)} GB</span></div>
            <div class="kv-row"><span class="k">booted</span><span class="v">${esc(mach.last_boot || "—")}</span></div>
            <div class="kv-row"><span class="k">${esc(t("powerSleep"))}</span><span class="v">${esc(sleepTxt(power.sleep_ac_minutes))} / ${esc(sleepTxt(power.sleep_dc_minutes))}</span></div>
            <div class="kv-row"><span class="k">${esc(t("powerHib"))}</span><span class="v">${esc(sleepTxt(power.hibernate_ac_minutes))} / ${esc(sleepTxt(power.hibernate_dc_minutes))}</span></div>
            <div class="kv-row"><span class="k">python / tz</span><span class="v">${esc(mach.python || "—")} · ${esc(mach.timezone || "—")}</span></div>
          </div>
          ${tasks.length ? `<hr class="sep"><div class="table-wrap"><table class="data"><thead><tr><th>${esc(t("taskMain"))}</th><th>${esc(t("taskState"))}</th><th>${esc(t("taskNext"))}</th><th>${esc(t("taskLast"))}</th></tr></thead><tbody>${tasks.map(([lab, tk]) => `<tr><td class="small">${esc(lab)}</td><td>${badge(tk?.state || "—", tk?.state === "Ready" ? "good" : "warn")}</td><td class="tnum small">${esc(tk?.next_run || "—")}</td><td class="tnum small">${esc(tk?.last_run || "—")}</td></tr>`).join("")}</tbody></table></div>` : ""}
          </div>
        </div>
      </div>
    </div>
    <div class="section card">
      <div class="card-head bordered"><div><div class="card-title">${icon("lock")}${esc(t("privacyTitle"))}<span class="hint">${esc(t("privacySub"))}</span></div></div><div class="chip-row">${!state.localMode ? `<button class="btn sm danger" data-act="logout">${icon("logout")}${esc(t("signoutBtn"))}</button><a class="btn sm" href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">${icon("external")}${esc(t("revoke"))}</a>` : badge(t("localModeShort"), "violet")}</div></div>
      <div class="card-body"><div class="pri-list">${["p1", "p2", "p3", "p4"].map(k => `<div class="pri-item">${icon("shield")}<span>${esc(t(k))}</span></div>`).join("")}</div></div>
    </div>`;
  }

  // ------------------------------------------------------------------ login view
  function loginHtml() {
    const repo = CFG.dataRepo || "OWNER/quant-tracker-data";
    const link = CFG.tokenUrl || "https://github.com/settings/personal-access-tokens/new";
    const err = state.authError;
    const step3 = t("step3", { repo: `<code>${esc(repo)}</code>` });
    const features = [["browser", "f1t", "f1s"], ["eye", "f2t", "f2s"], ["flask", "f3t", "f3s"], ["lock", "f4t", "f4s"]];
    const flow = [["browser", "agent-browser"], ["eye", "read"], ["db", "parquet"], ["target", "V3"], ["send", "telegram"], ["shield", "exits"], ["flask", "lab"], ["rocket", "forward"]];
    return `<div class="login">
      <div class="login-top"><div class="brand"><div class="brand-mark">${icon("bolt")}</div><div class="brand-text"><span class="brand-name">Quant Command Center</span><span class="brand-sub">${esc(t("brandSub"))}</span></div></div><div class="top-actions"><span class="clock-pill" style="display:inline-flex"><span class="live-dot idle"></span><span>${riyadhNow().slice(11)}</span></span><button class="icon-btn lang-btn" data-act="lang">${state.lang === "ar" ? "EN" : "ع"}</button></div></div>
      <div class="login-grid">
        <div class="login-hero">
          <h1>${esc(t("loginTitle"))}<br><span>${esc(t("loginTitle2"))}</span></h1>
          <p class="lead">${esc(t("loginLead"))}</p>
          <div class="login-features">${features.map(([ic, kt, ks]) => `<div class="login-feature">${icon(ic)}<div><b>${esc(t(kt))}</b><small>${esc(t(ks))}</small></div></div>`).join("")}</div>
          <div class="login-mini-flow">${flow.map(([ic, l], i) => `<span class="mini-node">${icon(ic)}${esc(l)}</span>${i < flow.length - 1 ? `<span class="arr">${icon("chev")}</span>` : ""}`).join("")}</div>
        </div>
        <div class="card auth-card">
          <h2>${icon("github")}${esc(t("loginCardTitle"))}</h2>
          <p class="sub">${esc(t("loginCardSub"))}</p>
          <a class="btn gh block" href="${escAttr(link)}" target="_blank" rel="noopener">${icon("key")}${esc(t("openTokenLink"))}</a>
          <div class="auth-steps">
            <div class="auth-step"><span class="n"></span><span>${t("step1")}</span></div>
            <div class="auth-step"><span class="n"></span><span>${t("step2")}</span></div>
            <div class="auth-step"><span class="n"></span><span>${step3}</span></div>
            <div class="auth-step"><span class="n"></span><span>${t("step4")}</span></div>
          </div>
          <textarea class="token-input" id="token-input" placeholder="${esc(t("tokenPlaceholder"))}" spellcheck="false" autocomplete="off"></textarea>
          <div class="check-line"><input type="checkbox" id="remember-me" checked><label for="remember-me">${esc(t("remember"))}</label></div>
          <button class="btn primary block mt12" data-act="signin" ${state.authBusy ? "disabled" : ""}>${icon("github")}${esc(state.authBusy ? t("signingIn") : t("signInBtn"))}</button>
          ${err ? `<div class="auth-err">${icon("alert")}<span>${esc(t(err))}</span></div>` : ""}
          ${state.localMode ? `<button class="demo-link" data-act="local-demo">${esc(t("demoLink"))}</button>` : ""}
          <div class="login-foot">${esc(t("loginFoot"))}</div>
        </div>
      </div>
      <div class="login-foot ltr">${esc(CFG.publicRepo || "quant-tracker")} · ${esc(state.localMode ? "local mode" : "private data repo")} · ${esc(t("footerNote"))}</div>
    </div>`;
  }

  // ------------------------------------------------------------------ docs modal
  function openDoc(id) {
    const lab = state.snapshot?.lab || {};
    const msDocs = state.snapshot?.metastock?.docs || [];
    let dc = (lab.docs || []).concat(msDocs).find(x => x.id === id);
    if (!dc && id === "forward_validation" && state.snapshot?.forward?.markdown) dc = { title: "Forward validation ledger", name: "forward_validation.md", content: state.snapshot.forward.markdown };
    if (!dc) { toast(t("noData"), "bad"); return; }
    state.modalTitle = dc.title || dc.name || id;
    state.modalHtml = `<div class="md">${mdToHtml(dc.content || "")}</div>`;
    state.modalDoc = id;
    renderModal();
  }
  function renderModal() {
    const root = $("#modal-root");
    if (!state.modalDoc) { root.innerHTML = ""; return; }
    root.innerHTML = `<div class="modal-backdrop" data-act="modal-close-bg"><div class="modal" role="dialog" aria-modal="true"><div class="modal-head"><div class="modal-title">${icon("book")}<span>${esc(state.modalTitle || "")}</span></div><button class="icon-btn" data-act="modal-close" title="${esc(t("close"))}">${icon("x")}</button></div><div class="modal-body">${state.modalHtml || ""}</div></div></div>`;
    document.body.style.overflow = "hidden";
  }
  function closeModal() { state.modalDoc = null; $("#modal-root").innerHTML = ""; document.body.style.overflow = ""; }

  // ------------------------------------------------------------------ redesigned UX: command / paper summary / research accordions
  function todayPlanBigHtml(dv) {
    const picks = dv.picks || [], haz = (dv.haz || {}).candidates || [];
    const open = ((dv.tr || {}).trades || []).filter(x => x.status === "open" && (x.group === "production" || x.group === "lab"));
    const v3Rows = picks.length ? picks.map(p => `<div class="today-pick">
        <div class="today-pick-head"><span class="sym">${esc(p.sym)}</span><b>${esc(p.name || "")}</b><span class="chip-row">${armBadges(p.arms || [])}</span></div>
        <div class="today-pick-stats"><span>${esc(t("todayEntry"))}: <b class="ltr mono">${nf(p.entry, 2)}</b></span><span>${esc(t("tlogAlloc"))}: <b class="ltr mono">${nf(p.alloc, 0)}</b></span><span>${esc(t("qty"))}: <b class="ltr mono">${nf(p.qty, 0)}</b></span><span>${esc(t("todayStop"))}: <b class="ltr mono">${nf(p.stop_initial, 2)}</b></span><span>${esc(t("todayTargetPx"))}: <b class="ltr mono">${nf(p.trigger, 2)}</b></span></div>
      </div>`).join("") : `<div class="empty"><b>${esc(t("todayNoPicks"))}</b></div>`;
    const hazRows = haz.length ? haz.map(c => `<div class="today-trap">
        <div class="today-trap-main"><span class="sym">${esc(c.sym)}</span><b>${esc(c.name || "")}</b>${c.inst ? badge(t("hazimInst"), "violet") : badge(t("hazimCut"), "amber")}</div>
        <div class="today-trap-stats"><span>${esc(t("hazimYc"))}: <b class="ltr mono">${nf(c.yc, 2)}</b></span><span>${esc(t("hazimCut"))}: <b class="neg ltr mono">${sgn(c.auc_drop, 2)}%</b></span><span>${esc(t("hazimTrap"))}: <b class="ltr mono">${nf(c.trap, 2)}</b></span></div>
      </div>`).join("") : `<div class="empty"><b>${esc(t("todayNoPicks"))}</b></div>`;
    const openRows = open.length ? open.map(x => `<div class="open-big-card">
        <div class="open-big-head"><span class="sym">${esc(x.sym || "")}</span><b>${esc(x.name || "")}</b>${badge(state.lang === "ar" ? (x.strategy_label || x.strategy) : (x.strategy_label_en || x.strategy_label || x.strategy), x.group === "production" ? "good" : "violet")}</div>
        <div class="open-big-stats"><div><small>${esc(t("todayEntry"))}</small><b class="ltr mono">${nf(x.entry, 2)}</b></div><div><small>${esc(t("todayStop"))}</small><b class="ltr mono">${nf(x.stop, 2)}</b></div><div><small>${esc(t("todayTargetPx"))}</small><b class="ltr mono">${[x.target, x.trigger].filter(v => v != null).map(v => nf(v, 2)).join(" / ") || "—"}</b></div><div><small>${esc(t("todayUnrealized"))}</small><b class="${clsOf(x.pnl)} ltr mono">${x.pnl == null ? "—" : sgn(x.pnl, 2)}</b></div></div>
      </div>`).join("") : `<div class="empty"><b>${esc(t("todayNoOpen"))}</b></div>`;
    return `<div class="today-grid">
      <div class="card today-card today-v3"><div class="card-head bordered"><div><div class="card-title">${icon("target")}${esc(t("todayV3Title"))}</div><div class="card-sub">${esc(t("todayV3Sub"))}</div></div>${badge(dv.v3.planned_for_next_session?.session_date || "—", "info")}</div><div class="card-body">${v3Rows}</div></div>
      <div class="card today-card today-hazim"><div class="card-head bordered"><div><div class="card-title">${icon("shield")}${esc(t("todayHazimTitle"))}</div><div class="card-sub">${esc(t("todayHazimSub"))}</div></div>${badge(haz.length + " " + t("hazimTraps"), "amber")}</div><div class="card-body">${hazRows}</div></div>
    </div>
    <div class="section"><div class="section-head"><div><h3 class="section-title">${icon("shield")}${esc(t("todayOpenTitle"))}<span class="en">OPEN NOW</span></h3><div class="section-sub">${esc(t("todayOpenSub"))}</div></div>${badge(t("tlogOpen") + " " + open.length, open.length ? "good" : "muted")}</div><div class="open-big-grid">${openRows}</div></div>`;
  }
  function executionMonitorHtml(dv) {
    const ex = dv.ex || {}, ses = ex.session || {}, safe = ex.safety || {}, tw = safe.test_wallet || {};
    const q = ex.queue || {}, nr = ex.news_radar || {};
    const st = ses.status || "UNKNOWN";
    const needsLogin = !!(ses.needs_login || st === "LOGIN_REQUIRED" || ses.alert_active);
    const statusTxt = needsLogin ? t("execMonLoginReq") : (st === "ALIVE" ? t("execMonAlive") : (st === "UNKNOWN" ? t("execMonUnknown") : st));
    const statusCls = needsLogin ? "bad" : (st === "ALIVE" ? "good" : "warn");
    const modeTxt = safe.mode === "LIVE 700" ? t("execMonLive700") : t("execMonDryRun");
    const modeCls = safe.mode === "LIVE 700" ? "bad" : "info";
    const slotsUsed = Number(tw.slots_used || 0), maxSlots = Number(tw.max_slots || 3);
    const reserved = Number(tw.reserved_sar || 0), remaining = tw.remaining_sar != null ? Number(tw.remaining_sar) : Math.max(0, 700 - reserved);
    const bp = ses.buying_power_sar;
    const bpTxt = bp == null ? "—" : (nf(bp, 2) + " SAR");
    const lastBeat = ses.last_heartbeat_ts || (ses.last_heartbeat || {}).ts || "—";
    const orders = (q.orders || []).slice(0, 12);
    const blocks = (nr.blocks || []).slice(0, 12);
    const warnings = (nr.soft_warnings || []).slice(0, 8);
    const orderRows = orders.length ? orders.map(o => {
      const d = o.detail || {};
      const reasons = (o.reject_reasons || d.reject_reasons || []).join(", ");
      const det = [reasons, d.price != null ? ("px " + nf(d.price, 2)) : "", d.quantity != null ? ("qty " + nf(d.quantity, 0)) : "", o.titles && o.titles.length ? o.titles[0] : ""].filter(Boolean).join(" · ");
      const cls = /BLOCKED|REJECT|FAILED|WAIT/i.test(String(o.status || "")) ? "amber" : (/FILL|SUBMIT|DRY_RUN_STOPPED/i.test(String(o.status || "")) ? "good" : "info");
      const wis = (o.wisdom_summary && typeof o.wisdom_summary === "object") ? o.wisdom_summary : {};
      const wScore = o.wisdom_score != null ? o.wisdom_score : wis.score;
      return `<tr><td class="small mono ltr nowrap">${esc(String(o.updated_at || "").slice(0, 19))}</td><td class="small">${esc(o.strategy || "—")}</td><td><span class="sym">${esc(o.symbol || "—")}</span> <span class="small">${esc(o.name || "")}</span></td><td>${badge(o.status || "—", cls)}</td><td class="small">${esc(det || o.stage || "—")}</td><td class="small"><b class="mono ltr">${wScore == null ? "—" : (nf(wScore, 0) + "/100")}</b>${(wis.reasons || []).length ? `<div class="small muted">${esc((wis.reasons || [])[0])}</div>` : ""}</td></tr>`;
    }).join("") : `<tr><td colspan="6"><div class="small muted" style="padding:6px 2px">${esc(t("execMonQueueEmpty"))}</div></td></tr>`;
    const blockRows = blocks.length ? blocks.map(b => `<tr><td class="small mono ltr nowrap">${esc(String(b.ts || "").slice(0, 19))}</td><td><span class="sym">${esc(b.symbol || "—")}</span> <span class="small">${esc(b.name || "")}</span></td><td class="small">${esc((b.titles || [])[0] || b.title || "—")}</td><td>${badge(t("execMonDecision") + ": " + (b.status || "BLOCKED_NEWS_RADAR"), "bad")}</td></tr>`).join("") : `<tr><td colspan="4"><div class="small muted" style="padding:6px 2px">${esc(t("execMonBlocksEmpty"))}</div></td></tr>`;
    const warnList = warnings.length ? warnings.map(w => `<div class="exec-monitor-warn"><span class="sym">${esc(w.symbol || "—")}</span> <span class="small">${esc(w.name || "")}</span> ${badge(t("execMonSoft"), "amber")} <span class="small muted">${esc((w.titles || [])[0] || "—")}</span></div>`).join("") : `<div class="small muted">${esc(t("execMonWarningsEmpty"))}</div>`;
    const noData = !ex.available && !orders.length && !blocks.length && !ses.last_heartbeat_ts;
    return `<div class="section card exec-monitor-card">
      <div class="card-head bordered"><div><div class="card-title">${icon("browser")}${esc(t("execMonTitle"))}</div><div class="card-sub">${esc(t("execMonSub"))}</div></div><span class="chip-row">${badge(modeTxt, modeCls, "lock")}${badge(statusTxt, statusCls, needsLogin ? "alert" : "check")}${badge(`${slotsUsed} / ${maxSlots} ${t("execMonSlotsUnit")}`, slotsUsed >= maxSlots ? "amber" : "info")}</span></div>
      <div class="card-body">
        ${noData ? `<div class="empty">${esc(t("execMonNoData"))}</div>` : `
        <div class="exec-monitor-grid">
          <div class="exec-monitor-panel">
            <div class="exec-monitor-title">${icon("activity")}${esc(t("execMonSession"))}</div>
            <div class="stat-strip">
              <div class="stat"><div class="stat-label">${esc(t("execMonSessionStatus"))}</div><div class="stat-value">${badge(statusTxt, statusCls, needsLogin ? "alert" : "check")}</div></div>
              <div class="stat"><div class="stat-label">${esc(t("execMonLastBeat"))}</div><div class="stat-value small mono ltr">${esc(lastBeat)}</div></div>
              <div class="stat"><div class="stat-label">${esc(t("execMonBuyingPower"))}</div><div class="stat-value">${esc(bpTxt)}</div></div>
            </div>
            ${needsLogin ? `<div class="note bad exec-monitor-alert">${icon("alert")}<span>${esc(t("execMonAlert"))}: ${esc(ses.alert_message || "LOGIN_REQUIRED — OTP required")}</span></div>` : (ses.last_heartbeat_ts ? "" : `<div class="note warn">${icon("clock")}<span>${esc(t("execMonNoBeat"))}</span></div>`)}
          </div>
          <div class="exec-monitor-panel">
            <div class="exec-monitor-title">${icon("shield")}${esc(t("execMonSafety"))}</div>
            <div class="stat-strip">
              <div class="stat"><div class="stat-label">${esc(t("execMonMode"))}</div><div class="stat-value">${badge(modeTxt, modeCls, "lock")}</div></div>
              <div class="stat"><div class="stat-label">${esc(t("execMonSlots"))}</div><div class="stat-value">${nf(slotsUsed, 0)} <small>/ ${nf(maxSlots, 0)} · ${esc(t("execMonSlotsUnit"))}</small></div></div>
              <div class="stat"><div class="stat-label">${esc(t("execMonReserved"))}</div><div class="stat-value">${nf(reserved, 2)} <small>SAR</small></div></div>
              <div class="stat"><div class="stat-label">${esc(t("execMonRemaining"))}</div><div class="stat-value">${nf(remaining, 2)} <small>SAR</small></div></div>
              <div class="stat"><div class="stat-label">${esc(t("execMonAutoConfirm"))}</div><div class="stat-value small">${esc(safe.live_auto_click_confirm ? t("execMonOn") : t("execMonOff"))}</div></div>
            </div>
          </div>
        </div>
        <div class="exec-monitor-title mt12">${icon("layers")}${esc(t("execMonFifo"))} ${badge(t("execMonCount") + ": " + nf(q.fifo_count || 0, 0), "muted")} ${badge(t("execMonBlocksTitle") + ": " + nf(nr.blocks_count || 0, 0), (nr.blocks_count || 0) ? "bad" : "good")}</div>
        <div class="grid2 mt12">
          <div><div class="card-title mb8">${icon("terminal")}${esc(t("execMonQueueTitle"))}</div>
            <div class="table-wrap mid"><table class="data exec-monitor-table"><thead><tr><th>${esc(t("execMonTime"))}</th><th>${esc(t("execMonStrategy"))}</th><th>${esc(t("execMonSymbol"))}</th><th>${esc(t("execMonDecision"))}</th><th>${esc(t("execMonDetail"))}</th><th>${esc(t("execMonWisdom"))}</th></tr></thead><tbody>${orderRows}</tbody></table></div></div>
          <div><div class="card-title mb8">${icon("alert")}${esc(t("execMonBlocksTitle"))}</div>
            <div class="table-wrap mid"><table class="data exec-monitor-table"><thead><tr><th>${esc(t("execMonTime"))}</th><th>${esc(t("execMonSymbol"))}</th><th>${esc(t("execMonTitleNews"))}</th><th>${esc(t("execMonDecision"))}</th></tr></thead><tbody>${blockRows}</tbody></table></div>
            <div class="card-title mb8 mt12">${icon("info")}${esc(t("execMonWarningsTitle"))}</div>${warnList}
          </div>
        </div>
        ${(() => { const lw = (ex.wisdom && typeof ex.wisdom === "object") ? ex.wisdom : null; if (!lw) return `<div class="small muted mt12">${esc(t("execMonWisdomNone"))}</div>`; return `<div class="exec-monitor-wisdom"><div class="exec-monitor-wisdom-head">${icon("bolt")}${esc(t("execMonWisdomBreak"))} — <span class="mono ltr">${nf(lw.score, 0)}/100</span> <span class="small muted">(${esc(lw.strategy || "")} ${esc(lw.symbol || "")})</span></div><div class="exec-monitor-wisdom-chips">${(lw.reasons || []).map(r => badge(r, "amber")).join("") || badge(t("execMonWisdomNone"), "muted")}</div></div>`; })()}
        <div class="small muted mt12">${esc(t("execMonFilesNote"))}</div>`}
      </div>
    </div>`;
  }
  function commandHtml(dv) {
    return `<div class="section-head"><div><h2 class="section-title">${icon("activity")}${esc(t("nav_command"))}<span class="en">COMMAND ROOM</span></h2><div class="section-sub">${esc(t("todayPlanSub"))}</div></div><span class="chip-row">${badge((dv.v3.planned_for_next_session?.session_date || dv.haz.next_session || "—"), "info", "clock")}${badge(t("shadow"), "violet")}</span></div>
      ${todayPlanBigHtml(dv)}
      ${executionMonitorHtml(dv)}
      ${overviewHtml(dv)}`;
  }
  function paperSummaryHtml(dv) {
    const p = dv.pr || {}, r5 = p.r5_gap || {}, r5f = r5.forward_test || {}, r4 = p.r4_axis4 || {}, r4c = r4.counts || {};
    const m1sec = (dv.prod || {}).m1_paper || {}, m1 = m1sec.metrics || {};
    const rf = Number(r5f.live_sessions) || 0, rt = Number(r5f.target_sessions) || 10, rp = Math.max(0, Math.min(100, Number(r5f.progress_pct) || 0));
    const r4used = Math.max(0, Math.min(100, (10000 - Number(r4.idle_cash || 0)) / 100));
    const m1s = Number(m1sec.sessions_evaluated) || 0, m1t = Number(m1sec.target_sessions) || 10, mp = Math.max(0, Math.min(100, m1s / m1t * 100));
    const card = (cls, ico, title, value, sub, pct, barLabel, foot) => `<div class="sleeve-card ${cls}">
      <div class="sleeve-head"><span class="sleeve-ico">${icon(ico)}</span><div><div class="sleeve-title">${esc(title)}</div><div class="sleeve-sub">${esc(sub)}</div></div>${badge("PAPER", "violet", "lock")}</div>
      <div class="sleeve-value">${value}</div>
      <div class="sleeve-progress"><div class="sleeve-progress-top"><span>${esc(barLabel)}</span><b class="ltr mono">${Math.round(pct)}%</b></div><div class="sleeve-meter"><span style="width:${pct}%"></span></div></div>
      <div class="sleeve-foot">${foot}</div>
    </div>`;
    return `<div class="section"><div class="section-head"><div><h2 class="section-title">${icon("award")}${esc(t("paperSummaryTitle"))}<span class="en">PAPER SLEEVES</span></h2><div class="section-sub">${esc(t("paperSummarySub"))}</div></div></div>
      <div class="sleeve-grid">
        ${card("r5", "award", t("paperR5Title"), `<span class="${clsOf(r5.total_pnl)}">${sgn(r5.total_pnl, 2)}</span> <small>SAR</small>`, `${esc(t("paperSessions"))}: ${rf}/${rt}`, rp, `${t("execR5Fwd")} · ${rf}/${rt}`, `<span>${esc(t("paperOpenPositions"))}: <b>${nf((r5.counts || {}).open, 0)}</b></span><span>${esc(t("paperClosedTrades"))}: <b>${nf((r5.counts || {}).closed, 0)}</b></span>`)}
        ${card("r4", "layers", t("paperR4Title"), `<span class="${clsOf(r4.total_pnl)}">${sgn(r4.total_pnl, 2)}</span> <small>SAR</small>`, `R4_Axis4 · ${esc(t("r4Equity"))}: ${nf(r4.equity, 2)}`, r4used, `${t("paperProgress")} · ${t("paperOpenPositions")}: ${nf(r4c.open, 0)}`, `<span>${esc(t("paperOpenPositions"))}: <b>${nf(r4c.open, 0)}</b></span><span>${esc(t("paperClosedTrades"))}: <b>${nf(r4c.closed, 0)}</b></span>`)}
        ${card("m1", "flask", t("paperM1Title"), `<span class="${clsOf(m1.total_net_sar)}">${sgn(m1.total_net_sar, 2)}</span> <small>SAR</small>`, `${esc(t("paperSessions"))}: ${m1s}/${m1t}`, mp, `${t("execM1")} · ${m1s}/${m1t}`, `<span>${esc(t("paperOpenPositions"))}: <b>${nf(m1.open_positions, 0)}</b></span><span>${esc(t("paperClosedTrades"))}: <b>${nf(m1.trades, 0)}</b></span>`)}
      </div></div>`;
  }
  function accHtml(id, title, sub, ico, content) {
    const open = !!state.accordion[id];
    return `<div class="acc ${open ? "open" : ""}"><button class="acc-head" data-act="acc-toggle" data-acc="${id}"><span class="acc-ico">${icon(ico)}</span><span class="acc-txt"><b>${esc(title)}</b><small>${esc(sub)}</small></span>${badge(open ? t("accCollapse") : t("accExpand"), open ? "info" : "muted")}<span class="acc-chev">${icon("chev")}</span></button><div class="acc-body">${content}</div></div>`;
  }
  function researchHtml(dv) {
    return `${alertsHtml(dv)}<div class="section-head"><div><h2 class="section-title">${icon("flask")}${esc(t("resTitle"))}<span class="en">RESEARCH & SYSTEM</span></h2><div class="section-sub">${esc(t("resSub"))}</div></div><span class="chip-row">${badge((dv.tests.passed || 0) + "/" + (dv.tests.total || 0) + " ✓", (dv.tests.failed || 0) === 0 ? "good" : "bad", "check")}${badge(dv.d.meta?.generated_at || "—", "info", "clock")}</span></div>
      <div class="acc-stack">
        ${accHtml("prod", t("resProd"), t("resProdSub"), "target", productionHtml(dv))}
        ${accHtml("meta", t("resMeta"), t("resMetaSub"), "layers", metaHtml(dv))}
        ${accHtml("lab", t("resLab"), t("resLabSub"), "flask", labHtml(dv))}
        ${accHtml("forward", t("resForward"), t("resForwardSub"), "rocket", forwardHtml(dv))}
        ${accHtml("market", t("resMarket"), t("resMarketSub"), "eye", marketHtml(dv))}
        ${accHtml("data", t("resData"), t("resDataSub"), "db", dataHtml(dv))}
        ${accHtml("system", t("resSystem"), t("resSystemSub"), "cpu", systemHtml(dv))}
      </div>`;
  }

  // ------------------------------------------------------------------ render
  function tabContent(dv) {
    switch (state.tab) {
      case "paper": return `${paperSummaryHtml(dv)}${paperHtml(dv)}${depthRadarHtml(dv)}<div class="section">${m1PaperCardHtml(dv)}</div>`;
      case "trades": return tradesHtml(dv);
      case "research": return researchHtml(dv);
      case "command":
      default: return commandHtml(dv);
    }
  }
  function morphNode(oldNode, newNode) {
    if (oldNode.nodeType !== newNode.nodeType || oldNode.nodeName !== newNode.nodeName) {
      oldNode.replaceWith(newNode.cloneNode(true));
      return;
    }
    if (oldNode.nodeType === 3 || oldNode.nodeType === 8) {
      if (oldNode.nodeValue !== newNode.nodeValue) oldNode.nodeValue = newNode.nodeValue;
      return;
    }
    if (oldNode.nodeType !== 1) return;
    const oa = oldNode.attributes, na = newNode.attributes;
    for (let i = oa.length - 1; i >= 0; i--) {
      const name = oa[i].name;
      if (!newNode.hasAttribute(name)) oldNode.removeAttribute(name);
    }
    for (let i = 0; i < na.length; i++) {
      const a = na[i];
      if (oldNode.getAttribute(a.name) !== a.value) oldNode.setAttribute(a.name, a.value);
    }
    morphChildNodes(oldNode, newNode);
    if (oldNode.tagName === "INPUT" && document.activeElement !== oldNode) {
      if (oldNode.value !== newNode.value) oldNode.value = newNode.value;
      if (oldNode.checked !== newNode.checked) oldNode.checked = newNode.checked;
    } else if (oldNode.tagName === "TEXTAREA" && document.activeElement !== oldNode) {
      if (oldNode.value !== newNode.value) oldNode.value = newNode.value;
    } else if (oldNode.tagName === "SELECT" && document.activeElement !== oldNode) {
      if (oldNode.value !== newNode.value) oldNode.value = newNode.value;
    }
  }
  function morphChildNodes(oldParent, newParent) {
    const oc = Array.from(oldParent.childNodes), nc = Array.from(newParent.childNodes);
    const max = Math.max(oc.length, nc.length);
    for (let i = 0; i < max; i++) {
      if (i >= nc.length) {
        if (oc[i] && oc[i].parentNode === oldParent) oldParent.removeChild(oc[i]);
        continue;
      }
      if (i >= oc.length) { oldParent.appendChild(nc[i].cloneNode(true)); continue; }
      morphNode(oc[i], nc[i]);
    }
  }
  function morphChildren(root, html) {
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    const holder = document.createElement("div");
    holder.appendChild(tpl.content.cloneNode(true));
    morphChildNodes(root, holder);
  }
  function render(opts = {}) {
    document.documentElement.lang = state.lang; document.documentElement.dir = I[state.lang].dir;
    const app = $("#app");
    if (!state.snapshot) {
      app.innerHTML = loginHtml();
      return;
    }
    const active = document.activeElement && document.activeElement.id ? document.activeElement.id : null;
    const selStart = active && document.activeElement.setSelectionRange ? document.activeElement.selectionStart : null;
    const dv = derive();
    const html = `${topbarHtml(dv)}<div class="page${opts.inPlace ? "" : " fade-in"}">${localBannerHtml()}${tabContent(dv)}${footerHtml(dv)}</div>`;
    if (opts.inPlace && app.children.length) {
      const sx = window.scrollX, sy = window.scrollY;
      morphChildren(app, html);
      if (Math.abs(window.scrollY - sy) > 0.5 || Math.abs(window.scrollX - sx) > 0.5) window.scrollTo(sx, sy);
    } else {
      app.innerHTML = html;
    }
    if (active) {
      const el = document.getElementById(active);
      if (el) {
        if (document.activeElement !== el && !opts.inPlace) el.focus();
        if (selStart != null && el.setSelectionRange) { try { el.setSelectionRange(selStart, selStart); } catch (e) {} }
      }
    }
    updateLiveBadge();
    updateClocks();
  }

  // ------------------------------------------------------------------ clocks / ticker
  function updateClocks() {
    const c = $("#riyadh-clock"); if (c) c.textContent = riyadhNow().slice(11);
    const t2 = Date.now();
    if (state.snapshot) {
      const dv = derive();
      const col = dv.col;
      const ifOpen = $("#hero-countdown");
      if (ifOpen && (col.seconds_to_next_open ?? 0) > 0) {
        const left = Math.max(0, (col.seconds_to_next_open ?? 0) - (t2 - state.snapshotAt) / 1000);
        ifOpen.textContent = "· " + fmtCountdown(left);
      }
      const ar = $("#auto-refresh-label");
      if (ar) {
        const left = Math.max(0, Math.ceil(state.nextRefresh - (t2 - (state.lastRefreshUiAt || state.snapshotAt)) / 1000));
        ar.textContent = `${t("autoRefresh")} ${left}${t("sec")} · ${t("lastSync")} ${state.lastSync || "—"}`;
      }
      if (state.nextRefresh - (t2 - (state.lastRefreshUiAt || state.snapshotAt)) / 1000 <= 0 && !state.refreshing && !state.localBusy) {
        state.lastRefreshUiAt = Date.now(); state.nextRefresh = refreshInterval();
        refresh(false);
      }
      updateLiveBadge();
    }
  }
  function startTicker() {
    if (state.tickTimer) clearInterval(state.tickTimer);
    state.tickTimer = setInterval(updateClocks, 1000);
  }

  // ------------------------------------------------------------------ events
  document.addEventListener("click", async e => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const act = el.getAttribute("data-act");
    if (act === "modal-close-bg" && e.target !== el) return;
    if (act === "tab" || act === "jump") {
      const raw = act === "tab" ? el.getAttribute("data-tab") : el.getAttribute("data-target");
      const tab = resolveTab(raw);
      if (tab === "research" && TAB_ACC[raw]) state.accordion[TAB_ACC[raw]] = true;
      state.tab = tab || "command"; location.hash = "#" + state.tab; render(); window.scrollTo({ top: 0, behavior: "smooth" }); return;
    }
    if (act === "acc-toggle") {
      const id = el.getAttribute("data-acc") || "";
      state.accordion[id] = !state.accordion[id];
      render({ inPlace: true });
      return;
    }
    if (act === "lang") { state.lang = state.lang === "ar" ? "en" : "ar"; localStorage.setItem("qc_lang", state.lang); render(); return; }
    if (act === "refresh") { refresh(true); return; }
    if (act === "logout") { doLogout(); return; }
    if (act === "signin") { const ta = $("#token-input"); const rem = $("#remember-me"); signInWithToken(ta ? ta.value : "", rem ? rem.checked : true); return; }
    if (act === "local-demo") { state.localMode = true; state.authError = null; boot(); return; }
    if (act === "mark-seen") { state.lastSeen = state.snapshot?.meta?.generated_at || riyadhNow(); localStorage.setItem("qc_last_seen", state.lastSeen); state.newCount = 0; render(); toast(t("markSeen"), "good"); return; }
    if (act === "sort-uni") { const k = el.getAttribute("data-key"); const f = state.marketFilter; if (f.sort === k) f.dir = f.dir === "asc" ? "desc" : "asc"; else { f.sort = k; f.dir = ["aucj", "sym", "name"].includes(k) ? "asc" : "desc"; } f.limit = 60; render(); return; }
    if (act === "uni-filter") { state.marketFilter.filter = el.getAttribute("data-filter"); state.marketFilter.limit = 60; render(); return; }
    if (act === "uni-more") { state.marketFilter.limit += 100; render(); return; }
    if (act === "uni-all") { state.marketFilter.limit = 10000; render(); return; }
    if (act === "trades-filter") { state.tradesFilter = el.getAttribute("data-filter"); render(); return; }
    if (act === "tlog-strategy") { state.tradeLog.strategy = el.getAttribute("data-filter"); render({ inPlace: true }); return; }
    if (act === "tlog-status") { state.tradeLog.status = el.getAttribute("data-filter"); render({ inPlace: true }); return; }
    if (act === "lb-filter") { state.lbFilter = el.getAttribute("data-filter"); render(); return; }
    if (act === "runs-filter") { state.runsFilter = el.getAttribute("data-filter"); render(); return; }
    if (act === "sess-filter") { state.sessFilter = el.getAttribute("data-filter"); render(); return; }
    if (act === "open-doc") { openDoc(el.getAttribute("data-doc")); return; }
    if (act === "modal-close") { closeModal(); return; }
  });
  document.addEventListener("input", e => {
    if (e.target && e.target.id === "uni-q") { state.marketFilter.q = e.target.value; state.marketFilter.limit = 60; const pos = e.target.selectionStart; render(); const el = $("#uni-q"); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (err) {} } }
    if (e.target && e.target.id === "tlog-q") { state.tradeLog.q = e.target.value; render({ inPlace: true }); }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && state.modalDoc) closeModal();
    if (e.key === "Enter" && e.target && e.target.id === "token-input" && (e.ctrlKey || e.metaKey)) { const rem = $("#remember-me"); signInWithToken(e.target.value, rem ? rem.checked : true); }
  });
  window.addEventListener("hashchange", () => {
    const raw = location.hash.replace("#", "") || "command";
    const tab = resolveTab(raw);
    if (tab === "research" && TAB_ACC[raw]) state.accordion[TAB_ACC[raw]] = true;
    if (tab !== state.tab && ["command", "paper", "trades", "research"].includes(tab)) { state.tab = tab; if (state.snapshot) render(); }
  });

  // ------------------------------------------------------------------ go
  boot().then(startTicker);
})();
