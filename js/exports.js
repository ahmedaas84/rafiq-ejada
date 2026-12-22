/* ==========================================================================
   رفيق إجادة — محرك التصدير والاستيراد (Excel إجادة الرسمي، ZIP الشواهد،
   تقارير A4 الرسمية، PDF، القوالب المدرسية الفارغة، والنسخ الاحتياطي)
   ========================================================================== */

(function (global) {
  "use strict";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeFile(name) {
    return String(name || "ejada").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim() || "ejada";
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 800);
  }

  /* ==================== 1. OFFICIAL EJADA EXCEL EXPORT ==================== */
  function buildEjadaWorkbook(profile) {
    if (!global.XLSX) throw new Error("مكتبة Excel (XLSX) غير متوفرة.");
    const rows = [
      [
        "Name",
        "GoalCategory",
        "ResultName",
        "IndicatorType",
        "ResultWeight",
        "ResultWeightMin",
        "ResultWeightTarget",
        "ResultWeightUp"
      ]
    ];

    (profile.goals || []).forEach((g) => {
      (g.kpis || []).forEach((k) => {
        rows.push([
          g.name || "",
          g.category || "هدف يساهم في تطوير وتحسين العمل",
          k.resultName || "",
          k.indicatorType || "عدد",
          Number(k.weight) || 0,
          Number(k.min) || 0,
          Number(k.target) || 0,
          Number(k.up) || 0
        ]);
      });
    });

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [
      { wch: 48 },
      { wch: 32 },
      { wch: 64 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 18 },
      { wch: 16 }
    ];
    ws["!views"] = [{ RTL: true }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Employee Goals");
    return wb;
  }

  function exportEjadaExcel(profile) {
    const wb = buildEjadaWorkbook(profile);
    const fname = `أهداف_إجادة_${safeFile(profile.employeeName)}_${safeFile(profile.academicYear)}.xlsx`;
    XLSX.writeFile(wb, fname);
    return fname;
  }

  /* ==================== 2. IMPORT EJADA EXCEL ==================== */
  async function importEjadaExcel(file) {
    if (!global.XLSX) throw new Error("مكتبة Excel غير متوفرة.");
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const sheetName = wb.SheetNames.includes("Employee Goals") ? "Employee Goals" : wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    const jsonRows = XLSX.utils.sheet_to_json(ws, { defval: "" });

    if (!jsonRows.length) throw new Error("ملف الإكسل فارغ أو لا يحتوي على صفوف بيانات.");

    const goalMap = new Map();
    const uid = global.EjadaDefaults.uid;

    jsonRows.forEach((row) => {
      const gName = String(row.Name || row["الهدف"] || row["اسم الهدف"] || "").trim();
      const gCat = String(row.GoalCategory || row["تصنيف الهدف"] || "هدف يساهم في تطوير وتحسين العمل").trim();
      const rName = String(row.ResultName || row["النتيجة الرئيسية"] || row["المؤشر"] || "").trim();
      if (!gName || !rName) return;

      const key = `${gName}|||${gCat}`;
      if (!goalMap.has(key)) {
        goalMap.set(key, {
          id: uid("g"),
          name: gName,
          category: gCat,
          kpis: []
        });
      }
      goalMap.get(key).kpis.push({
        id: uid("k"),
        resultName: rName,
        indicatorType: String(row.IndicatorType || row["نوع المؤشر"] || "عدد").trim(),
        weight: Number(row.ResultWeight ?? row["الوزن"]) || 0,
        min: Number(row.ResultWeightMin ?? row["الحد الأدنى"]) || 0,
        target: Number(row.ResultWeightTarget ?? row["المستهدف"]) || 0,
        up: Number(row.ResultWeightUp ?? row["فوق المستهدف"]) || 0,
        actual: 0,
        suggestedEvidence: [],
        logs: [],
        evidences: []
      });
    });

    const goals = Array.from(goalMap.values());
    if (!goals.length) {
      throw new Error("لم يتم العثور على أعمدة إجادة (Name / ResultName). تأكد من صحة القالب.");
    }
    return goals;
  }

  /* ==================== 3. EVIDENCE PORTFOLIO ZIP EXPORT ==================== */
  async function exportEvidenceZip(profile) {
    if (!global.JSZip) throw new Error("مكتبة JSZip غير متوفرة.");
    const zip = new JSZip();

    // Add official Ejada Excel inside ZIP
    if (global.XLSX) {
      const wb = buildEjadaWorkbook(profile);
      const wbArr = XLSX.write(wb, { bookType: "xlsx", type: "array" });
      zip.file("قالب_أهداف_إجادة.xlsx", wbArr);
    }

    // Add profile JSON snapshot
    zip.file("بيانات_ملف_إجادة.json", JSON.stringify(profile, null, 2));

    // Add organized real evidence files
    let filesAdded = 0;
    const evFolder = zip.folder("الشواهد");
    const indexLines = [
      `فهرس حقيبة شواهد إجادة — ${profile.employeeName} (${profile.academicYear})`,
      `المدرسة: ${profile.schoolName} | ${profile.governorate}`,
      "================================================================"
    ];

    const goals = profile.goals || [];
    for (let gi = 0; gi < goals.length; gi++) {
      const g = goals[gi];
      indexLines.push(`\nالهدف (${gi + 1}): ${g.name}`);
      const gFolder = evFolder.folder(`الهدف_${gi + 1}`);

      const kpis = g.kpis || [];
      for (let ki = 0; ki < kpis.length; ki++) {
        const k = kpis[ki];
        indexLines.push(`  - المؤشر (${ki + 1}) [وزن ${k.weight}% | المحقق: ${k.actual}/${k.target}]: ${k.resultName}`);
        const evs = k.evidences || [];
        if (evs.length) {
          const kFolder = gFolder.folder(`المؤشر_${ki + 1}`);
          for (let ei = 0; ei < evs.length; ei++) {
            const ev = evs[ei];
            const blob = await global.EjadaStorage.getEvidenceBlob(ev);
            if (blob) {
              const fname = `${ei + 1}_${safeFile(ev.filename || ev.title || "file")}`;
              kFolder.file(fname, blob);
              filesAdded++;
              indexLines.push(`      • [${ev.date || "-"}] ${ev.title || ev.filename} (${ev.semester || ""})`);
            }
          }
        } else {
          indexLines.push("      • (لا توجد شواهد مرفقة بعد)");
        }
      }
    }

    zip.file("فهرس_الشواهد.txt", indexLines.join("\n"));

    const outBlob = await zip.generateAsync({ type: "blob" });
    const zipName = `حقيبة_شواهد_إجادة_${safeFile(profile.employeeName)}.zip`;
    triggerDownload(outBlob, zipName);
    return { zipName, filesAdded };
  }

  /* ==================== 4. OFFICIAL PRINTABLE REPORT & PDF ==================== */
  async function buildOfficialReportHtml(profile, opts) {
    const stats = global.EjadaDefaults.evaluateProfile(profile);
    const showGoals = opts.goals !== false;
    const showProgress = opts.progress !== false;
    const showInit = opts.initiatives !== false;
    const showEv = opts.evidence !== false;
    const showVisits = opts.visits !== false;

    const logoSrc = (profile && profile.customLogo) || "assets/default-logo.png";
    let html = `
      <div dir="rtl" style="font-family: 'Cairo', system-ui, sans-serif; color:#0B222D; line-height:1.58;">
        <div class="print-header" style="display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #047297; padding-bottom:10px; margin-bottom:14px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <img src="${logoSrc}" alt="الشعار" style="height:56px; width:auto; max-width:90px; object-fit:contain;" />
            <div>
              <div style="font-size:12px; font-weight:700; color:#3E5A68;">${esc(profile.ministry || "سلطنة عُمان — وزارة التعليم")}</div>
              <div style="font-size:11.5px; color:#65808E;">${esc(profile.governorate)} • ${esc(profile.schoolName)}</div>
              <h1 class="print-title" style="font-size:17.5px; font-weight:800; color:#047297; margin:4px 0 0;">ملف منظومة «إجادة» لقياس الأداء الفردي (${esc(profile.academicYear)})</h1>
            </div>
          </div>
          <div style="text-align:left; background:#E6F4F9; border:1px solid #047297; border-radius:10px; padding:8px 14px;">
            <div style="font-size:11px; color:#047297; font-weight:700;">الأداء الموزون الحالي</div>
            <div style="font-size:20px; font-weight:800; color:#023A4E;">${stats.weightedScore}%</div>
            <div style="font-size:10.5px; color:#7A5912; font-weight:700;">${esc(stats.ratingLabel)}</div>
          </div>
        </div>

        <table class="print-table" style="width:100%; border-collapse:collapse; font-size:11.5px; margin-bottom:14px;">
          <tr>
            <td style="background:#F4F7F6; font-weight:700; width:18%; border:1px solid #CBD5E1; padding:6px 8px;">اسم الموظف</td>
            <td style="border:1px solid #CBD5E1; padding:6px 8px; width:32%; font-weight:700;">${esc(profile.employeeName)}</td>
            <td style="background:#F4F7F6; font-weight:700; width:18%; border:1px solid #CBD5E1; padding:6px 8px;">المسمى الوظيفي</td>
            <td style="border:1px solid #CBD5E1; padding:6px 8px; width:32%;">${esc(profile.jobTitle)}</td>
          </tr>
          <tr>
            <td style="background:#F4F7F6; font-weight:700; border:1px solid #CBD5E1; padding:6px 8px;">المسؤول المباشر</td>
            <td style="border:1px solid #CBD5E1; padding:6px 8px;">${esc(profile.directManager || "—")}</td>
            <td style="background:#F4F7F6; font-weight:700; border:1px solid #CBD5E1; padding:6px 8px;">المشرف المختص</td>
            <td style="border:1px solid #CBD5E1; padding:6px 8px;">${esc(profile.supervisor || "—")}</td>
          </tr>
        </table>
    `;

    if (showGoals) {
      html += `<div class="print-section-title">أولاً: مصفوفة الأهداف والنتائج الرئيسية والأوزان (إجمالي الوزن: ${stats.totalWeight}%)</div>
      <table class="print-table">
        <thead>
          <tr>
            <th style="width:24%">الهدف الفردي</th>
            <th style="width:36%">النتيجة الرئيسية (المؤشر)</th>
            <th>النوع</th>
            <th>الوزن</th>
            <th>الأدنى</th>
            <th>المستهدف</th>
            <th>فوق المستهدف</th>
            ${showProgress ? "<th>المحقق</th><th>الحالة</th>" : ""}
          </tr>
        </thead>
        <tbody>`;

      (profile.goals || []).forEach((g, gi) => {
        (g.kpis || []).forEach((k, ki) => {
          const ev = global.EjadaDefaults.evaluateKpi(k);
          html += `<tr>
            <td><strong>(${gi + 1})</strong> ${esc(g.name)}</td>
            <td>${esc(k.resultName)}</td>
            <td style="text-align:center">${esc(k.indicatorType)}</td>
            <td style="text-align:center; font-weight:700">${k.weight}%</td>
            <td style="text-align:center">${k.min}</td>
            <td style="text-align:center">${k.target}</td>
            <td style="text-align:center">${k.up}</td>
            ${showProgress ? `<td style="text-align:center; font-weight:700">${k.actual}</td><td style="text-align:center">${esc(ev.tierLabel)}</td>` : ""}
          </tr>`;
        });
      });

      html += `</tbody></table>`;
    }

    if (showInit && (profile.initiatives || []).length) {
      html += `<div class="print-section-title">ثانياً: بطاقة المبادرات التطويرية</div>`;
      profile.initiatives.forEach((init, idx) => {
        html += `
          <div style="border:1px solid #CBD5E1; border-radius:8px; padding:10px 12px; margin-bottom:10px; background:#F7FAFC;">
            <div style="font-weight:800; color:#047297; font-size:13px; margin-bottom:4px;">${idx + 1}. ${esc(init.title)} <span style="font-size:11px; color:#7A5912;">(${esc(init.status || "")})</span></div>
            <div style="font-size:11.5px; margin-bottom:4px;"><strong>صياغة SMART:</strong> ${esc(init.smartStatement)}</div>
            <div style="font-size:11.5px; margin-bottom:4px;"><strong>التوصيف:</strong> ${esc(init.description)}</div>
            <div style="font-size:11.5px;"><strong>مؤشرات الأثر:</strong> ${esc(init.impactKpis)}</div>
          </div>`;
      });
    }

    if (showVisits && (profile.visits || []).length) {
      html += `<div class="print-section-title">ثالثاً: مواءمة الزيارات الإشرافية والإدارية مع الأهداف</div>
      <table class="print-table">
        <thead><tr><th>الزائر</th><th>الصفة</th><th>التاريخ</th><th>أبرز التوصيات</th><th>الهدف المرتبط</th></tr></thead>
        <tbody>`;
      profile.visits.forEach((v) => {
        html += `<tr>
          <td><strong>${esc(v.visitorName)}</strong></td>
          <td>${esc(v.visitorRole)}</td>
          <td style="text-align:center">${esc(v.date)}</td>
          <td>${esc(v.recommendations)}</td>
          <td>${esc(v.linkedGoal)}</td>
        </tr>`;
      });
      html += `</tbody></table>`;
    }

    if (showEv) {
      html += `<div class="print-section-title">رابعاً: فهرس ومعرض الشواهد الحقيقية المرفقة (${stats.totalEvidenceFiles} ملف)</div>`;
      const evCards = [];
      for (let gi = 0; gi < (profile.goals || []).length; gi++) {
        const g = profile.goals[gi];
        for (let ki = 0; ki < (g.kpis || []).length; ki++) {
          const k = g.kpis[ki];
          for (const ev of (k.evidences || [])) {
            const url = await global.EjadaStorage.getEvidenceUrl(ev);
            const isImg = (ev.mimeType || "").startsWith("image/") && url;
            evCards.push(`
              <div class="print-ev-card" style="border:1px solid #CBD5E1; border-radius:8px; padding:8px; break-inside:avoid;">
                ${isImg ? `<img src="${url}" style="width:100%; max-height:130px; object-fit:cover; border-radius:6px; margin-bottom:5px;" />` : ""}
                <div style="font-weight:700; font-size:11.5px; color:#047297;">${esc(ev.title || ev.filename)}</div>
                <div style="font-size:10.5px; color:#3E5A68;">الهدف ${gi + 1} / مؤشر ${ki + 1} • ${esc(ev.date || "")} • ${esc(ev.semester || "")}</div>
                ${ev.notes ? `<div style="font-size:10.5px; margin-top:3px;">${esc(ev.notes)}</div>` : ""}
              </div>`);
          }
        }
      }
      if (evCards.length) {
        html += `<div class="print-ev-grid" style="display:grid; grid-template-columns:repeat(2,1fr); gap:10px;">${evCards.join("")}</div>`;
      } else {
        html += `<div style="font-size:12px; color:#6C857E; padding:8px 0;">لم تُرفق ملفات شواهد فعلية بعد — أضف شواهدك الحقيقية من قسم «خزانة الشواهد» لتظهر تلقائياً هنا.</div>`;
      }
    }

    html += `
      <div class="print-sign-grid" style="display:grid; grid-template-columns:repeat(3,1fr); gap:16px; margin-top:26px; text-align:center; font-size:12px; border-top:1px dashed #CBD5E1; padding-top:14px;">
        <div><strong>توقيع الموظف</strong><br/>${esc(profile.employeeName)}<br/><br/>.............................</div>
        <div><strong>اعتماد المشرف المختص</strong><br/>${esc(profile.supervisor || "—")}<br/><br/>.............................</div>
        <div><strong>اعتماد مدير المدرسة</strong><br/>${esc(profile.directManager || "—")}<br/><br/>.............................</div>
      </div>
      </div>`;
    return html;
  }

  async function printOfficialReport(profile, opts) {
    const html = await buildOfficialReportHtml(profile, opts);
    const area = document.getElementById("printArea");
    area.innerHTML = html;
    setTimeout(() => window.print(), 120);
  }

  async function downloadOfficialReportPdf(profile, opts) {
    if (!global.html2pdf) {
      await printOfficialReport(profile, opts);
      return;
    }
    const html = await buildOfficialReportHtml(profile, opts);
    const wrapper = document.createElement("div");
    wrapper.style.width = "760px";
    wrapper.style.padding = "18px";
    wrapper.style.background = "#FFFFFF";
    wrapper.innerHTML = html;
    document.body.appendChild(wrapper);

    try {
      await html2pdf()
        .set({
          margin: 10,
          filename: `تقرير_ملف_إجادة_${safeFile(profile.employeeName)}.pdf`,
          image: { type: "jpeg", quality: 0.94 },
          html2canvas: { scale: 2, useCORS: true },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
        })
        .from(wrapper)
        .save();
    } finally {
      wrapper.remove();
    }
  }

  /* ==================== 5. READY-TO-PRINT AUTHENTIC SCHOOL FORMS ==================== */
  function printSchoolForm(formKey, profile) {
    const logoSrc = (profile && profile.customLogo) || "assets/default-logo.png";
    const header = `
      <div class="print-header" style="display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #047297; padding-bottom:10px; margin-bottom:16px;">
        <div style="display:flex; align-items:center; gap:12px;">
          <img src="${logoSrc}" alt="الشعار" style="height:52px; width:auto; max-width:86px; object-fit:contain;" />
          <div>
            <div style="font-size:12px; font-weight:700; color:#3E5A68;">${esc(profile.ministry || "سلطنة عُمان — وزارة التعليم")}</div>
            <div style="font-size:11.5px; color:#65808E;">${esc(profile.governorate)} • ${esc(profile.schoolName)}</div>
          </div>
        </div>
        <div style="font-size:11.5px; text-align:left; color:#047297; font-weight:700;">العام الدراسي: ${esc(profile.academicYear)}<br/>شاهد منظومة إجادة</div>
      </div>`;

    let body = "";
    if (formKey === "workshop_attendance") {
      const rows = Array.from({ length: 12 }, (_, i) => `<tr><td style="text-align:center">${i + 1}</td><td></td><td></td><td></td><td></td></tr>`).join("");
      body = `
        <h2 class="print-title" style="text-align:center; margin-bottom:14px;">كشف حضور ورشة عمل / مجتمع تعلم مهني</h2>
        <table class="print-table">
          <tr><td><strong>عنوان الورشة:</strong></td><td colspan="3" style="height:26px"></td></tr>
          <tr><td><strong>المنفّذ:</strong> ${esc(profile.employeeName)}</td><td><strong>الوظيفة:</strong> ${esc(profile.jobTitle)}</td><td><strong>التاريخ:</strong> .... / .... / 202</td><td><strong>المكان:</strong></td></tr>
        </table>
        <table class="print-table">
          <thead><tr><th style="width:7%">م</th><th style="width:33%">اسم المشارك</th><th style="width:24%">الوظيفة / التخصص</th><th style="width:18%">المدرسة / الجهة</th><th style="width:18%">التوقيع</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="print-sign-grid"><div><strong>معدّ ومقدم الورشة</strong><br/>${esc(profile.employeeName)}<br/><br/>....................</div><div></div><div><strong>اعتماد إدارة المدرسة</strong><br/>${esc(profile.directManager || "")}<br/><br/>....................</div></div>`;
    } else if (formKey === "workshop_eval") {
      const items = [
        "وضوح أهداف الورشة وارتباطها بواقع العمل المدرسي",
        "جودة المادة التدريبية والأدوات العملية المستخدمة",
        "كفاءة التقديم وإدارة الوقت والتفاعل مع المشاركين",
        "مدى إمكانية تطبيق المعارف والمهارات المكتسبة عملياً",
        "التقييم العام للورشة / مجتمع التعلم المهني"
      ];
      body = `
        <h2 class="print-title" style="text-align:center; margin-bottom:14px;">استمارة تقييم ورشة تدريبية / نقل أثر مبادرة</h2>
        <table class="print-table">
          <tr><td><strong>عنوان الورشة:</strong></td><td><strong>المنفّذ:</strong> ${esc(profile.employeeName)}</td><td><strong>التاريخ:</strong> .... / .... / 202</td></tr>
        </table>
        <table class="print-table">
          <thead><tr><th style="width:8%">م</th><th>معيار التقييم</th><th style="width:12%">ممتاز</th><th style="width:12%">جيد جداً</th><th style="width:12%">جيد</th><th style="width:12%">يحتاج تطوير</th></tr></thead>
          <tbody>${items.map((t, i) => `<tr><td style="text-align:center">${i + 1}</td><td>${t}</td><td></td><td></td><td></td><td></td></tr>`).join("")}</tbody>
        </table>
        <div style="border:1px solid #CBD5E1; border-radius:8px; padding:12px; margin-top:12px; min-height:95px;"><strong>أبرز ما استفدت منه ومقترحاتك للتطوير:</strong></div>`;
    } else if (formKey === "talent_registry") {
      const rows = Array.from({ length: 10 }, (_, i) => `<tr><td style="text-align:center">${i + 1}</td><td></td><td></td><td></td><td></td><td></td></tr>`).join("");
      body = `
        <h2 class="print-title" style="text-align:center; margin-bottom:14px;">استمارة حصر ورعاية الطلبة الموهوبين ومشاريع الابتكار العلمي</h2>
        <table class="print-table">
          <tr><td><strong>المسؤول عن الدعم المخبري:</strong> ${esc(profile.employeeName)}</td><td><strong>الفصل الدراسي:</strong> الأول / الثاني</td><td><strong>العام:</strong> ${esc(profile.academicYear)}</td></tr>
        </table>
        <table class="print-table">
          <thead><tr><th style="width:6%">م</th><th style="width:24%">اسم الطالب</th><th style="width:10%">الصف</th><th style="width:24%">عنوان المشروع / الابتكار</th><th style="width:22%">الدعم الفني المخبري المقدم</th><th style="width:14%">حالة الإنجاز</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="print-sign-grid"><div><strong>فني / معلم المختبر</strong><br/>${esc(profile.employeeName)}<br/><br/>....................</div><div><strong>مشرف جماعة الابتكار</strong><br/><br/><br/>....................</div><div><strong>مدير المدرسة</strong><br/>${esc(profile.directManager || "")}<br/><br/>....................</div></div>`;
    } else {
      body = `
        <h2 class="print-title" style="text-align:center; margin-bottom:14px;">نموذج توثيق فقرة إذاعية / فعالية توعوية مدرسية</h2>
        <table class="print-table">
          <tr><td style="width:25%"><strong>عنوان الفقرة / الفعالية</strong></td><td style="height:30px"></td></tr>
          <tr><td><strong>تاريخ ويوم التنفيذ</strong></td><td style="height:28px"></td></tr>
          <tr><td><strong>المجال / المحور</strong></td><td>☐ أنشطة المختبرات العلمية &nbsp;&nbsp; ☐ الأمن والسلامة &nbsp;&nbsp; ☐ مواهب وابتكارات الطلبة &nbsp;&nbsp; ☐ أخرى</td></tr>
          <tr><td><strong>الجهة المتعاونة</strong></td><td>بالتنسيق مع مشرف الإذاعة المدرسية / جماعة العلوم</td></tr>
          <tr><td><strong>أسماء الطلبة المشاركين</strong></td><td style="height:56px"></td></tr>
          <tr><td><strong>ملخص المحتوى المقدم والأثر التوعوي</strong></td><td style="height:95px"></td></tr>
        </table>
        <div style="border:1px dashed #94A3B8; border-radius:8px; padding:12px; height:160px; text-align:center; color:#64748B;">(مساحة لإرفاق صور حقيقية من الفعالية بعد التنفيذ)</div>
        <div class="print-sign-grid"><div><strong>منسق الفعالية</strong><br/>${esc(profile.employeeName)}<br/><br/>....................</div><div><strong>مشرف الإذاعة المدرسية</strong><br/><br/><br/>....................</div><div><strong>اعتماد إدارة المدرسة</strong><br/>${esc(profile.directManager || "")}<br/><br/>....................</div></div>`;
    }

    const area = document.getElementById("printArea");
    area.innerHTML = `<div dir="rtl" style="font-family:'Cairo', system-ui, sans-serif; color:#0B222D;">${header}${body}</div>`;
    setTimeout(() => window.print(), 120);
  }

  /* ==================== 6. JSON BACKUP & RESTORE ==================== */
  function exportJsonBackup(state) {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json;charset=utf-8" });
    const d = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `نسخة_احتياطية_رفيق_إجادة_${d}.json`);
  }

  async function importJsonBackup(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.profiles) || !parsed.profiles.length) {
      throw new Error("ملف النسخة الاحتياطية غير صالح.");
    }
    return parsed;
  }

  global.EjadaExports = {
    exportEjadaExcel,
    importEjadaExcel,
    exportEvidenceZip,
    printOfficialReport,
    downloadOfficialReportPdf,
    printSchoolForm,
    exportJsonBackup,
    importJsonBackup
  };
})(window);
