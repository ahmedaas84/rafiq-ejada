/* ==========================================================================
   رفيق إجادة — وحدة التحكم الرئيسية وواجهة المستخدم التفاعلية
   ========================================================================== */

(function () {
  "use strict";

  const {
    GOAL_CATEGORIES,
    INDICATOR_TYPES,
    ROLE_TEMPLATES,
    SAMPLE_INITIATIVE_TEMPLATE,
    uid,
    createProfileFromTemplate,
    evaluateKpi,
    evaluateProfile,
    auditSmartGoals
  } = window.EjadaDefaults;

  const Storage = window.EjadaStorage;
  const Exports = window.EjadaExports;

  let state = null;
  let activeView = "dashboard";
  let selectedEvidenceTarget = { goalId: null, kpiId: null };
  let deferredPwaPrompt = null;
  let qrPollTimer = null;
  let previewWeeklyReminder = false;
  let weeklyReminderTimer = null;

  const VIEW_META = {
    dashboard: { title: "لوحة قياس الأداء الفردي", sub: "نظرة شاملة على توازن الأهداف، الأداء الموزون، وجاهزية الشواهد" },
    goals: { title: "بناء الأهداف والنتائج الرئيسية (OKRs)", sub: "صياغة الأهداف وضبط الأوزان (100%) مع مدقق SMART وتصدير قالب إجادة الرسمي" },
    progress: { title: "متابعة التنفيذ ومحاكي تقدير إجادة", sub: "حدّث القيم المحققة فعلياً لمراقبة موقعك بين الحد الأدنى والمستهدف وفوق المستهدف" },
    evidence: { title: "خزانة الشواهد الحقيقية الموثّقة", sub: "إدارة وتنظيم الصور والملفات والتقارير الفعلية لكل مؤشر مع الحفظ المباشر والتصدير" },
    initiatives: { title: "بطاقات المبادرات التطويرية", sub: "توصيف المبادرات الفردية بصيغة SMART ومؤشرات الأثر وخطة التنفيذ" },
    visits: { title: "الزيارات الإشرافية والإدارية", sub: "توثيق التوصيات وربطها بأهداف الأداء لإثبات التحسين المستمر" },
    reports: { title: "التقارير الرسمية والقوالب المدرسية الجاهزة", sub: "طباعة ملف إجادة الكامل A4/PDF، قوالب التوثيق الفارغة، والنسخ الاحتياطي" }
  };

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getActiveProfile() {
    if (!state.profiles || !state.profiles.length) return null;
    let p = state.profiles.find((x) => x.id === state.activeProfileId);
    if (!p) {
      p = state.profiles[0];
      state.activeProfileId = p.id;
    }
    return p;
  }

  function persist() {
    Storage.saveState(state);
    renderAll();
  }

  function toast(msg, isError = false) {
    const stack = document.getElementById("toastStack");
    const el = document.createElement("div");
    el.className = "toast" + (isError ? " error" : "");
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  /* ==================== STYLED IN-APP CONFIRM DIALOG ==================== */
  function appConfirm({ title = "تأكيد الإجراء", message = "", confirmText = "تأكيد", cancelText = "إلغاء", danger = false }) {
    return new Promise((resolve) => {
      const wrap = document.createElement("div");
      wrap.className = "confirm-backdrop";
      const iconSvg = danger
        ? `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`
        : `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
      wrap.innerHTML = `
        <div class="confirm-card ${danger ? "danger" : ""}" role="alertdialog" aria-modal="true">
          <div class="confirm-icon">${iconSvg}</div>
          <h4 class="confirm-title">${esc(title)}</h4>
          <p class="confirm-msg">${esc(message)}</p>
          <div class="confirm-actions">
            <button type="button" class="btn btn-outline" data-cf-cancel>${esc(cancelText)}</button>
            <button type="button" class="btn ${danger ? "btn-danger-solid" : "btn-primary"}" data-cf-ok>${esc(confirmText)}</button>
          </div>
        </div>`;
      const onKey = (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          finish(false);
        }
      };
      const finish = (val) => {
        document.removeEventListener("keydown", onKey, true);
        wrap.remove();
        resolve(val);
      };
      const cancelBtn = wrap.querySelector("[data-cf-cancel]");
      const okBtn = wrap.querySelector("[data-cf-ok]");
      cancelBtn.onclick = () => finish(false);
      okBtn.onclick = () => finish(true);
      wrap.onclick = (e) => { if (e.target === wrap) finish(false); };
      document.addEventListener("keydown", onKey, true);
      document.body.appendChild(wrap);
      (danger ? cancelBtn : okBtn).focus();
    });
  }

  function setSidebarOpen(open) {
    const sb = document.getElementById("sidebar");
    const scrim = document.getElementById("sidebarScrim");
    if (sb) sb.classList.toggle("open", open);
    if (scrim) scrim.classList.toggle("open", open);
  }

  /* ==================== MODAL ENGINE ==================== */
  function openModal({ title, bodyHtml, footerHtml, onMount }) {
    const backdrop = document.getElementById("modalBackdrop");
    document.getElementById("modalTitle").textContent = title;
    document.getElementById("modalBody").innerHTML = bodyHtml;
    document.getElementById("modalFooter").innerHTML = footerHtml || "";
    backdrop.classList.remove("hidden");
    if (onMount) onMount(backdrop);
  }

  function closeModal() {
    if (qrPollTimer) {
      clearInterval(qrPollTimer);
      qrPollTimer = null;
    }
    document.getElementById("modalBackdrop").classList.add("hidden");
  }

  /* ==================== NAVIGATION & GLOBAL CHROME ==================== */
  function switchView(viewKey) {
    if (!VIEW_META[viewKey]) return;
    activeView = viewKey;
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    const target = document.getElementById(`view-${viewKey}`);
    if (target) target.classList.add("active");

    document.querySelectorAll(".nav-item, .mbn-item[data-view]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewKey);
    });

    document.getElementById("topbarTitle").textContent = VIEW_META[viewKey].title;
    document.getElementById("topbarSubtitle").textContent = VIEW_META[viewKey].sub;
    setSidebarOpen(false);

    renderCurrentView();
  }

  /* ==================== WEEKLY MOTIVATIONAL REMINDER ENGINE ==================== */
  const WEEKDAY_LABELS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const WEEKDAY_ICS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  const WEEKLY_QUOTES = [
    "خطوة ثابتة كل أسبوع تصنع إنجازاً استثنائياً في نهاية العام.",
    "توثيقك المنتظم لشواهدك اليوم يختصر عليك الكثير من الجهد عند التقييم.",
    "كل مؤشر تحدّثه اليوم يقرّبك أكثر من تقدير «يفوق التوقعات».",
    "التميّز عادة أسبوعية — خصّص 5 دقائق الآن لمراجعة أهدافك وشواهدك.",
    "جهدك الميداني يستحق التوثيق؛ سجّل إنجازك وأرفق شاهده أولاً بأول.",
    "استمرارك في المتابعة الأسبوعية يعكس احترافيتك ويجعل ملف إجادة جاهزاً دائماً."
  ];

  function getReminderConfig() {
    if (!state) return null;
    if (!state.weeklyReminder || typeof state.weeklyReminder !== "object") {
      state.weeklyReminder = {
        enabled: true,
        dayOfWeek: 0,
        hour: 8,
        notificationsEnabled: false,
        lastNotifiedWeekKey: null,
        lastDismissedWeekKey: null
      };
    }
    const cfg = state.weeklyReminder;
    if (typeof cfg.enabled !== "boolean") cfg.enabled = true;
    if (typeof cfg.dayOfWeek !== "number" || cfg.dayOfWeek < 0 || cfg.dayOfWeek > 6) cfg.dayOfWeek = 0;
    if (typeof cfg.hour !== "number" || cfg.hour < 0 || cfg.hour > 23) cfg.hour = 8;
    if (typeof cfg.notificationsEnabled !== "boolean") cfg.notificationsEnabled = false;
    return cfg;
  }

  function getReminderCycleKey(now, dayOfWeek, hour) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, 0, 0, 0);
    let diffDays = (now.getDay() - dayOfWeek + 7) % 7;
    if (diffDays === 0 && now.getTime() < d.getTime()) {
      diffDays = 7;
    }
    d.setDate(d.getDate() - diffDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatReminderHour(hour) {
    const h = Number(hour) || 8;
    if (h === 0) return "12:00 منتصف الليل";
    if (h < 12) return `${String(h).padStart(2, "0")}:00 صباحاً`;
    if (h === 12) return "12:00 ظهراً";
    return `${String(h - 12).padStart(2, "0")}:00 مساءً`;
  }

  function formatReminderSchedule(cfg) {
    return `كل ${WEEKDAY_LABELS[cfg.dayOfWeek] || "الأحد"} • ${formatReminderHour(cfg.hour)}`;
  }

  function buildWeeklyReminderContent(profile, stats) {
    const firstName = (profile.employeeName || "زميلنا العزيز").trim().split(/\s+/)[0];
    const remainingKpis = Math.max(0, stats.totalKpis - stats.metCount);
    const missingEvidence = Math.max(0, stats.totalKpis - stats.kpisWithEvidence);
    const weekSeed = Math.floor(Date.now() / (7 * 24 * 60 * 60 * 1000));
    const quote = WEEKLY_QUOTES[weekSeed % WEEKLY_QUOTES.length];

    let nextFocusKpi = null;
    for (const g of profile.goals || []) {
      for (const k of g.kpis || []) {
        const ev = evaluateKpi(k);
        if (ev.tier === "below" || ev.tier === "min" || !(k.evidences && k.evidences.length)) {
          nextFocusKpi = { goal: g.name, kpi: k.resultName, hasEv: Boolean(k.evidences && k.evidences.length) };
          break;
        }
      }
      if (nextFocusKpi) break;
    }

    let headline = `تذكيرك الأسبوعي يا أ. ${firstName} — واصل إنجاز أهدافك!`;
    let summary = "";
    if (stats.totalKpis === 0) {
      headline = `ابدأ أسبوعك بخطة واضحة يا أ. ${firstName}`;
      summary = "لم تُضف أهدافاً بعد؛ يمكنك اختيار قالب جاهز متوازن (100%) خلال ثوانٍ والبدء بالتوثيق.";
    } else if (stats.weightedScore >= 90) {
      headline = `أداء رائع يا أ. ${firstName} (${stats.weightedScore}%) — استمر في التميّز!`;
      summary = missingEvidence > 0
        ? `أنجزت معظم مؤشراتك بنجاح، ويتبقى توثيق شواهد لـ ${missingEvidence} مؤشر ليكتمل ملفك بنسبة 100%.`
        : "ملفك في حالة ممتازة! راجع شواهدك الأسبوعية وحافظ على هذا المستوى المشرّف.";
    } else if (stats.weightedScore >= 60) {
      headline = `تقدّم ممتاز يا أ. ${firstName} (${stats.weightedScore}%) — أنت على المسار الصحيح!`;
      summary = `حققت ${stats.metCount} من ${stats.totalKpis} مؤشرات حتى الآن. بقي ${remainingKpis} مؤشرات لتحقيق المستهدف بالكامل.`;
    } else {
      headline = `أسبوع جديد وفرصة جديدة يا أ. ${firstName} لتحقيق أهدافك!`;
      summary = `نسبة أدائك الحالية ${stats.weightedScore}% (${stats.metCount} من ${stats.totalKpis} مؤشرات محققة). خصّص بضع دقائق لتحديث إنجازك وإرفاق شاهد جديد.`;
    }

    const focusTip = nextFocusKpi
      ? `اقتراح هذا الأسبوع: ${nextFocusKpi.hasEv ? "حدّث نسبة إنجاز" : "أرفق شاهداً لمؤشر"} «${nextFocusKpi.kpi}».`
      : quote;

    return {
      title: "رفيق إجادة — تذكيرك الأسبوعي للأهداف",
      headline,
      summary,
      quote,
      focusTip,
      notifBody: `${summary} ${quote}`
    };
  }

  async function sendWeeklyBrowserNotification(profile, stats, { force = false } = {}) {
    if (!("Notification" in window) || Notification.permission !== "granted") return false;
    const cfg = getReminderConfig();
    if (!cfg) return false;
    const cycleKey = getReminderCycleKey(new Date(), cfg.dayOfWeek, cfg.hour);
    if (!force && (!cfg.enabled || !cfg.notificationsEnabled || cfg.lastNotifiedWeekKey === cycleKey)) {
      return false;
    }

    const content = buildWeeklyReminderContent(profile, stats);
    const options = {
      body: content.notifBody,
      icon: "assets/icon-192.png",
      badge: "assets/icon-192.png",
      dir: "rtl",
      lang: "ar",
      tag: "ejada-weekly-reminder",
      renotify: force,
      data: { view: stats.totalKpis === 0 ? "goals" : "progress" }
    };

    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === "function") {
          await reg.showNotification(content.title, options);
        } else {
          const n = new Notification(content.title, options);
          n.onclick = () => { window.focus(); switchView(options.data.view); };
        }
      } else {
        const n = new Notification(content.title, options);
        n.onclick = () => { window.focus(); switchView(options.data.view); };
      }
      if (!force) {
        cfg.lastNotifiedWeekKey = cycleKey;
        Storage.saveState(state);
      }
      return true;
    } catch {
      return false;
    }
  }

  async function requestReminderNotificationPermission() {
    if (!("Notification" in window)) {
      toast("هذا المتصفح لا يدعم إشعارات الجهاز؛ يمكنك استخدام التذكير داخل التطبيق أو إضافته للتقويم (.ICS).", true);
      return false;
    }
    if (Notification.permission === "denied") {
      toast("الإشعارات محظورة من إعدادات المتصفح؛ فعّلها من أيقونة القفل بجانب الرابط أو استخدم تذكير التقويم (.ICS).", true);
      return false;
    }
    const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    const cfg = getReminderConfig();
    if (perm === "granted") {
      cfg.enabled = true;
      cfg.notificationsEnabled = true;
      persist();
      const profile = getActiveProfile();
      if (profile) {
        await sendWeeklyBrowserNotification(profile, evaluateProfile(profile), { force: true });
      }
      toast("تم تفعيل التنبيه الأسبوعي على جهازك بنجاح!");
      return true;
    }
    toast("لم يتم منح إذن الإشعارات؛ سيبقى التذكير الأسبوعي يعمل داخل التطبيق.", true);
    return false;
  }

  function downloadWeeklyReminderIcs(profile, cfg) {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), cfg.hour, 0, 0, 0);
    let addDays = (cfg.dayOfWeek - now.getDay() + 7) % 7;
    if (addDays === 0 && start.getTime() <= now.getTime()) addDays = 7;
    start.setDate(start.getDate() + addDays);
    const end = new Date(start.getTime() + 15 * 60 * 1000);

    const fmtLocal = (d) =>
      `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}00`;
    const fmtUtc = (d) =>
      `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}T${String(d.getUTCHours()).padStart(2, "0")}${String(d.getUTCMinutes()).padStart(2, "0")}${String(d.getUTCSeconds()).padStart(2, "0")}Z`;

    const appUrl = location.protocol === "https:" ? location.href.split("#")[0] : "https://ahmedaas84.github.io/rafiq-ejada/";
    const byDay = WEEKDAY_ICS[cfg.dayOfWeek] || "SU";
    const emp = (profile?.employeeName || "ملف إجادة").replace(/[\r\n,;]/g, " ");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Rafiq Ejada//Weekly Goal Reminder//AR",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      `UID:rafiq-ejada-weekly-${Date.now()}@rafiq-ejada`,
      `DTSTAMP:${fmtUtc(now)}`,
      `DTSTART:${fmtLocal(start)}`,
      `DTEND:${fmtLocal(end)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
      "SUMMARY:رفيق إجادة — مراجعة أهداف الأداء وتوثيق الشواهد الأسبوعية",
      `DESCRIPTION:تذكير أسبوعي تشجيعي لمتابعة أهداف منظومة إجادة (${emp}) وتحديث نسب الإنجاز وإرفاق الشواهد أولاً بأول.\\nرابط التطبيق: ${appUrl}`,
      `URL:${appUrl}`,
      "BEGIN:VALARM",
      "TRIGGER:PT0M",
      "ACTION:DISPLAY",
      "DESCRIPTION:حان موعد مراجعة أهدافك في رفيق إجادة — خطوة أسبوعية تصنع التميّز!",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "تذكير_رفيق_إجادة_الأسبوعي.ics";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
    toast("تم تنزيل ملف التذكير الأسبوعي للتقويم (.ICS) — افتحه لحفظه في تقويم هاتفك أو جهازك.");
  }

  function renderWeeklyReminderBanner(profile, stats) {
    const el = document.getElementById("weeklyReminderBanner");
    if (!el) return;
    const cfg = getReminderConfig();
    if (!cfg || !cfg.enabled) {
      el.classList.add("hidden");
      return;
    }
    const cycleKey = getReminderCycleKey(new Date(), cfg.dayOfWeek, cfg.hour);
    const shouldShow = previewWeeklyReminder || cfg.lastDismissedWeekKey !== cycleKey;
    if (!shouldShow) {
      el.classList.add("hidden");
      return;
    }

    const content = buildWeeklyReminderContent(profile, stats);
    const notifSupported = "Notification" in window;
    const notifGranted = notifSupported && Notification.permission === "granted" && cfg.notificationsEnabled;

    el.innerHTML = `
      <div class="wrb-icon" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
      </div>
      <div class="wrb-body">
        <div class="wrb-top">
          <span class="wrb-badge">التنبيه الأسبوعي • ${esc(formatReminderSchedule(cfg))}</span>
          <button type="button" class="wrb-dismiss" id="btnDismissWeeklyReminder" title="إخفاء التذكير لهذا الأسبوع" aria-label="إخفاء التذكير لهذا الأسبوع">✕</button>
        </div>
        <h3 class="wrb-title">${esc(content.headline)}</h3>
        <p class="wrb-text">${esc(content.summary)}</p>
        <div class="wrb-tip">✦ ${esc(content.focusTip)}</div>
        <div class="wrb-actions">
          <button type="button" class="btn btn-primary btn-sm" id="btnWrbProgress">${stats.totalKpis === 0 ? "بناء أهدافي الآن" : "تحديث الإنجاز الآن"}</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnWrbEvidence">إرفاق شاهد جديد</button>
          ${notifSupported && !notifGranted ? `<button type="button" class="btn btn-outline btn-sm" id="btnWrbEnableNotif">🔔 تفعيل إشعارات الجهاز</button>` : ""}
          <button type="button" class="btn btn-outline btn-sm" id="btnWrbSettings">⚙ جدولة التذكير</button>
        </div>
      </div>`;
    el.classList.remove("hidden");

    const btnProg = document.getElementById("btnWrbProgress");
    if (btnProg) btnProg.onclick = () => switchView(stats.totalKpis === 0 ? "goals" : "progress");
    const btnEv = document.getElementById("btnWrbEvidence");
    if (btnEv) btnEv.onclick = () => switchView("evidence");
    const btnSet = document.getElementById("btnWrbSettings");
    if (btnSet) btnSet.onclick = openSettingsModal;
    const btnNotif = document.getElementById("btnWrbEnableNotif");
    if (btnNotif) btnNotif.onclick = requestReminderNotificationPermission;
    const btnDismiss = document.getElementById("btnDismissWeeklyReminder");
    if (btnDismiss) {
      btnDismiss.onclick = () => {
        previewWeeklyReminder = false;
        cfg.lastDismissedWeekKey = cycleKey;
        Storage.saveState(state);
        el.classList.add("hidden");
        toast("أحسنت! سنذكّرك مجدداً الأسبوع القادم بإذن الله.");
      };
    }
  }

  function checkWeeklyReminder() {
    if (!state || state.needsOnboarding) return;
    const profile = getActiveProfile();
    if (!profile) return;
    const stats = evaluateProfile(profile);
    sendWeeklyBrowserNotification(profile, stats, { force: false });
    if (activeView === "dashboard") {
      renderWeeklyReminderBanner(profile, stats);
    }
  }

  function renderChrome() {
    document.documentElement.setAttribute("data-theme", state.theme || "light");
    const profile = getActiveProfile();
    if (!profile) return;
    const stats = evaluateProfile(profile);

    // Sidebar profile card + Custom School Logo & Subtitle
    const firstChar = (profile.employeeName || "م").trim().charAt(0);
    document.getElementById("sidebarAvatar").textContent = firstChar;
    document.getElementById("sidebarEmpName").textContent = profile.employeeName;
    document.getElementById("sidebarEmpRole").textContent = `${profile.jobTitle} • ${profile.academicYear}`;

    const logoEl = document.getElementById("brandLogoImg");
    if (logoEl) logoEl.src = profile.customLogo || "assets/default-logo.png";
    const subEl = document.getElementById("brandSubTitle");
    if (subEl) subEl.textContent = profile.schoolName ? profile.schoolName : "قياس الأداء الفردي • سلطنة عُمان";

    // Nav pills
    document.getElementById("navScoreBadge").textContent = `${stats.weightedScore}%`;
    const wBadge = document.getElementById("navWeightBadge");
    wBadge.textContent = `${stats.totalWeight}%`;
    wBadge.classList.toggle("warn", stats.totalWeight !== 100);
    document.getElementById("navEvidenceBadge").textContent = String(stats.totalEvidenceFiles);

    // Topbar weight chip
    const chip = document.getElementById("topbarWeightChip");
    document.getElementById("topbarWeightVal").textContent = `${stats.totalWeight}%`;
    chip.classList.toggle("invalid", stats.totalWeight !== 100);
  }

  function renderAll() {
    renderChrome();
    if (!getActiveProfile()) return;
    renderCurrentView();
  }

  function renderCurrentView() {
    switch (activeView) {
      case "dashboard": renderDashboard(); break;
      case "goals": renderGoalsBuilder(); break;
      case "progress": renderProgressView(); break;
      case "evidence": renderEvidenceView(); break;
      case "initiatives": renderInitiativesView(); break;
      case "visits": renderVisitsView(); break;
      case "reports": break;
    }
  }

  /* ==================== VIEW 1: DASHBOARD ==================== */
  function renderDashboard() {
    const profile = getActiveProfile();
    const stats = evaluateProfile(profile);
    const audit = auditSmartGoals(profile);

    document.getElementById("heroCycle").textContent = profile.academicYear;
    document.getElementById("heroGreeting").textContent = `مرحباً، ${profile.employeeName}`;
    document.getElementById("heroOrgMeta").textContent = `${profile.jobTitle} • ${profile.schoolName} • ${profile.governorate}`;

    // Animated ring gauge (r=50 -> circumference ~314.16)
    const circ = 314.16;
    const offset = circ - (circ * Math.min(100, stats.weightedScore)) / 100;
    document.getElementById("heroGaugeCircle").setAttribute("stroke-dashoffset", offset.toFixed(1));
    document.getElementById("heroScoreVal").textContent = `${stats.weightedScore}%`;
    document.getElementById("heroTierBadge").textContent = stats.ratingLabel;

    // Weekly Motivational Reminder Banner
    renderWeeklyReminderBanner(profile, stats);

    // KPI Cards
    const wStatus = document.getElementById("dashWeightStatus");
    document.getElementById("dashWeightTotal").textContent = `${stats.totalWeight}%`;
    wStatus.textContent = stats.totalWeight === 100 ? "متوازن 100%" : "يحتاج ضبط";
    wStatus.className = "kpi-badge " + (stats.totalWeight === 100 ? "badge-emerald" : "badge-danger");
    document.getElementById("dashGoalsCount").textContent = `${stats.totalGoals} أهداف • ${stats.totalKpis} نتائج رئيسية`;

    const metPct = stats.totalKpis ? Math.round((stats.metCount / stats.totalKpis) * 100) : 0;
    document.getElementById("dashMetPct").textContent = `${metPct}%`;
    document.getElementById("dashMetCount").textContent = `${stats.metCount} / ${stats.totalKpis}`;
    document.getElementById("dashExceedCount").textContent = `${stats.exceedCount} نتائج تفوق المستهدف`;

    document.getElementById("dashEvCoverage").textContent = `${stats.evidenceCoverage}%`;
    document.getElementById("dashEvFiles").textContent = `${stats.totalEvidenceFiles} ملف`;
    document.getElementById("dashEvKpis").textContent = `مغطّى ${stats.kpisWithEvidence} من ${stats.totalKpis} مؤشرات`;

    document.getElementById("dashSmartScore").textContent = `${audit.score}%`;
    const smBadge = document.getElementById("dashSmartBadge");
    smBadge.textContent = audit.dangerCount === 0 ? "جاهز للرفع" : `${audit.dangerCount} تنبيه`;
    smBadge.className = "kpi-badge " + (audit.dangerCount === 0 ? "badge-teal" : "badge-warn");
    document.getElementById("dashSmartNote").textContent =
      audit.issues.length === 0 ? "جميع العتبات والأوزان متسقة تماماً" : audit.issues[0].msg;

    // Stacked Weight Bar + Goal Summary List
    const segColors = ["#047297", "#0E9AC4", "#C89B3C", "#1D4ED8", "#035B79"];
    const barEl = document.getElementById("dashWeightBar");
    const listEl = document.getElementById("dashGoalList");
    barEl.innerHTML = "";
    listEl.innerHTML = "";

    (profile.goals || []).forEach((g, idx) => {
      const gWeight = (g.kpis || []).reduce((s, k) => s + (Number(k.weight) || 0), 0);
      const gEvCount = (g.kpis || []).reduce((s, k) => s + (k.evidences || []).length, 0);
      const gEarned = (g.kpis || []).reduce((s, k) => s + evaluateKpi(k).earnedPoints, 0);
      const gPct = gWeight > 0 ? Math.min(100, Math.round((gEarned / gWeight) * 100)) : 0;
      const color = segColors[idx % segColors.length];

      const seg = document.createElement("div");
      seg.className = "weight-seg";
      seg.style.width = `${Math.max(4, (gWeight / Math.max(stats.totalWeight, 100)) * 100)}%`;
      seg.style.background = color;
      seg.title = `الهدف ${idx + 1}: ${gWeight}%`;
      barEl.appendChild(seg);

      const item = document.createElement("div");
      item.className = "goal-summary-item";
      item.innerHTML = `
        <div class="gsi-top">
          <div class="gsi-title"><span style="color:${color}; font-weight:900;">●</span> الهدف (${idx + 1}): ${esc(g.name)}</div>
          <span class="gsi-weight">وزن ${gWeight}%</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${gPct}%; background:${color}"></div></div>
        <div class="gsi-meta">
          <span>الإنجاز الموزون: <strong>${gPct}%</strong></span>
          <span>${(g.kpis || []).length} مؤشرات • ${gEvCount} شواهد مرفقة</span>
        </div>`;
      listEl.appendChild(item);
    });

    // Quick Readiness Checklist
    const checks = [
      { done: stats.totalWeight === 100, label: "اكتمال مجموع أوزان الأهداف إلى 100% بالضبط" },
      { done: audit.dangerCount === 0, label: "تدرّج عتبات القياس (الحد الأدنى < المستهدف < فوق المستهدف)" },
      { done: (profile.initiatives || []).length > 0, label: "توثيق بطاقة المبادرة التطويرية بصيغة SMART" },
      { done: (profile.visits || []).length > 0, label: "ربط توصيات الزيارات الإشرافية بأهداف الأداء" },
      { done: stats.evidenceCoverage >= 50, label: `إرفاق شواهد حقيقية للمؤشرات (الحالي: ${stats.evidenceCoverage}%)` }
    ];

    document.getElementById("dashChecklist").innerHTML = checks
      .map(
        (c) => `
      <div class="checklist-row">
        <span class="check-icon ${c.done ? "done" : "todo"}">${c.done ? "✓" : "!"}</span>
        <span>${esc(c.label)}</span>
      </div>`
      )
      .join("");

    // Recent activity feed (evidence + logs)
    const feed = [];
    (profile.goals || []).forEach((g, gi) => {
      (g.kpis || []).forEach((k, ki) => {
        (k.evidences || []).forEach((ev) => {
          feed.push({ date: ev.date || "", label: `شاهد: ${ev.title || ev.filename}`, tag: `هدف ${gi + 1}` });
        });
        (k.logs || []).forEach((lg) => {
          feed.push({ date: lg.date || "", label: lg.note, tag: `هدف ${gi + 1}` });
        });
      });
    });
    feed.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const feedEl = document.getElementById("dashRecentFeed");
    feedEl.innerHTML = feed.length
      ? feed
          .slice(0, 4)
          .map(
            (f) => `
          <div class="feed-item">
            <span>${esc(f.label)}</span>
            <span class="kpi-badge badge-teal">${esc(f.tag)}</span>
          </div>`
          )
          .join("")
      : `<div style="font-size:12.5px; color:var(--text-muted);">ابدأ بتسجيل إنجازاتك أو رفع أول شاهد حقيقي لتظهر التحديثات هنا.</div>`;
  }

  /* ==================== VIEW 2: GOALS BUILDER ==================== */
  function renderGoalsBuilder() {
    const profile = getActiveProfile();
    const stats = evaluateProfile(profile);
    const audit = auditSmartGoals(profile);

    document.getElementById("goalsWeightNum").textContent = `${stats.totalWeight}%`;
    const fill = document.getElementById("goalsWeightBarFill");
    fill.style.width = `${Math.min(100, stats.totalWeight)}%`;
    fill.classList.toggle("over", stats.totalWeight > 100);
    fill.classList.toggle("under", stats.totalWeight < 100);

    const hint = document.getElementById("goalsWeightHint");
    if (stats.totalWeight === 100) hint.textContent = "مثالي — مطابق لاشتراطات منصة إجادة (100%)";
    else if (stats.totalWeight < 100) hint.textContent = `متبقٍ ${100 - stats.totalWeight}% لإكمال مجموع الأوزان إلى 100%`;
    else hint.textContent = `زيادة بمقدار ${stats.totalWeight - 100}% — يرجى تقليص الأوزان لتساوي 100%`;

    // Audit Banner
    const banner = document.getElementById("smartAuditBanner");
    if (audit.issues.length === 0) {
      banner.className = "audit-banner ok";
      banner.innerHTML = `<strong>✓ مدقق SMART وتوازن إجادة:</strong> جميع الأهداف والنتائج الرئيسية متوازنة (100%) وعتبات القياس متدرجة بشكل سليم وجاهزة للتصدير إلى منصة إجادة.`;
    } else {
      banner.className = "audit-banner " + (audit.dangerCount ? "danger" : "warn");
      banner.innerHTML = `<div><strong>⚠ ملاحظات مدقق SMART (${audit.issues.length}):</strong><ul style="margin:6px 0 0; padding-right:18px;">${audit.issues
        .map((i) => `<li>${esc(i.msg)}</li>`)
        .join("")}</ul></div>`;
    }

    const container = document.getElementById("goalsBuilderList");
    if (!profile.goals.length) {
      container.innerHTML = `<div class="card empty-state">لا توجد أهداف بعد. اضغط «+ هدف جديد» أو استورد من «مكتبة القوالب».</div>`;
      return;
    }

    container.innerHTML = profile.goals
      .map((g, gi) => {
        const gWeight = (g.kpis || []).reduce((s, k) => s + (Number(k.weight) || 0), 0);
        const kpiRows = (g.kpis || [])
          .map(
            (k, ki) => `
          <tr>
            <td><strong>${ki + 1}.</strong> ${esc(k.resultName)}</td>
            <td class="num-cell"><span class="kpi-badge badge-teal">${esc(k.indicatorType)}</span></td>
            <td class="num-cell"><strong>${k.weight}%</strong></td>
            <td class="num-cell">${k.min}</td>
            <td class="num-cell">${k.target}</td>
            <td class="num-cell">${k.up}</td>
            <td class="num-cell" style="white-space:nowrap;">
              <button class="btn btn-outline btn-xs" data-edit-kpi="${g.id}|${k.id}">تعديل</button>
              <button class="btn btn-danger-outline btn-xs" data-del-kpi="${g.id}|${k.id}">حذف</button>
            </td>
          </tr>`
          )
          .join("");

        return `
        <div class="goal-card">
          <div class="goal-card-header">
            <div class="goal-head-main">
              <div class="goal-num-badge">${gi + 1}</div>
              <div>
                <h3 class="goal-title-text">${esc(g.name)}</h3>
                <span class="goal-cat-pill">${esc(g.category)} • إجمالي وزن الهدف: ${gWeight}%</span>
              </div>
            </div>
            <div class="goal-head-actions">
              <button class="btn btn-primary btn-xs" data-add-kpi="${g.id}">+ نتيجة رئيسية</button>
              <button class="btn btn-outline btn-xs" data-edit-goal="${g.id}">تعديل الهدف</button>
              <button class="btn btn-danger-outline btn-xs" data-del-goal="${g.id}">حذف</button>
            </div>
          </div>
          <div class="kpi-table-wrap">
            <table class="ej-table">
              <thead>
                <tr>
                  <th style="width:45%">النتيجة الرئيسية (ResultName)</th>
                  <th style="text-align:center">النوع</th>
                  <th style="text-align:center">الوزن</th>
                  <th style="text-align:center">الحد الأدنى</th>
                  <th style="text-align:center">المستهدف</th>
                  <th style="text-align:center">فوق المستهدف</th>
                  <th style="text-align:center">إجراءات</th>
                </tr>
              </thead>
              <tbody>${kpiRows || `<tr><td colspan="7" class="empty-state">أضف نتيجة رئيسية لهذا الهدف</td></tr>`}</tbody>
            </table>
          </div>
        </div>`;
      })
      .join("");
  }

  /* ==================== VIEW 3: PROGRESS & SIMULATOR ==================== */
  function renderProgressView() {
    const profile = getActiveProfile();
    const stats = evaluateProfile(profile);

    document.getElementById("simTotalScore").textContent = `${stats.weightedScore}%`;
    document.getElementById("simRatingLabel").textContent = stats.ratingLabel;
    document.getElementById("simAvgCompletion").textContent = `${stats.avgCompletion}%`;

    const wrap = document.getElementById("progressTrackerList");
    wrap.innerHTML = (profile.goals || [])
      .map((g, gi) => {
        const gWeight = (g.kpis || []).reduce((s, k) => s + (Number(k.weight) || 0), 0);
        const rows = (g.kpis || [])
          .map((k, ki) => {
            const ev = evaluateKpi(k);
            const maxSlider = Math.max(Number(k.up) || 10, Number(k.actual) || 0, k.indicatorType === "نسبة" ? 100 : (Number(k.up) || 10));
            return `
            <div class="kpi-progress-row">
              <div>
                <div style="font-weight:700; font-size:13.5px; margin-bottom:4px;">${ki + 1}. ${esc(k.resultName)}</div>
                <div style="font-size:12px; color:var(--text-muted);">
                  الوزن: <strong>${k.weight}%</strong> • النوع: ${esc(k.indicatorType)} • الشواهد المرفقة: <strong>${(k.evidences || []).length}</strong>
                </div>
              </div>
              <div class="kpi-prog-controls">
                <div class="kpi-slider-line">
                  <input type="range" min="0" max="${maxSlider}" step="1" value="${k.actual || 0}" data-prog-range="${g.id}|${k.id}" />
                  <input type="number" class="kpi-num-input" min="0" max="${maxSlider * 2}" value="${k.actual || 0}" data-prog-input="${g.id}|${k.id}" />
                </div>
                <div class="thresholds-mini">
                  <span>الأدنى: ${k.min}</span>
                  <span>المستهدف: ${k.target}</span>
                  <span>فوق المستهدف: ${k.up}</span>
                </div>
              </div>
              <div style="display:flex; flex-direction:column; align-items:flex-end; gap:6px;">
                <span class="tier-pill tier-${ev.tier}">${esc(ev.tierLabel)}</span>
                <button class="btn btn-outline btn-xs" data-log-kpi="${g.id}|${k.id}">+ سجل إنجاز (${(k.logs || []).length})</button>
              </div>
            </div>`;
          })
          .join("");

        return `
        <div class="goal-card">
          <div class="goal-card-header">
            <div class="goal-head-main">
              <div class="goal-num-badge">${gi + 1}</div>
              <div>
                <h3 class="goal-title-text">${esc(g.name)}</h3>
                <span class="goal-cat-pill">وزن الهدف: ${gWeight}%</span>
              </div>
            </div>
          </div>
          <div>${rows}</div>
        </div>`;
      })
      .join("");
  }

  /* ==================== VIEW 4: EVIDENCE VAULT ==================== */
  async function renderEvidenceView() {
    const profile = getActiveProfile();
    const goals = profile.goals || [];

    // Ensure valid selection
    let foundGoal = goals.find((g) => g.id === selectedEvidenceTarget.goalId) || goals[0];
    let foundKpi = foundGoal ? (foundGoal.kpis || []).find((k) => k.id === selectedEvidenceTarget.kpiId) || (foundGoal.kpis || [])[0] : null;
    if (foundGoal && foundKpi) {
      selectedEvidenceTarget = { goalId: foundGoal.id, kpiId: foundKpi.id };
    }

    const treeEl = document.getElementById("evidenceKpiTree");
    treeEl.innerHTML = goals
      .map((g, gi) => {
        const kBtns = (g.kpis || [])
          .map((k, ki) => {
            const isAct = foundKpi && k.id === foundKpi.id;
            return `
            <button class="tree-kpi-btn ${isAct ? "active" : ""}" data-select-ev="${g.id}|${k.id}">
              <span class="tree-kpi-text">${ki + 1}. ${esc(k.resultName.slice(0, 68))}${k.resultName.length > 68 ? "..." : ""}</span>
              <span class="tree-count">${(k.evidences || []).length}</span>
            </button>`;
          })
          .join("");
        return `<div><div class="tree-goal-head">الهدف (${gi + 1}): ${esc(g.name.slice(0, 56))}${g.name.length > 56 ? "..." : ""}</div>${kBtns}</div>`;
      })
      .join("");

    const detail = document.getElementById("evidenceDetailPanel");
    if (!foundGoal || !foundKpi) {
      detail.innerHTML = `<div class="empty-state">أضف أهدافاً ومؤشرات أولاً لتبدأ بإرفاق الشواهد.</div>`;
      return;
    }

    const gIdx = goals.indexOf(foundGoal) + 1;
    const kIdx = foundGoal.kpis.indexOf(foundKpi) + 1;
    const suggested = foundKpi.suggestedEvidence || [];

    detail.innerHTML = `
      <div class="card-header">
        <div>
          <span class="goal-cat-pill" style="margin-bottom:6px;">الهدف ${gIdx} • المؤشر ${kIdx} • الوزن ${foundKpi.weight}%</span>
          <h3 class="card-title">${esc(foundKpi.resultName)}</h3>
          <p class="card-desc">المستهدف: ${foundKpi.target} (${esc(foundKpi.indicatorType)}) • المحقق فعلياً: ${foundKpi.actual}</p>
        </div>
      </div>

      ${
        suggested.length
          ? `<div class="suggested-box">
              <strong>💡 شواهد حقيقية مقترحة لتوثيق هذا المؤشر:</strong>
              <ul style="margin:6px 0 0; padding-right:18px;">${suggested.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
            </div>`
          : ""
      }

      <div class="field-capture-bar">
        <button class="capture-action-btn primary-cap" id="btnCapPhoto"><span class="capture-action-icon">📸</span>التقاط صورة (كاميرا)</button>
        <button class="capture-action-btn" id="btnCapVideo"><span class="capture-action-icon">🎥</span>تصوير فيديو</button>
        <button class="capture-action-btn" id="btnCapMic"><span class="capture-action-icon">🎙️</span>تسجيل صوتي (ميكروفون)</button>
        <button class="capture-action-btn" id="btnCapGallery"><span class="capture-action-icon">📎</span>استوديو / ملفات</button>
      </div>
      <input type="file" id="evCamPhoto" accept="image/*" capture="environment" hidden />
      <input type="file" id="evCamVideo" accept="video/*" capture="environment" hidden />
      <input type="file" id="evMicFallback" accept="audio/*" capture hidden />

      <div class="dropzone" id="evDropzone">
        <div class="dropzone-title">📎 أو اسحب ملفات الشواهد الحقيقية وأفلتها هنا</div>
        <div class="dropzone-sub">يدعم الصور والفيديو والتسجيلات الصوتية ومستندات PDF وWord وExcel — تُحفظ منظّمة في مجلد المؤشر</div>
        <input type="file" id="evFileInput" multiple accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" hidden />
      </div>

      <div class="card-subhead">الشواهد المرفقة لهذا المؤشر (${(foundKpi.evidences || []).length})</div>
      <div class="evidence-cards-grid" id="evCardsGrid">
        ${(foundKpi.evidences || []).length ? "" : `<div class="empty-state" style="grid-column:1/-1;">لم يتم إرفاق شواهد لهذا المؤشر بعد.</div>`}
      </div>
    `;

    // Bind Field Capture Buttons (Camera / Video / Mic / Files)
    const camPhoto = document.getElementById("evCamPhoto");
    const camVideo = document.getElementById("evCamVideo");
    const micFallback = document.getElementById("evMicFallback");
    const fi = document.getElementById("evFileInput");

    document.getElementById("btnCapPhoto").onclick = () => camPhoto.click();
    document.getElementById("btnCapVideo").onclick = () => camVideo.click();
    document.getElementById("btnCapGallery").onclick = () => fi.click();
    document.getElementById("btnCapMic").onclick = () => openAudioRecorderModal(foundGoal, foundKpi, gIdx, kIdx, micFallback);

    [camPhoto, camVideo, micFallback, fi].forEach((inp) => {
      inp.onchange = () => {
        if (inp.files.length) handleEvidenceFilesSelected(inp.files, foundGoal, foundKpi, gIdx, kIdx);
        inp.value = "";
      };
    });

    // Bind Dropzone
    const dz = document.getElementById("evDropzone");
    dz.onclick = () => fi.click();
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add("dragover"); };
    dz.ondragleave = () => dz.classList.remove("dragover");
    dz.ondrop = (e) => {
      e.preventDefault();
      dz.classList.remove("dragover");
      if (e.dataTransfer.files.length) handleEvidenceFilesSelected(e.dataTransfer.files, foundGoal, foundKpi, gIdx, kIdx);
    };

    // Populate Evidence Cards with rich media previews
    const grid = document.getElementById("evCardsGrid");
    for (const ev of foundKpi.evidences || []) {
      const url = await Storage.getEvidenceUrl(ev);
      const mime = ev.mimeType || "";
      const isImg = mime.startsWith("image/");
      const isVid = mime.startsWith("video/");
      const isAud = mime.startsWith("audio/");
      const ext = (ev.filename || "FILE").split(".").pop().toUpperCase().slice(0, 5);
      let mediaHtml = `<div class="ev-file-badge">📄<span>${esc(ext)}</span></div>`;
      if (isImg && url) {
        mediaHtml = `<img src="${url}" alt="${esc(ev.title)}" />`;
      } else if (isVid && url) {
        mediaHtml = `<video src="${url}" controls preload="metadata"></video>`;
      } else if (isAud && url) {
        mediaHtml = `<div class="ev-audio-wrap"><span style="font-size:26px;">🎙️</span><audio src="${url}" controls></audio></div>`;
      }

      const card = document.createElement("div");
      card.className = "evidence-card";
      card.innerHTML = `
        <div class="ev-preview" data-preview-url="${esc(url || "")}" data-preview-img="${isImg ? "1" : "0"}" data-preview-title="${esc(ev.title || ev.filename)}">
          ${mediaHtml}
        </div>
        <div class="ev-body">
          <div class="ev-title">${esc(ev.title || ev.filename)}</div>
          <div class="ev-meta">${esc(ev.date || "")} • ${esc(ev.semester || "")}${ev.source === "mobile-qr" ? " • 📱 من الهاتف" : ""}</div>
          ${ev.notes ? `<div class="ev-meta">${esc(ev.notes)}</div>` : ""}
          <div class="ev-actions">
            ${url ? `<a class="btn btn-outline btn-xs" href="${url}" download="${esc(ev.filename || "evidence")}" style="text-decoration:none;">تنزيل</a>` : ""}
            <button class="btn btn-danger-outline btn-xs" data-del-ev="${foundGoal.id}|${foundKpi.id}|${ev.id}">حذف</button>
          </div>
        </div>`;
      grid.appendChild(card);
    }
  }

  function handleEvidenceFilesSelected(fileList, goal, kpi, gIdx, kIdx) {
    const files = Array.from(fileList);
    const today = new Date().toISOString().slice(0, 10);
    const defaultTitle = files.length === 1 ? files[0].name.replace(/\.[^.]+$/, "") : `${files.length} ملفات شواهد`;

    openModal({
      title: `توثيق وإرفاق ${files.length === 1 ? "شاهد" : files.length + " شواهد"}`,
      bodyHtml: `
        <div class="field-group">
          <label class="field-label">عنوان الشاهد</label>
          <input class="input" id="mEvTitle" value="${esc(defaultTitle)}" />
        </div>
        <div class="field-grid-2">
          <div class="field-group">
            <label class="field-label">تاريخ التنفيذ الفعلي</label>
            <input class="input" type="date" id="mEvDate" value="${today}" />
          </div>
          <div class="field-group">
            <label class="field-label">الفصل الدراسي</label>
            <select class="select" id="mEvSem">
              <option value="الفصل الأول">الفصل الأول</option>
              <option value="الفصل الثاني">الفصل الثاني</option>
            </select>
          </div>
        </div>
        <div class="field-group">
          <label class="field-label">وصف مختصر للأثر / الملاحظة (اختياري)</label>
          <textarea class="textarea" id="mEvNotes" placeholder="مثال: كشف حضور وتوقيعات المعلمين للورشة المنفذة في المختبر..."></textarea>
        </div>`,
      footerHtml: `
        <button class="btn btn-outline" id="mCancel">إلغاء</button>
        <button class="btn btn-primary" id="mSaveEv">حفظ الشاهد</button>`,
      onMount: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mSaveEv").onclick = async () => {
          const titleBase = document.getElementById("mEvTitle").value.trim();
          const date = document.getElementById("mEvDate").value;
          const semester = document.getElementById("mEvSem").value;
          const notes = document.getElementById("mEvNotes").value.trim();
          const profile = getActiveProfile();

          for (let i = 0; i < files.length; i++) {
            const f = files[i];
            const dataUrl = await new Promise((res, rej) => {
              const r = new FileReader();
              r.onload = () => res(r.result);
              r.onerror = rej;
              r.readAsDataURL(f);
            });
            const evId = uid("ev");
            const saved = await Storage.saveEvidenceFile({
              profileName: profile.employeeName,
              goalIndex: gIdx,
              kpiIndex: kIdx,
              evidenceId: evId,
              filename: f.name,
              mimeType: f.type,
              dataUrl
            });
            kpi.evidences = kpi.evidences || [];
            kpi.evidences.push({
              id: evId,
              title: files.length === 1 ? (titleBase || f.name) : `${titleBase} (${i + 1})`,
              filename: f.name,
              mimeType: f.type || "application/octet-stream",
              date,
              semester,
              notes,
              ...saved
            });
          }
          closeModal();
          persist();
          toast(`تم حفظ ${files.length} شاهد بنجاح ${Storage.isDesktopMode() ? "على القرص الصلب" : ""}`);
        };
      }
    });
  }

  /* ==================== VIEW 5: INITIATIVES ==================== */
  function renderInitiativesView() {
    const profile = getActiveProfile();
    const list = profile.initiatives || [];
    const el = document.getElementById("initiativesContainer");

    if (!list.length) {
      el.innerHTML = `<div class="card empty-state" style="grid-column:1/-1;">لا توجد مبادرات مسجلة بعد. اضغط «+ مبادرة جديدة» أو أضف مبادرة «رفيق إجادة».</div>`;
      return;
    }

    el.innerHTML = list
      .map(
        (init) => `
      <div class="card">
        <div class="init-card-head">
          <div>
            <span class="kpi-badge badge-gold" style="margin-bottom:6px; display:inline-block;">${esc(init.status || "مبادرة تطويرية")}</span>
            <h3 class="card-title">${esc(init.title)}</h3>
            <div class="card-desc">${esc(init.type || "")}</div>
          </div>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-outline btn-xs" data-edit-init="${init.id}">تعديل</button>
            <button class="btn btn-danger-outline btn-xs" data-del-init="${init.id}">حذف</button>
          </div>
        </div>
        <div class="init-section">
          <div class="init-section-label">صياغة الهدف (SMART)</div>
          <div>${esc(init.smartStatement)}</div>
        </div>
        <div class="init-section">
          <div class="init-section-label">التوصيف التنفيذي</div>
          <div>${esc(init.description)}</div>
        </div>
        <div class="init-section">
          <div class="init-section-label">المبررات وخطة التنفيذ</div>
          <div>${esc(init.justifications)}<br/><span style="color:var(--text-muted);">${esc(init.phases)}</span></div>
        </div>
        <div class="init-section">
          <div class="init-section-label">مؤشرات قياس الأثر</div>
          <div>${esc(init.impactKpis)}</div>
        </div>
      </div>`
      )
      .join("");
  }

  /* ==================== VIEW 6: VISITS ==================== */
  function renderVisitsView() {
    const profile = getActiveProfile();
    const list = profile.visits || [];
    const el = document.getElementById("visitsContainer");

    if (!list.length) {
      el.innerHTML = `<div class="card empty-state" style="grid-column:1/-1;">لم تُسجل زيارات إشرافية بعد. اضغط «+ تسجيل زيارة جديدة».</div>`;
      return;
    }

    el.innerHTML = list
      .map(
        (v) => `
      <div class="card">
        <div class="init-card-head">
          <div>
            <span class="kpi-badge badge-emerald" style="margin-bottom:6px; display:inline-block;">${esc(v.date)} • ${esc(v.status || "مرتبطة بالأهداف")}</span>
            <h3 class="card-title">${esc(v.visitorName)}</h3>
            <div class="card-desc">${esc(v.visitorRole)} • الهدف المرتبط: <strong>${esc(v.linkedGoal)}</strong></div>
          </div>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-outline btn-xs" data-edit-visit="${v.id}">تعديل</button>
            <button class="btn btn-danger-outline btn-xs" data-del-visit="${v.id}">حذف</button>
          </div>
        </div>
        <div class="init-section">
          <div class="init-section-label">ملخص التقييم ونقاط القوة</div>
          <div>${esc(v.summary)}</div>
        </div>
        <div class="init-section">
          <div class="init-section-label">التوصيات وفرص التحسين المدمجة في إجادة</div>
          <div>${esc(v.recommendations)}</div>
        </div>
      </div>`
      )
      .join("");
  }

  /* ==================== CRUD MODALS ==================== */
  function openGoalModal(existingGoal = null) {
    openModal({
      title: existingGoal ? "تعديل الهدف الفردي" : "إضافة هدف فردي جديد",
      bodyHtml: `
        <div class="field-group">
          <label class="field-label">نص الهدف الفردي</label>
          <textarea class="textarea" id="mGoalName" placeholder="صُغ هدفاً واضحاً ومرتبطاً بعملك ومهامك...">${esc(existingGoal ? existingGoal.name : "")}</textarea>
        </div>
        <div class="field-group">
          <label class="field-label">تصنيف الهدف (GoalCategory)</label>
          <select class="select" id="mGoalCat">
            ${GOAL_CATEGORIES.map((c) => `<option value="${esc(c)}" ${existingGoal && existingGoal.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
          </select>
        </div>`,
      footerHtml: `<button class="btn btn-outline" id="mCancel">إلغاء</button><button class="btn btn-primary" id="mSaveGoal">حفظ الهدف</button>`,
      onMount: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mSaveGoal").onclick = () => {
          const name = document.getElementById("mGoalName").value.trim();
          const category = document.getElementById("mGoalCat").value;
          if (!name) return toast("يرجى كتابة نص الهدف.", true);
          const profile = getActiveProfile();
          if (existingGoal) {
            existingGoal.name = name;
            existingGoal.category = category;
          } else {
            profile.goals.push({ id: uid("g"), name, category, kpis: [] });
          }
          closeModal();
          persist();
          toast(existingGoal ? "تم تحديث الهدف." : "تم إضافة الهدف الجديد.");
        };
      }
    });
  }

  function openKpiModal(goal, existingKpi = null) {
    openModal({
      title: existingKpi ? "تعديل النتيجة الرئيسية (المؤشر)" : "إضافة نتيجة رئيسية قابلة للقياس",
      bodyHtml: `
        <div class="field-group">
          <label class="field-label">نص النتيجة الرئيسية (ResultName)</label>
          <textarea class="textarea" id="mKpiName" placeholder="اكتب مؤشراً واضحاً وقابلاً للقياس...">${esc(existingKpi ? existingKpi.resultName : "")}</textarea>
        </div>
        <div class="field-grid-2">
          <div class="field-group">
            <label class="field-label">نوع المؤشر (IndicatorType)</label>
            <select class="select" id="mKpiType">
              ${INDICATOR_TYPES.map((t) => `<option value="${t}" ${existingKpi && existingKpi.indicatorType === t ? "selected" : ""}>${t}</option>`).join("")}
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">الوزن النسبي % (ResultWeight)</label>
            <input class="input" type="number" min="1" max="100" id="mKpiWeight" value="${existingKpi ? existingKpi.weight : 10}" />
          </div>
        </div>
        <div class="field-grid-4">
          <div class="field-group">
            <label class="field-label">الحد الأدنى</label>
            <input class="input" type="number" id="mKpiMin" value="${existingKpi ? existingKpi.min : 1}" />
          </div>
          <div class="field-group">
            <label class="field-label">المستهدف</label>
            <input class="input" type="number" id="mKpiTarget" value="${existingKpi ? existingKpi.target : 2}" />
          </div>
          <div class="field-group">
            <label class="field-label">فوق المستهدف</label>
            <input class="input" type="number" id="mKpiUp" value="${existingKpi ? existingKpi.up : 3}" />
          </div>
          <div class="field-group">
            <label class="field-label">المحقق حالياً</label>
            <input class="input" type="number" id="mKpiActual" value="${existingKpi ? existingKpi.actual : 0}" />
          </div>
        </div>
        <div class="field-group">
          <label class="field-label">الشواهد المقترحة (سطر لكل شاهد)</label>
          <textarea class="textarea" id="mKpiSug" placeholder="مثال: كشف الحضور الموقع">${esc((existingKpi?.suggestedEvidence || []).join("\n"))}</textarea>
        </div>`,
      footerHtml: `<button class="btn btn-outline" id="mCancel">إلغاء</button><button class="btn btn-primary" id="mSaveKpi">حفظ المؤشر</button>`,
      onMount: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mSaveKpi").onclick = () => {
          const resultName = document.getElementById("mKpiName").value.trim();
          if (!resultName) return toast("يرجى كتابة نص النتيجة الرئيسية.", true);
          const data = {
            resultName,
            indicatorType: document.getElementById("mKpiType").value,
            weight: Number(document.getElementById("mKpiWeight").value) || 0,
            min: Number(document.getElementById("mKpiMin").value) || 0,
            target: Number(document.getElementById("mKpiTarget").value) || 0,
            up: Number(document.getElementById("mKpiUp").value) || 0,
            actual: Number(document.getElementById("mKpiActual").value) || 0,
            suggestedEvidence: document.getElementById("mKpiSug").value.split("\n").map((s) => s.trim()).filter(Boolean)
          };
          if (existingKpi) {
            Object.assign(existingKpi, data);
          } else {
            goal.kpis.push({ id: uid("k"), ...data, logs: [], evidences: [] });
          }
          closeModal();
          persist();
          toast("تم حفظ النتيجة الرئيسية.");
        };
      }
    });
  }

  function openLogModal(kpi) {
    const today = new Date().toISOString().slice(0, 10);
    const logsHtml = (kpi.logs || []).length
      ? (kpi.logs || [])
          .map(
            (l) => `
          <div class="feed-item">
            <div><strong>${esc(l.date)} (${esc(l.semester)})</strong>: ${esc(l.note)}</div>
          </div>`
          )
          .join("")
      : `<div style="font-size:12.5px; color:var(--text-muted);">لا توجد سجلات متابعة لهذا المؤشر بعد.</div>`;

    openModal({
      title: "سجل الإنجاز والمتابعة المرحلية",
      bodyHtml: `
        <div style="font-size:13px; font-weight:700; color:var(--ej-primary);">${esc(kpi.resultName)}</div>
        <div class="field-grid-2">
          <div class="field-group"><label class="field-label">التاريخ</label><input class="input" type="date" id="mLogDate" value="${today}" /></div>
          <div class="field-group"><label class="field-label">الفصل</label><select class="select" id="mLogSem"><option>الفصل الأول</option><option>الفصل الثاني</option></select></div>
        </div>
        <div class="field-group">
          <label class="field-label">وصف الإنجاز الفعلي المنفّذ</label>
          <textarea class="textarea" id="mLogNote" placeholder="مثال: تم تنفيذ الورشة الأولى بحضور 14 معلماً..."></textarea>
        </div>
        <div class="divider"></div>
        <div class="card-subhead">السجلات السابقة</div>
        <div class="recent-feed">${logsHtml}</div>`,
      footerHtml: `<button class="btn btn-outline" id="mCancel">إغلاق</button><button class="btn btn-primary" id="mSaveLog">+ إضافة للسجل</button>`,
      onMount: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mSaveLog").onclick = () => {
          const note = document.getElementById("mLogNote").value.trim();
          if (!note) return toast("اكتب وصف الإنجاز أولاً.", true);
          kpi.logs = kpi.logs || [];
          kpi.logs.unshift({
            id: uid("lg"),
            date: document.getElementById("mLogDate").value,
            semester: document.getElementById("mLogSem").value,
            note
          });
          closeModal();
          persist();
          toast("تمت إضافة سجل المتابعة.");
        };
      }
    });
  }

  function openRoleTemplatesModal() {
    openModal({
      title: "مكتبة قوالب أهداف إجادة للوظائف التربوية (100%)",
      bodyHtml: `
        <p style="margin:0; font-size:13px; color:var(--text-secondary);">اختر قالباً جاهزاً ومتوازناً (مجموع الأوزان 100%) لاستبدال أو بناء أهداف الملف الحالي فوراً — مثالي للمعلمين عند مشاركة التطبيق:</p>
        ${ROLE_TEMPLATES.map(
          (tpl) => `
          <div class="template-card">
            <div>
              <div style="font-weight:800; font-size:14px;">${esc(tpl.title)}</div>
              <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">${esc(tpl.desc)}</div>
            </div>
            <button class="btn btn-primary btn-sm" data-apply-tpl="${tpl.id}">تطبيق القالب</button>
          </div>`
        ).join("")}`,
      footerHtml: `<button class="btn btn-outline" id="mCancel">إغلاق</button>`,
      onMount: (root) => {
        document.getElementById("mCancel").onclick = closeModal;
        root.querySelectorAll("[data-apply-tpl]").forEach((btn) => {
          btn.onclick = async () => {
            const tpl = ROLE_TEMPLATES.find((t) => t.id === btn.dataset.applyTpl);
            if (!tpl) return;
            const ok = await appConfirm({
              title: "تطبيق قالب الأهداف",
              message: `سيتم استبدال أهداف الملف الحالي بقالب «${tpl.title}» (100% متوازن). هل تريد المتابعة؟`,
              confirmText: "تطبيق القالب"
            });
            if (!ok) return;
            const profile = getActiveProfile();
            profile.goals = tpl.goals.map((g) => ({
              id: uid("g"),
              name: g.name,
              category: g.category,
              kpis: g.kpis.map((k) => ({
                id: uid("k"),
                ...k,
                actual: 0,
                logs: [],
                evidences: []
              }))
            }));
            closeModal();
            persist();
            toast(`تم تطبيق قالب ${tpl.title} بنجاح.`);
          };
        });
      }
    });
  }

  function openProfileManagerModal() {
    const active = getActiveProfile();
    openModal({
      title: "إدارة وتبديل ملفات الموظفين (المعلمون والفنيون)",
      bodyHtml: `
        <div class="card-subhead">الملفات المحفوظة على هذا الجهاز (${state.profiles.length})</div>
        <div style="display:flex; flex-direction:column; gap:8px;">
          ${state.profiles
            .map(
              (p) => `
            <div class="profile-item-row ${p.id === active.id ? "active" : ""}">
              <div>
                <div style="font-weight:800;">${esc(p.employeeName)}</div>
                <div style="font-size:12px; color:var(--text-muted);">${esc(p.jobTitle)} • ${esc(p.schoolName)} • ${esc(p.academicYear)}</div>
              </div>
              <div style="display:flex; gap:6px;">
                ${p.id === active.id ? `<span class="kpi-badge badge-emerald">نشط</span>` : `<button class="btn btn-primary btn-xs" data-switch-prof="${p.id}">فتح</button>`}
                <button class="btn btn-outline btn-xs" data-edit-prof="${p.id}">تعديل البيانات</button>
                ${state.profiles.length > 1 ? `<button class="btn btn-danger-outline btn-xs" data-del-prof="${p.id}">حذف</button>` : ""}
              </div>
            </div>`
            )
            .join("")}
        </div>
        <div class="divider"></div>
        <button class="btn btn-gold" id="mNewProfileBtn" style="width:100%;">+ إنشاء ملف موظف / معلم جديد</button>`,
      footerHtml: `<button class="btn btn-outline" id="mCancel">إغلاق</button>`,
      onMount: (root) => {
        document.getElementById("mCancel").onclick = closeModal;
        root.querySelectorAll("[data-switch-prof]").forEach((b) => {
          b.onclick = () => {
            state.activeProfileId = b.dataset.switchProf;
            selectedEvidenceTarget = { goalId: null, kpiId: null };
            closeModal();
            persist();
            toast("تم تبديل ملف الموظف بنجاح.");
          };
        });
        root.querySelectorAll("[data-edit-prof]").forEach((b) => {
          b.onclick = () => {
            const prof = state.profiles.find((x) => x.id === b.dataset.editProf);
            if (prof) openProfileEditModal(prof);
          };
        });
        root.querySelectorAll("[data-del-prof]").forEach((b) => {
          b.onclick = async () => {
            const ok = await appConfirm({ title: "حذف ملف موظف", message: "هل أنت متأكد من حذف هذا الملف نهائياً؟", confirmText: "نعم، احذف", danger: true });
            if (!ok) return;
            state.profiles = state.profiles.filter((x) => x.id !== b.dataset.delProf);
            state.activeProfileId = state.profiles[0].id;
            closeModal();
            persist();
            toast("تم حذف الملف.");
          };
        });
        document.getElementById("mNewProfileBtn").onclick = () => openProfileEditModal(null);
      }
    });
  }

  function openProfileEditModal(prof = null) {
    openModal({
      title: prof ? "تعديل بيانات الموظف والمدرسة" : "إنشاء ملف موظف جديد",
      bodyHtml: `
        <div class="field-grid-2">
          <div class="field-group"><label class="field-label">الاسم الكامل للموظف</label><input class="input" id="mpName" value="${esc(prof?.employeeName || "")}" placeholder="الاسم الثلاثي والقبيلة" /></div>
          <div class="field-group"><label class="field-label">المسمى الوظيفي</label><input class="input" id="mpJob" value="${esc(prof?.jobTitle || "معلم مادة")}" /></div>
        </div>
        <div class="field-grid-2">
          <div class="field-group"><label class="field-label">المدرسة / الجهة</label><input class="input" id="mpSchool" value="${esc(prof?.schoolName || "")}" placeholder="اكتب اسم مدرستك أو جهة عملك" /></div>
          <div class="field-group"><label class="field-label">المحافظة التعليمية</label><input class="input" id="mpGov" value="${esc(prof?.governorate || "")}" placeholder="مثال: محافظة جنوب الباطنة" /></div>
        </div>
        <div class="field-grid-2">
          <div class="field-group"><label class="field-label">العام الدراسي / الدورة</label><input class="input" id="mpYear" value="${esc(prof?.academicYear || "2026 / 2027م")}" /></div>
          <div class="field-group"><label class="field-label">المسؤول المباشر (مدير المدرسة)</label><input class="input" id="mpMgr" value="${esc(prof?.directManager || "")}" /></div>
        </div>
        <div class="field-group"><label class="field-label">المشرف المختص</label><input class="input" id="mpSup" value="${esc(prof?.supervisor || "")}" /></div>
        ${
          !prof
            ? `<div class="field-group">
                <label class="field-label">قالب الأهداف الابتدائي (100%)</label>
                <select class="select" id="mpTpl">
                  ${ROLE_TEMPLATES.map((t) => `<option value="${t.id}">${esc(t.title)}</option>`).join("")}
                  <option value="empty">ملف فارغ (أبني أهدافي من الصفر)</option>
                </select>
              </div>`
            : ""
        }`,
      footerHtml: `<button class="btn btn-outline" id="mCancel">إلغاء</button><button class="btn btn-primary" id="mSaveProf">حفظ البيانات</button>`,
      onMount: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mSaveProf").onclick = () => {
          const employeeName = document.getElementById("mpName").value.trim();
          if (!employeeName) return toast("يرجى إدخال اسم الموظف.", true);
          const fields = {
            employeeName,
            jobTitle: document.getElementById("mpJob").value.trim() || "معلم",
            schoolName: document.getElementById("mpSchool").value.trim(),
            governorate: document.getElementById("mpGov").value.trim(),
            ministry: "سلطنة عُمان — وزارة التعليم",
            academicYear: document.getElementById("mpYear").value.trim() || "2026 / 2027م",
            directManager: document.getElementById("mpMgr").value.trim(),
            supervisor: document.getElementById("mpSup").value.trim()
          };
          if (prof) {
            Object.assign(prof, fields);
          } else {
            const tplId = document.getElementById("mpTpl").value;
            const tpl = ROLE_TEMPLATES.find((t) => t.id === tplId);
            const newProf = {
              id: uid("prof"),
              ...fields,
              goals: tpl
                ? tpl.goals.map((g) => ({
                    id: uid("g"),
                    name: g.name,
                    category: g.category,
                    kpis: g.kpis.map((k) => ({ id: uid("k"), ...k, actual: 0, logs: [], evidences: [] }))
                  }))
                : [],
              initiatives: [],
              visits: []
            };
            state.profiles.push(newProf);
            state.activeProfileId = newProf.id;
            selectedEvidenceTarget = { goalId: null, kpiId: null };
          }
          closeModal();
          persist();
          toast(prof ? "تم تحديث بيانات الموظف." : "تم إنشاء ملف الموظف الجديد بنجاح.");
        };
      }
    });
  }

  function openInitiativeModal(existing = null) {
    openModal({
      title: existing ? "تعديل بطاقة المبادرة" : "إضافة بطاقة مبادرة تطويرية",
      bodyHtml: `
        <div class="field-grid-2">
          <div class="field-group"><label class="field-label">اسم المبادرة</label><input class="input" id="miTitle" value="${esc(existing?.title || "")}" /></div>
          <div class="field-group"><label class="field-label">حالة المبادرة</label><input class="input" id="miStatus" value="${esc(existing?.status || "قيد التطبيق الفعلي")}" /></div>
        </div>
        <div class="field-group"><label class="field-label">مجال / نوع المبادرة</label><input class="input" id="miType" value="${esc(existing?.type || "مبادرة تحول رقمي وتحسين عمل")}" /></div>
        <div class="field-group"><label class="field-label">صياغة الهدف بصيغة SMART</label><textarea class="textarea" id="miSmart">${esc(existing?.smartStatement || "")}</textarea></div>
        <div class="field-group"><label class="field-label">التوصيف التنفيذي</label><textarea class="textarea" id="miDesc">${esc(existing?.description || "")}</textarea></div>
        <div class="field-group"><label class="field-label">المبررات والتحديات التي تعالجها</label><textarea class="textarea" id="miJust">${esc(existing?.justifications || "")}</textarea></div>
        <div class="field-group"><label class="field-label">مراحل التنفيذ الزمنية</label><textarea class="textarea" id="miPhases">${esc(existing?.phases || "")}</textarea></div>
        <div class="field-group"><label class="field-label">مؤشرات قياس الأثر</label><textarea class="textarea" id="miKpis">${esc(existing?.impactKpis || "")}</textarea></div>`,
      footerHtml: `<button class="btn btn-outline" id="mCancel">إلغاء</button><button class="btn btn-primary" id="mSaveInit">حفظ المبادرة</button>`,
      onMount: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mSaveInit").onclick = () => {
          const title = document.getElementById("miTitle").value.trim();
          if (!title) return toast("أدخل اسم المبادرة.", true);
          const data = {
            title,
            status: document.getElementById("miStatus").value.trim(),
            type: document.getElementById("miType").value.trim(),
            smartStatement: document.getElementById("miSmart").value.trim(),
            description: document.getElementById("miDesc").value.trim(),
            justifications: document.getElementById("miJust").value.trim(),
            phases: document.getElementById("miPhases").value.trim(),
            impactKpis: document.getElementById("miKpis").value.trim()
          };
          const profile = getActiveProfile();
          profile.initiatives = profile.initiatives || [];
          if (existing) Object.assign(existing, data);
          else profile.initiatives.push({ id: uid("init"), ...data });
          closeModal();
          persist();
          toast("تم حفظ بطاقة المبادرة.");
        };
      }
    });
  }

  function openVisitModal(existing = null) {
    const today = new Date().toISOString().slice(0, 10);
    openModal({
      title: existing ? "تعديل سجل الزيارة" : "تسجيل زيارة إشرافية / إدارية",
      bodyHtml: `
        <div class="field-grid-2">
          <div class="field-group"><label class="field-label">اسم الزائر</label><input class="input" id="mvName" value="${esc(existing?.visitorName || "")}" /></div>
          <div class="field-group"><label class="field-label">الصفة الوظيفية</label><input class="input" id="mvRole" value="${esc(existing?.visitorRole || "مشرف تربوي / مدير المدرسة")}" /></div>
        </div>
        <div class="field-grid-2">
          <div class="field-group"><label class="field-label">تاريخ الزيارة</label><input class="input" type="date" id="mvDate" value="${esc(existing?.date || today)}" /></div>
          <div class="field-group"><label class="field-label">الهدف المرتبط</label><input class="input" id="mvGoal" value="${esc(existing?.linkedGoal || "الهدف 1 + الهدف 2")}" /></div>
        </div>
        <div class="field-group"><label class="field-label">ملخص التقييم ونقاط القوة</label><textarea class="textarea" id="mvSum">${esc(existing?.summary || "")}</textarea></div>
        <div class="field-group"><label class="field-label">أبرز التوصيات وفرص التحسين</label><textarea class="textarea" id="mvRec">${esc(existing?.recommendations || "")}</textarea></div>`,
      footerHtml: `<button class="btn btn-outline" id="mCancel">إلغاء</button><button class="btn btn-primary" id="mSaveVis">حفظ الزيارة</button>`,
      onMount: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mSaveVis").onclick = () => {
          const visitorName = document.getElementById("mvName").value.trim();
          if (!visitorName) return toast("أدخل اسم الزائر.", true);
          const data = {
            visitorName,
            visitorRole: document.getElementById("mvRole").value.trim(),
            date: document.getElementById("mvDate").value,
            linkedGoal: document.getElementById("mvGoal").value.trim(),
            summary: document.getElementById("mvSum").value.trim(),
            recommendations: document.getElementById("mvRec").value.trim(),
            status: "مُدمجة في خطة الأهداف"
          };
          const profile = getActiveProfile();
          profile.visits = profile.visits || [];
          if (existing) Object.assign(existing, data);
          else profile.visits.unshift({ id: uid("vis"), ...data });
          closeModal();
          persist();
          toast("تم حفظ سجل الزيارة.");
        };
      }
    });
  }

  /* ==================== LIVE VOICE RECORDER MODAL (MICROPHONE) ==================== */
  function openAudioRecorderModal(goal, kpi, gIdx, kIdx, fallbackInput) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      if (fallbackInput) fallbackInput.click();
      else toast("المتصفح لا يدعم التسجيل المباشر — استخدم زر رفع الملفات.", true);
      return;
    }

    let mediaRecorder = null;
    let stream = null;
    let chunks = [];
    let recordedBlob = null;
    let sec = 0;
    let tId = null;

    function stopHardware() {
      clearInterval(tId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
    }

    openModal({
      title: "🎙️ تسجيل شاهد أو ملاحظة صوتية بالميكروفون",
      bodyHtml: `
        <div class="rec-stage">
          <div id="recIndicator" style="display:none; align-items:center; gap:8px; font-weight:800; color:#DC2626;"><span class="rec-pulse"></span> جارٍ التسجيل الآن...</div>
          <div class="rec-timer" id="recTimer">00:00</div>
          <div style="display:flex; gap:10px;">
            <button class="btn btn-primary" id="btnRecStart">● بدء التسجيل</button>
            <button class="btn btn-danger-outline" id="btnRecStop" disabled>■ إيقاف</button>
          </div>
          <audio id="recPreviewAudio" controls style="width:100%; display:none; margin-top:8px;"></audio>
        </div>
        <div class="field-group">
          <label class="field-label">عنوان التسجيل الصوتي</label>
          <input class="input" id="recTitle" value="مذكرة صوتية ميدانية — ${new Date().toISOString().slice(0, 10)}" />
        </div>`,
      footerHtml: `<button class="btn btn-outline" id="mCancel">إلغاء</button><button class="btn btn-gold" id="btnRecSave" disabled>حفظ التسجيل كشاهد</button>`,
      onMount: () => {
        const btnStart = document.getElementById("btnRecStart");
        const btnStop = document.getElementById("btnRecStop");
        const btnSave = document.getElementById("btnRecSave");
        const timerEl = document.getElementById("recTimer");
        const indEl = document.getElementById("recIndicator");
        const audioEl = document.getElementById("recPreviewAudio");

        document.getElementById("mCancel").onclick = () => { stopHardware(); closeModal(); };

        btnStart.onclick = async () => {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            chunks = [];
            recordedBlob = null;
            const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
            mediaRecorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
            mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
            mediaRecorder.onstop = () => {
              const finalMime = mediaRecorder.mimeType || "audio/webm";
              recordedBlob = new Blob(chunks, { type: finalMime });
              audioEl.src = URL.createObjectURL(recordedBlob);
              audioEl.style.display = "block";
              btnSave.disabled = false;
              stopHardware();
            };
            mediaRecorder.start();
            sec = 0;
            timerEl.textContent = "00:00";
            indEl.style.display = "flex";
            btnStart.disabled = true;
            btnStop.disabled = false;
            tId = setInterval(() => {
              sec++;
              const m = String(Math.floor(sec / 60)).padStart(2, "0");
              const s = String(sec % 60).padStart(2, "0");
              timerEl.textContent = `${m}:${s}`;
            }, 1000);
          } catch (err) {
            toast("تعذّر فتح الميكروفون (تأكد من منح الإذن): " + err.message, true);
            if (fallbackInput) fallbackInput.click();
          }
        };

        btnStop.onclick = () => {
          if (mediaRecorder && mediaRecorder.state !== "inactive") {
            mediaRecorder.stop();
          }
          indEl.style.display = "none";
          btnStart.disabled = false;
          btnStop.disabled = true;
        };

        btnSave.onclick = async () => {
          if (!recordedBlob) return;
          const ext = (recordedBlob.type || "").includes("mp4") ? "m4a" : "webm";
          const fname = `voice_${Date.now()}.${ext}`;
          const file = new File([recordedBlob], fname, { type: recordedBlob.type || "audio/webm" });
          const dataUrl = await new Promise((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(r.result);
            r.onerror = rej;
            r.readAsDataURL(file);
          });
          const profile = getActiveProfile();
          const evId = uid("ev");
          const saved = await Storage.saveEvidenceFile({
            profileName: profile.employeeName,
            goalIndex: gIdx,
            kpiIndex: kIdx,
            evidenceId: evId,
            filename: fname,
            mimeType: file.type,
            dataUrl
          });
          kpi.evidences = kpi.evidences || [];
          kpi.evidences.push({
            id: evId,
            title: document.getElementById("recTitle").value.trim() || "تسجيل صوتي",
            filename: fname,
            mimeType: file.type,
            date: new Date().toISOString().slice(0, 10),
            semester: "الفصل الأول",
            notes: `مدة التسجيل: ${timerEl.textContent}`,
            ...saved
          });
          stopHardware();
          closeModal();
          persist();
          toast("تم حفظ التسجيل الصوتي كشاهد بنجاح!");
        };
      }
    });
  }

  /* ==================== WI-FI QR PHONE-TO-PC BRIDGE MODAL ==================== */
  async function openPhoneQrBridgeModal() {
    if (!Storage.isDesktopMode()) {
      switchView("evidence");
      toast("أنت بالفعل على المتصفح/الهاتف — استخدم أزرار الكاميرا والفيديو والميكروفون مباشرةً من خزانة الشواهد!");
      return;
    }

    const res = await Storage.startMobileBridge();
    if (!res || !res.ok) {
      return toast("تعذّر تشغيل جسر الربط بالهاتف: " + (res?.error || "تأكد من تشغيل النسخة عبر Python"), true);
    }

    let lastCount = res.receivedCount || 0;

    openModal({
      title: "📱 ربط الهاتف بالكمبيوتر عبر QR للتوثيق الفوري",
      bodyHtml: `
        <div class="qr-modal-box">
          <div class="qr-live-pill"><span class="status-dot"></span> جسر الواي فاي نشط • تم استلام <span id="qrRecvCount">${lastCount}</span> ملف</div>
          <div class="qr-canvas-frame" id="qrContainer"></div>
          <div class="qr-url-box">${esc(res.url)}</div>
          <div style="text-align:right; width:100%; font-size:12.5px; color:var(--text-secondary); background:var(--bg-subtle); padding:12px 14px; border-radius:12px; border:1px solid var(--border-subtle);">
            <strong>خطوات التصوير السريع من هاتفك إلى كمبيوترك:</strong>
            <ol style="margin:6px 0 0; padding-right:18px;">
              <li>تأكد أن هاتفك والكمبيوتر متصلان بنفس شبكة الواي فاي (Wi-Fi).</li>
              <li>وجّه كاميرا هاتفك لمسح رمز QR أعلاه وافتح الرابط.</li>
              <li>اختر الهدف والمؤشر ثم التقط الصور أو الفيديو أو الملفات — <strong>ستصل وتُحفظ تلقائياً في مجلد الشواهد هنا!</strong></li>
            </ol>
          </div>
        </div>`,
      footerHtml: `
        <button class="btn btn-danger-outline" id="btnStopQrBridge">إيقاف الربط</button>
        <button class="btn btn-primary" id="mCancel">إغلاق النافذة</button>`,
      onMount: () => {
        const box = document.getElementById("qrContainer");
        if (window.QRCode) {
          new QRCode(box, { text: res.url, width: 204, height: 204, colorDark: "#023A4E", colorLight: "#FFFFFF" });
        } else {
          box.innerHTML = `<div style="padding:20px; font-size:12px;">افتح الرابط أدناه مباشرةً من هاتفك</div>`;
        }

        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("btnStopQrBridge").onclick = async () => {
          await Storage.stopMobileBridge();
          closeModal();
          toast("تم إيقاف جسر استقبال الهاتف بأمان.");
        };

        qrPollTimer = setInterval(async () => {
          const st = await Storage.getMobileBridgeStatus();
          if (st && st.ok && st.receivedCount > lastCount) {
            lastCount = st.receivedCount;
            const cntEl = document.getElementById("qrRecvCount");
            if (cntEl) cntEl.textContent = String(lastCount);
            state = await Storage.loadState();
            renderAll();
            toast(`📱 وصل شاهد جديد من الهاتف: ${st.lastReceived?.title || "ملف جديد"}`);
          }
        }, 2000);
      }
    });
  }

  /* ==================== IMAGE RESIZER FOR CUSTOM LOGO ==================== */
  function resizeLogoFileToDataUrl(file, maxW = 320) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(reader.result);
        img.onload = () => {
          const scale = Math.min(1, maxW / Math.max(img.width, img.height, 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/png"));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ==================== SETTINGS MODAL (CUSTOM LOGO, WEEKLY REMINDER, NEW YEAR ARCHIVE, FACTORY RESET) ==================== */
  function openSettingsModal() {
    const profile = getActiveProfile();
    if (!profile) return;
    const currentLogo = profile.customLogo || "assets/default-logo.png";
    const remCfg = getReminderConfig();
    const notifSupported = "Notification" in window;
    const notifPerm = notifSupported ? Notification.permission : "unsupported";
    const notifActive = notifPerm === "granted" && remCfg.notificationsEnabled;
    const dayOptions = WEEKDAY_LABELS.map(
      (label, idx) => `<option value="${idx}" ${remCfg.dayOfWeek === idx ? "selected" : ""}>كل ${label}</option>`
    ).join("");
    const hourOptions = [7, 8, 9, 10, 12, 16, 18, 20].map(
      (h) => `<option value="${h}" ${remCfg.hour === h ? "selected" : ""}>${formatReminderHour(h)}</option>`
    ).join("");

    openModal({
      title: "⚙ الإعدادات والشعار والتنبيه الأسبوعي والأرشفة",
      bodyHtml: `
        <div class="init-section" style="margin-top:0;">
          <div class="init-section-label">🖼️ شعار مدرستك أو جهتك الخاص</div>
          <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap; margin-top:8px;">
            <div style="width:68px; height:68px; border-radius:14px; background:#FFFFFF; border:2px solid var(--ej-primary); padding:6px; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
              <img id="setLogoPrev" src="${currentLogo}" alt="الشعار الحالي" style="max-width:100%; max-height:100%; object-fit:contain;" />
            </div>
            <div style="flex:1; min-width:200px;">
              <div style="font-size:12.5px; color:var(--text-secondary); margin-bottom:8px;">يظهر شعارك المخصّص في القائمة الجانبية وترويسة جميع التقارير الرسمية والقوالب المطبوعة (PDF / A4).</div>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" id="btnSetUploadLogo">رفع شعار خاص</button>
                <input type="file" id="setLogoInput" accept="image/*" hidden />
                ${profile.customLogo ? `<button type="button" class="btn btn-outline btn-sm" id="btnSetClearLogo">إزالة الشعار والعودة للافتراضي</button>` : ""}
              </div>
            </div>
          </div>
        </div>

        <div class="init-section">
          <div class="init-section-label">🔔 التنبيه الأسبوعي التشجيعي لتحقيق الأهداف</div>
          <div style="font-size:12.5px; color:var(--text-secondary); margin:6px 0 10px;">يُظهر لك التطبيق رسالة أسبوعية محفّزة مرتبطة بنسبة إنجازك الفعلية والشواهد المتبقية، مع إمكانية تفعيل إشعارات الجهاز أو إضافة موعد متكرر في تقويم هاتفك.</div>
          <label class="check-row" style="margin-bottom:10px; font-size:13px; font-weight:700;">
            <input type="checkbox" id="setWeeklyEnabled" ${remCfg.enabled ? "checked" : ""} /> تفعيل التنبيه الأسبوعي لتحقيق الأهداف
          </label>
          <div class="field-grid-2">
            <div class="field-group">
              <label class="field-label">يوم التذكير الأسبوعي</label>
              <select class="select" id="setWeeklyDay">${dayOptions}</select>
            </div>
            <div class="field-group">
              <label class="field-label">وقت التذكير</label>
              <select class="select" id="setWeeklyHour">${hourOptions}</select>
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
            ${
              notifSupported
                ? `<button type="button" class="btn ${notifActive ? "btn-outline" : "btn-primary"} btn-sm" id="btnSetEnableNotif">${notifActive ? "✓ إشعارات الجهاز مفعّلة" : "🔔 تفعيل إشعارات المتصفح / الجهاز"}</button>`
                : ""
            }
            <button type="button" class="btn btn-gold btn-sm" id="btnSetTestWeekly">✨ تجربة التنبيه الآن</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnSetDownloadIcs">📅 إضافة تذكير أسبوعي للتقويم (.ICS)</button>
          </div>
        </div>

        <div class="init-section">
          <div class="init-section-label">📅 أرشفة العام الحالي وبدء عام دراسي جديد</div>
          <div style="font-size:12.5px; color:var(--text-secondary); margin:6px 0 10px;">يبقى ملفك الحالي (${esc(profile.academicYear)}) محفوظاً كأرشيف يمكنك الرجوع له من «إدارة الملفات»، ويُفتح لك ملف جديد للعام القادم.</div>
          <div class="field-grid-2" style="align-items:end;">
            <div class="field-group">
              <label class="field-label">اسم العام الدراسي الجديد</label>
              <input class="input" id="setNewYear" value="2027 / 2028م" />
            </div>
            <button type="button" class="btn btn-gold" id="btnStartNewYear">📅 أرشفة وبدء العام الجديد</button>
          </div>
          <label class="check-row" style="margin-top:8px; font-size:12.5px;">
            <input type="checkbox" id="setCopyGoals" checked /> نسخ أهدافي الحالية للعام الجديد (مع تصفير الإنجاز والشواهد)
          </label>
        </div>

        <div class="init-section" style="border-color:rgba(180,35,24,0.3); background:var(--danger-bg);">
          <div class="init-section-label" style="color:var(--danger-text);">🔄 استعادة الوضع الافتراضي للبرنامج (تصفير كامل)</div>
          <div style="font-size:12.5px; color:var(--danger-text); margin:6px 0 10px;">سيؤدي هذا الخيار إلى مسح جميع الملفات والأهداف والشواهد المحفوظة محلياً على هذا الجهاز وإعادة التطبيق لحالته الخام الأولى. يُنصح بأخذ نسخة احتياطية (.JSON) أو (.ZIP) أولاً.</div>
          <button type="button" class="btn btn-danger-outline btn-sm" id="btnFactoryReset">🔄 استعادة الوضع الافتراضي الآن</button>
        </div>`,
      footerHtml: `<button class="btn btn-outline" id="mCancel">إغلاق</button>`,
      onMount: () => {
        document.getElementById("mCancel").onclick = closeModal;

        const saveWeeklySchedule = () => {
          const cfg = getReminderConfig();
          cfg.enabled = document.getElementById("setWeeklyEnabled").checked;
          cfg.dayOfWeek = Number(document.getElementById("setWeeklyDay").value) || 0;
          cfg.hour = Number(document.getElementById("setWeeklyHour").value) || 8;
          persist();
          toast(cfg.enabled ? `تم حفظ موعد التذكير: ${formatReminderSchedule(cfg)}` : "تم إيقاف التنبيه الأسبوعي.");
        };
        document.getElementById("setWeeklyEnabled").onchange = saveWeeklySchedule;
        document.getElementById("setWeeklyDay").onchange = saveWeeklySchedule;
        document.getElementById("setWeeklyHour").onchange = saveWeeklySchedule;

        const btnNotif = document.getElementById("btnSetEnableNotif");
        if (btnNotif) {
          btnNotif.onclick = async () => {
            await requestReminderNotificationPermission();
            openSettingsModal();
          };
        }

        document.getElementById("btnSetTestWeekly").onclick = async () => {
          const cfg = getReminderConfig();
          cfg.enabled = true;
          cfg.lastDismissedWeekKey = null;
          previewWeeklyReminder = true;
          persist();
          closeModal();
          switchView("dashboard");
          const sent = await sendWeeklyBrowserNotification(profile, evaluateProfile(profile), { force: true });
          toast(sent ? "تم إرسال التنبيه الأسبوعي على جهازك وعرضه في لوحة الأداء!" : "تم عرض بطاقة التنبيه الأسبوعي التشجيعي في لوحة الأداء.");
        };

        document.getElementById("btnSetDownloadIcs").onclick = () => {
          downloadWeeklyReminderIcs(profile, getReminderConfig());
        };

        const logoInput = document.getElementById("setLogoInput");
        document.getElementById("btnSetUploadLogo").onclick = () => logoInput.click();
        logoInput.onchange = async () => {
          if (!logoInput.files[0]) return;
          try {
            const dataUrl = await resizeLogoFileToDataUrl(logoInput.files[0], 320);
            profile.customLogo = dataUrl;
            document.getElementById("setLogoPrev").src = dataUrl;
            persist();
            toast("تم حفظ شعار مدرستك/جهتك وتطبيقه على الواجهة والتقارير!");
            openSettingsModal();
          } catch {
            toast("تعذّرت قراءة ملف الصورة.", true);
          }
        };

        const clearBtn = document.getElementById("btnSetClearLogo");
        if (clearBtn) {
          clearBtn.onclick = () => {
            profile.customLogo = null;
            persist();
            toast("تمت العودة للشعار الافتراضي.");
            openSettingsModal();
          };
        }

        document.getElementById("btnStartNewYear").onclick = () => {
          const newYear = document.getElementById("setNewYear").value.trim();
          if (!newYear) return toast("أدخل اسم العام الدراسي الجديد.", true);
          const copyGoals = document.getElementById("setCopyGoals").checked;
          const clonedGoals = copyGoals
            ? (profile.goals || []).map((g) => ({
                id: uid("g"),
                name: g.name,
                category: g.category,
                kpis: (g.kpis || []).map((k) => ({
                  id: uid("k"),
                  resultName: k.resultName,
                  indicatorType: k.indicatorType,
                  weight: k.weight,
                  min: k.min,
                  target: k.target,
                  up: k.up,
                  actual: 0,
                  suggestedEvidence: k.suggestedEvidence || [],
                  logs: [],
                  evidences: []
                }))
              }))
            : [];

          const newProf = {
            id: uid("prof"),
            employeeName: profile.employeeName,
            jobTitle: profile.jobTitle,
            schoolName: profile.schoolName,
            governorate: profile.governorate,
            ministry: profile.ministry,
            academicYear: newYear,
            directManager: profile.directManager,
            supervisor: profile.supervisor,
            customLogo: profile.customLogo || null,
            goals: clonedGoals,
            initiatives: [],
            visits: []
          };
          state.profiles.push(newProf);
          state.activeProfileId = newProf.id;
          selectedEvidenceTarget = { goalId: null, kpiId: null };
          closeModal();
          persist();
          toast(`تم أرشفة ${profile.academicYear} وفتح ملف العام الجديد ${newYear} بنجاح!`);
        };

        document.getElementById("btnFactoryReset").onclick = async () => {
          const ok1 = await appConfirm({
            title: "استعادة الوضع الافتراضي",
            message: "سيتم مسح جميع بياناتك وشواهدك المحفوظة محلياً وإعادة التطبيق لحالته الافتراضية الخام. هل أنت متأكد؟",
            confirmText: "متابعة التصفير",
            danger: true
          });
          if (!ok1) return;
          const ok2 = await appConfirm({
            title: "تأكيد نهائي",
            message: "لا يمكن التراجع بعد هذه الخطوة إلا إذا كان لديك نسخة احتياطية (.JSON). هل تريد التصفير الآن؟",
            confirmText: "نعم، صفّر التطبيق",
            danger: true
          });
          if (!ok2) return;
          state = await Storage.clearAllData();
          selectedEvidenceTarget = { goalId: null, kpiId: null };
          closeModal();
          showOnboardingIfNeeded();
          renderAll();
          toast("تمت استعادة الوضع الافتراضي للتطبيق بنجاح.");
        };
      }
    });
  }

  /* ==================== GLOBAL EVENT BINDINGS ==================== */
  function bindEvents() {
    // Sidebar & mobile bottom navigation
    document.querySelectorAll(".nav-item[data-view], .mbn-item[data-view]").forEach((btn) => {
      btn.onclick = () => switchView(btn.dataset.view);
    });
    const navSet = document.getElementById("navSettingsBtn");
    const repSet = document.getElementById("btnOpenSettingsFromReports");
    if (navSet) navSet.onclick = () => { setSidebarOpen(false); openSettingsModal(); };
    if (repSet) repSet.onclick = openSettingsModal;
    const mbnMore = document.getElementById("mbnMoreBtn");
    if (mbnMore) {
      mbnMore.onclick = () => {
        const isOpen = document.getElementById("sidebar").classList.contains("open");
        setSidebarOpen(!isOpen);
      };
    }
    const scrim = document.getElementById("sidebarScrim");
    if (scrim) scrim.onclick = () => setSidebarOpen(false);
    document.querySelectorAll("[data-goto]").forEach((btn) => {
      btn.onclick = () => switchView(btn.dataset.goto);
    });

    // Phone QR Bridge & PWA Install
    const qrBtnTop = document.getElementById("btnPhoneQrBridge");
    const qrBtnEv = document.getElementById("btnEvidenceQrBridge");
    if (qrBtnTop) qrBtnTop.onclick = openPhoneQrBridgeModal;
    if (qrBtnEv) qrBtnEv.onclick = openPhoneQrBridgeModal;

    const pwaBtn = document.getElementById("btnInstallPwa");
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredPwaPrompt = e;
      if (pwaBtn) pwaBtn.classList.remove("hidden");
    });
    if (pwaBtn) {
      pwaBtn.onclick = async () => {
        if (!deferredPwaPrompt) return;
        deferredPwaPrompt.prompt();
        const choice = await deferredPwaPrompt.userChoice;
        if (choice.outcome === "accepted") {
          pwaBtn.classList.add("hidden");
          toast("تم تثبيت «رفيق إجادة» كتطبيق على جهازك!");
        }
        deferredPwaPrompt = null;
      };
    }

    document.getElementById("mobileMenuBtn").onclick = () => {
      const isOpen = document.getElementById("sidebar").classList.contains("open");
      setSidebarOpen(!isOpen);
    };

    // Modal & Lightbox close
    document.getElementById("modalCloseBtn").onclick = closeModal;
    document.getElementById("modalBackdrop").onclick = (e) => {
      if (e.target.id === "modalBackdrop") closeModal();
    };
    document.getElementById("lightboxClose").onclick = () => document.getElementById("lightbox").classList.add("hidden");
    document.getElementById("lightbox").onclick = (e) => {
      if (e.target.id === "lightbox") document.getElementById("lightbox").classList.add("hidden");
    };

    // Profile Switcher & Theme & Presentation
    document.getElementById("profileSwitcherBtn").onclick = openProfileManagerModal;
    document.getElementById("btnEditProfileFromReports").onclick = () => openProfileEditModal(getActiveProfile());
    document.getElementById("btnToggleTheme").onclick = () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      persist();
    };
    document.getElementById("btnPresentation").onclick = () => {
      const shell = document.getElementById("appShell");
      shell.classList.toggle("presentation-mode");
      toast(shell.classList.contains("presentation-mode") ? "وضع العرض مُفعّل (اضغط Esc للعودة)" : "تم إنهاء وضع العرض");
    };
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeModal();
        setSidebarOpen(false);
        document.getElementById("lightbox").classList.add("hidden");
        document.getElementById("appShell").classList.remove("presentation-mode");
      }
    });

    // Disk folder buttons
    const openFolderHandler = async () => {
      const ok = await Storage.openDiskFolder("evidence");
      if (!ok) toast("فتح المجلد متاح عند التشغيل عبر «تشغيل_رفيق_إجادة.vbs».", true);
    };
    document.getElementById("btnOpenDiskFolder").onclick = openFolderHandler;
    document.getElementById("btnOpenEvidenceFolder").onclick = openFolderHandler;

    // Role Templates
    document.getElementById("btnQuickTemplates").onclick = openRoleTemplatesModal;
    document.getElementById("btnOpenRoleTemplates").onclick = openRoleTemplatesModal;

    // Excel Export & Import
    const doExportExcel = () => {
      try {
        const fname = Exports.exportEjadaExcel(getActiveProfile());
        toast(`تم تصدير قالب إجادة الرسمي: ${fname}`);
      } catch (err) {
        toast(err.message, true);
      }
    };
    document.getElementById("btnQuickExportExcel").onclick = doExportExcel;
    document.getElementById("btnExportEjadaExcel").onclick = doExportExcel;
    document.getElementById("btnReportsExportExcel").onclick = doExportExcel;

    const excelInput = document.getElementById("importExcelInput");
    document.getElementById("btnImportExcelTrigger").onclick = () => excelInput.click();
    excelInput.onchange = async () => {
      if (!excelInput.files[0]) return;
      try {
        const goals = await Exports.importEjadaExcel(excelInput.files[0]);
        const ok = await appConfirm({
          title: "استيراد أهداف من Excel",
          message: `تمت قراءة ${goals.length} أهداف من ملف الإكسل. هل تريد استبدال الأهداف الحالية بها؟`,
          confirmText: "استيراد الأهداف"
        });
        if (ok) {
          getActiveProfile().goals = goals;
          persist();
          toast("تم استيراد أهداف إجادة من ملف Excel بنجاح!");
        }
      } catch (err) {
        toast(err.message, true);
      }
      excelInput.value = "";
    };

    // ZIP Export
    const doZip = async () => {
      try {
        toast("جارٍ تجهيز حقيبة الشواهد المضغوطة (.ZIP)...");
        const { zipName, filesAdded } = await Exports.exportEvidenceZip(getActiveProfile());
        toast(`تم تصدير ${zipName} (${filesAdded} ملف شواهد)`);
      } catch (err) {
        toast(err.message, true);
      }
    };
    document.getElementById("btnExportEvidenceZip").onclick = doZip;
    document.getElementById("btnReportsExportZip").onclick = doZip;

    // Goals & Initiatives & Visits creation
    document.getElementById("btnAddGoal").onclick = () => openGoalModal(null);
    document.getElementById("btnAddInitiative").onclick = () => openInitiativeModal(null);
    document.getElementById("btnAddSampleInitiative").onclick = () => {
      const profile = getActiveProfile();
      profile.initiatives = profile.initiatives || [];
      profile.initiatives.push({ id: uid("init"), ...SAMPLE_INITIATIVE_TEMPLATE });
      persist();
      toast("تم إدراج نموذج مبادرة إرشادي — اضغط «تعديل» لتخصيصه لمبادرتك.");
    };
    document.getElementById("btnAddVisit").onclick = () => openVisitModal(null);

    // Reports & Printable School Forms
    const getReportOpts = () => ({
      goals: document.getElementById("repIncGoals").checked,
      progress: document.getElementById("repIncProgress").checked,
      initiatives: document.getElementById("repIncInitiatives").checked,
      evidence: document.getElementById("repIncEvidence").checked,
      visits: document.getElementById("repIncVisits").checked
    });
    document.getElementById("btnPrintOfficialReport").onclick = () => Exports.printOfficialReport(getActiveProfile(), getReportOpts());
    document.getElementById("btnDownloadReportPdf").onclick = async () => {
      toast("جارٍ إنشاء ملف PDF الرسمي...");
      await Exports.downloadOfficialReportPdf(getActiveProfile(), getReportOpts());
      toast("تم حفظ ملف PDF بنجاح!");
    };
    document.querySelectorAll("[data-form]").forEach((btn) => {
      btn.onclick = () => Exports.printSchoolForm(btn.dataset.form, getActiveProfile());
    });

    // JSON Backup & Restore
    document.getElementById("btnExportJsonBackup").onclick = () => {
      Exports.exportJsonBackup(state);
      toast("تم تنزيل النسخة الاحتياطية (.JSON).");
    };
    const jsonIn = document.getElementById("importJsonInput");
    document.getElementById("btnImportJsonTrigger").onclick = () => jsonIn.click();
    jsonIn.onchange = async () => {
      if (!jsonIn.files[0]) return;
      try {
        const restored = await Exports.importJsonBackup(jsonIn.files[0]);
        const ok = await appConfirm({
          title: "استعادة نسخة احتياطية",
          message: "سيتم استعادة جميع الملفات من النسخة الاحتياطية المختارة. هل تريد المتابعة؟",
          confirmText: "استعادة الآن"
        });
        if (ok) {
          state = restored;
          persist();
          toast("تمت استعادة النسخة الاحتياطية بنجاح!");
        }
      } catch (err) {
        toast(err.message, true);
      }
      jsonIn.value = "";
    };

    // Delegated click handlers inside main viewContainer
    const vc = document.getElementById("viewContainer");
    vc.addEventListener("click", async (e) => {
      const profile = getActiveProfile();

      const addKpiBtn = e.target.closest("[data-add-kpi]");
      if (addKpiBtn) {
        const g = profile.goals.find((x) => x.id === addKpiBtn.dataset.addKpi);
        if (g) openKpiModal(g, null);
        return;
      }

      const editGoalBtn = e.target.closest("[data-edit-goal]");
      if (editGoalBtn) {
        const g = profile.goals.find((x) => x.id === editGoalBtn.dataset.editGoal);
        if (g) openGoalModal(g);
        return;
      }

      const delGoalBtn = e.target.closest("[data-del-goal]");
      if (delGoalBtn) {
        const ok = await appConfirm({ title: "حذف الهدف", message: "هل تريد حذف هذا الهدف وكافة مؤشراته؟", confirmText: "حذف", danger: true });
        if (!ok) return;
        profile.goals = profile.goals.filter((x) => x.id !== delGoalBtn.dataset.delGoal);
        persist();
        toast("تم حذف الهدف.");
        return;
      }

      const editKpiBtn = e.target.closest("[data-edit-kpi]");
      if (editKpiBtn) {
        const [gid, kid] = editKpiBtn.dataset.editKpi.split("|");
        const g = profile.goals.find((x) => x.id === gid);
        const k = g?.kpis.find((x) => x.id === kid);
        if (g && k) openKpiModal(g, k);
        return;
      }

      const delKpiBtn = e.target.closest("[data-del-kpi]");
      if (delKpiBtn) {
        const ok = await appConfirm({ title: "حذف المؤشر", message: "هل تريد حذف هذه النتيجة الرئيسية؟", confirmText: "حذف", danger: true });
        if (!ok) return;
        const [gid, kid] = delKpiBtn.dataset.delKpi.split("|");
        const g = profile.goals.find((x) => x.id === gid);
        if (g) {
          g.kpis = g.kpis.filter((x) => x.id !== kid);
          persist();
          toast("تم حذف المؤشر.");
        }
        return;
      }

      const logBtn = e.target.closest("[data-log-kpi]");
      if (logBtn) {
        const [gid, kid] = logBtn.dataset.logKpi.split("|");
        const k = profile.goals.find((x) => x.id === gid)?.kpis.find((x) => x.id === kid);
        if (k) openLogModal(k);
        return;
      }

      const selEv = e.target.closest("[data-select-ev]");
      if (selEv) {
        const [gid, kid] = selEv.dataset.selectEv.split("|");
        selectedEvidenceTarget = { goalId: gid, kpiId: kid };
        renderEvidenceView();
        return;
      }

      const delEv = e.target.closest("[data-del-ev]");
      if (delEv) {
        const ok = await appConfirm({ title: "حذف الشاهد", message: "هل تريد حذف ملف الشاهد هذا؟", confirmText: "حذف", danger: true });
        if (!ok) return;
        const [gid, kid, evid] = delEv.dataset.delEv.split("|");
        const k = profile.goals.find((x) => x.id === gid)?.kpis.find((x) => x.id === kid);
        if (k) {
          const ev = (k.evidences || []).find((x) => x.id === evid);
          await Storage.deleteEvidenceFile(ev);
          k.evidences = (k.evidences || []).filter((x) => x.id !== evid);
          persist();
          toast("تم حذف الشاهد.");
        }
        return;
      }

      const previewEl = e.target.closest("[data-preview-url]");
      if (previewEl && previewEl.dataset.previewImg === "1" && previewEl.dataset.previewUrl) {
        document.getElementById("lightboxImg").src = previewEl.dataset.previewUrl;
        document.getElementById("lightboxCaption").textContent = previewEl.dataset.previewTitle || "";
        document.getElementById("lightbox").classList.remove("hidden");
        return;
      }

      const editInit = e.target.closest("[data-edit-init]");
      if (editInit) {
        const item = (profile.initiatives || []).find((x) => x.id === editInit.dataset.editInit);
        if (item) openInitiativeModal(item);
        return;
      }

      const delInit = e.target.closest("[data-del-init]");
      if (delInit) {
        const ok = await appConfirm({ title: "حذف المبادرة", message: "هل تريد حذف بطاقة المبادرة هذه؟", confirmText: "حذف", danger: true });
        if (!ok) return;
        profile.initiatives = (profile.initiatives || []).filter((x) => x.id !== delInit.dataset.delInit);
        persist();
        toast("تم حذف المبادرة.");
        return;
      }

      const editVis = e.target.closest("[data-edit-visit]");
      if (editVis) {
        const item = (profile.visits || []).find((x) => x.id === editVis.dataset.editVisit);
        if (item) openVisitModal(item);
        return;
      }

      const delVis = e.target.closest("[data-del-visit]");
      if (delVis) {
        const ok = await appConfirm({ title: "حذف سجل الزيارة", message: "هل تريد حذف سجل الزيارة هذا؟", confirmText: "حذف", danger: true });
        if (!ok) return;
        profile.visits = (profile.visits || []).filter((x) => x.id !== delVis.dataset.delVisit);
        persist();
        toast("تم حذف سجل الزيارة.");
      }
    });

    // Live Progress Sliders & Inputs
    vc.addEventListener("input", (e) => {
      const key = e.target.dataset.progRange || e.target.dataset.progInput;
      if (!key) return;
      const [gid, kid] = key.split("|");
      const k = getActiveProfile().goals.find((x) => x.id === gid)?.kpis.find((x) => x.id === kid);
      if (!k) return;
      k.actual = Math.max(0, Number(e.target.value) || 0);
      Storage.saveState(state);
      renderChrome();
      // Sync sibling control & refresh score summary smoothly
      const row = e.target.closest(".kpi-progress-row");
      if (row) {
        const rng = row.querySelector(`[data-prog-range="${key}"]`);
        const inp = row.querySelector(`[data-prog-input="${key}"]`);
        if (rng && rng !== e.target) rng.value = k.actual;
        if (inp && inp !== e.target) inp.value = k.actual;
        const ev = evaluateKpi(k);
        const pill = row.querySelector(".tier-pill");
        if (pill) {
          pill.className = `tier-pill tier-${ev.tier}`;
          pill.textContent = ev.tierLabel;
        }
      }
      const stats = evaluateProfile(getActiveProfile());
      document.getElementById("simTotalScore").textContent = `${stats.weightedScore}%`;
      document.getElementById("simRatingLabel").textContent = stats.ratingLabel;
      document.getElementById("simAvgCompletion").textContent = `${stats.avgCompletion}%`;
    });
  }

  /* ==================== FIRST-RUN ONBOARDING ==================== */
  function showOnboardingIfNeeded() {
    const overlay = document.getElementById("onboardingOverlay");
    if (!overlay) return;
    if (!state.profiles || state.profiles.length === 0 || state.needsOnboarding) {
      const sel = document.getElementById("obTemplate");
      sel.innerHTML =
        ROLE_TEMPLATES.map((t) => `<option value="${t.id}">قالب جاهز (100%): ${esc(t.title)}</option>`).join("") +
        `<option value="empty">البدء بملف فارغ تماماً (أكتب أهدافي من الصفر)</option>`;

      // Auto-sync job title hint when selecting role template
      sel.onchange = () => {
        const tpl = ROLE_TEMPLATES.find((t) => t.id === sel.value);
        if (tpl) document.getElementById("obJob").value = tpl.jobTitle;
      };

      // Optional Custom Logo upload during onboarding
      let pickedObLogo = null;
      const obLogoIn = document.getElementById("obLogoInput");
      const obPickBtn = document.getElementById("btnObPickLogo");
      const obLogoPrev = document.getElementById("obLogoPreview");
      if (obLogoPrev) obLogoPrev.src = "assets/default-logo.png";
      if (obPickBtn && obLogoIn) {
        obPickBtn.onclick = () => obLogoIn.click();
        obLogoIn.onchange = async () => {
          if (!obLogoIn.files[0]) return;
          try {
            pickedObLogo = await resizeLogoFileToDataUrl(obLogoIn.files[0], 320);
            if (obLogoPrev) obLogoPrev.src = pickedObLogo;
            obPickBtn.textContent = "✓ تم اختيار الشعار (تغيير)";
          } catch {}
        };
      }

      overlay.classList.remove("hidden");
      document.getElementById("btnCompleteOnboarding").onclick = () => {
        const employeeName = document.getElementById("obName").value.trim();
        if (!employeeName) {
          toast("يرجى إدخال اسمك الكامل للمتابعة.", true);
          document.getElementById("obName").focus();
          return;
        }
        const prof = createProfileFromTemplate(
          {
            employeeName,
            jobTitle: document.getElementById("obJob").value.trim() || "معلم مادة",
            schoolName: document.getElementById("obSchool").value.trim(),
            governorate: document.getElementById("obGov").value.trim(),
            academicYear: document.getElementById("obYear").value.trim() || "2026 / 2027م",
            directManager: document.getElementById("obMgr").value.trim(),
            customLogo: pickedObLogo
          },
          sel.value
        );
        state.profiles = [prof];
        state.activeProfileId = prof.id;
        state.needsOnboarding = false;
        overlay.classList.add("hidden");
        persist();
        toast(`أهلاً بك أ. ${employeeName}! تم تجهيز ملفك في رفيق إجادة بنجاح.`);
      };
    } else {
      overlay.classList.add("hidden");
    }
  }

  /* ==================== BOOTSTRAP ==================== */
  async function boot() {
    const info = await Storage.init();
    const dot = document.getElementById("storageDot");
    const statusText = document.getElementById("storageStatusText");
    if (info.desktopMode) {
      dot.classList.remove("local");
      statusText.textContent = "حفظ مباشر على القرص (وضع سطح المكتب)";
    } else {
      dot.classList.add("local");
      const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
      statusText.textContent = isStandalone
        ? "حفظ محلي على الجهاز (تطبيق PWA)"
        : "حفظ محلي في المتصفح (يعمل دون إنترنت)";
      ["btnPhoneQrBridge", "btnEvidenceQrBridge", "btnOpenDiskFolder", "btnOpenEvidenceFolder"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.classList.add("hidden");
      });
    }

    // Register Offline PWA Service Worker with immediate update checks & clean reload for browsers
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "127.0.0.1" || location.hostname === "localhost")) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let swReloading = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController || swReloading) return;
        swReloading = true;
        window.location.reload();
      });
      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data && event.data.type === "OPEN_VIEW" && VIEW_META[event.data.view]) {
          switchView(event.data.view);
        }
      });
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((reg) => {
        reg.update().catch(() => {});
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") reg.update().catch(() => {});
        });
      }).catch(() => {});
    }

    state = await Storage.loadState();
    bindEvents();
    showOnboardingIfNeeded();
    const initialHash = (location.hash || "").replace(/^#/, "");
    if (initialHash && VIEW_META[initialHash] && !state.needsOnboarding) {
      switchView(initialHash);
    } else {
      renderAll();
    }

    // Weekly motivational reminder checks (on load, on tab return, and every 30 min)
    checkWeeklyReminder();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") checkWeeklyReminder();
    });
    if (weeklyReminderTimer) clearInterval(weeklyReminderTimer);
    weeklyReminderTimer = setInterval(checkWeeklyReminder, 30 * 60 * 1000);
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
