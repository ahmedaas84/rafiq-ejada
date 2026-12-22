/* ==========================================================================
   رفيق إجادة (نسخة المعلمين الخام) — قوالب الوظائف التربوية (6 وظائف × 100%)
   ومحرك حساب منظومة إجادة — مبادرة: أ. أحمد بن عبدالله الشكيلي
   ========================================================================== */

(function (global) {
  "use strict";

  const GOAL_CATEGORIES = [
    "هدف يساهم في تطوير وتحسين العمل",
    "هدف تشغيلي أساسي مرتبط بالمهام الوظيفية",
    "مبادرة إبداعية / تحول رقمي",
    "هدف تطوير مهني ونقل أثر"
  ];

  const INDICATOR_TYPES = ["عدد", "نسبة", "زمن", "جودة"];

  function uid(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  const SAMPLE_INITIATIVE_TEMPLATE = {
    title: "عنوان المبادرة التطويرية (مثال: توظيف الأدوات الرقمية في رفع التحصيل الدراسي)",
    type: "مبادرة تحسين وتطوير تربوي / تحول رقمي",
    smartStatement: "تطبيق مبادرة (...) خلال العام الدراسي (2026 / 2027م) لمعالجة تحدي (...) وتحقيق تحسّن ملموس بنسبة لا تقل عن (...) مع توثيق كافة الشواهد ومخرجات قياس الأثر قبل نهاية الفصل الدراسي الثاني.",
    description: "اشرح هنا فكرة المبادرة وآلية تنفيذها والفئة المستهدفة والأدوات المستخدمة بصورة موجزة وواضحة.",
    justifications: "اذكر أبرز المبررات والتحديات الميدانية التي دعت لإطلاق المبادرة.",
    phases: "المرحلة 1: التخطيط والتهيئة ← المرحلة 2: التطبيق التجريبي ← المرحلة 3: التوسع والمتابعة ← المرحلة 4: قياس الأثر والتعميم.",
    impactKpis: "نسبة تحسن الفئة المستهدفة ≥ ...% | عدد المستفيدين ≥ ... | نسبة رضا المستفيدين ≥ 90%.",
    status: "مقترحة / قيد التخطيط"
  };

  const ROLE_TEMPLATES = [
    {
      id: "tpl_teacher",
      title: "معلم مادة (جميع المواد الدراسية)",
      desc: "3 أهداف متوازنة (100%): رفع التحصيل الدراسي 40% • استراتيجيات التدريس والتقنية 35% • التطوير المهني 25%",
      jobTitle: "معلم مادة",
      goals: [
        {
          name: "رفع مستوى التحصيل الدراسي للطلبة وتقليص الفجوة التعليمية عبر الخطط العلاجية والإثرائية",
          category: "هدف تشغيلي أساسي مرتبط بالمهام الوظيفية",
          kpis: [
            { resultName: "تحليل نتائج الاختبارات التشخيصية والفترية وتنفيذ خطط علاجية للطلبة دون المستوى وإثرائية للمجيدين", indicatorType: "عدد", weight: 20, min: 2, target: 4, up: 6, suggestedEvidence: ["تحليل نتائج الطلبة", "الخطط العلاجية والإثرائية المطبقة", "مقارنة التطور القبلي والبعدي"] },
            { resultName: "رفع نسبة النجاح والإجادة للطلبة في الشُّعب المسندة مقارنة بالمستوى التشخيصي الأولي", indicatorType: "نسبة", weight: 20, min: 75, target: 85, up: 92, suggestedEvidence: ["كشوف الدرجات الفترية والنهائية", "تقرير مؤشر التقدم التحصيلي"] }
          ]
        },
        {
          name: "توظيف استراتيجيات التعلم النشط والتقنيات التعليمية الحديثة لتجويد الموقف الصفي",
          category: "هدف يساهم في تطوير وتحسين العمل",
          kpis: [
            { resultName: "تصميم وتنفيذ دروس تطبيقية أو تفاعلية موظِّفة للمنصات والأدوات الرقمية والتعلم النشط", indicatorType: "عدد", weight: 20, min: 4, target: 8, up: 12, suggestedEvidence: ["تحضير الدروس التفاعلية", "نماذج الأنشطة الرقمية", "استمارات زيارة صفية"] },
            { resultName: "إعداد وتطبيق بنوك أسئلة وأنشطة تقويمية متنوعة تراعي الفروق الفردية ومهارات التفكير العليا", indicatorType: "عدد", weight: 15, min: 3, target: 6, up: 9, suggestedEvidence: ["نماذج الاختبارات القصيرة والأنشطة", "مواصفات الاختبار"] }
          ]
        },
        {
          name: "التطوير المهني المستمر وتبادل الخبرات والمشاركة في الأنشطة المدرسية",
          category: "هدف تطوير مهني ونقل أثر",
          kpis: [
            { resultName: "حضور برامج تدريبية أو مشاغل تخصصية وتوظيف أثرها في الممارسة الصفية", indicatorType: "عدد", weight: 15, min: 2, target: 3, up: 4, suggestedEvidence: ["شهادات الحضور", "ملخص تطبيق الأثر الصفي"] },
            { resultName: "تقديم ورقة عمل أو حصة مشاهدة أو مبادرة تربوية لزملاء التخصص", indicatorType: "عدد", weight: 10, min: 1, target: 2, up: 3, suggestedEvidence: ["كشف حضور الحصة/المشغل", "العرض التقديمي واستمارة التقييم"] }
          ]
        }
      ]
    },
    {
      id: "tpl_senior_teacher",
      title: "معلم أول (مشرف مقيم)",
      desc: "3 أهداف متوازنة (100%): الإشراف الفني والمتابعة 40% • التحصيل والخطط 35% • مجتمعات التعلم 25%",
      jobTitle: "معلم أول",
      goals: [
        {
          name: "تجويد الأداء التدريسي لمعلمي المادة عبر الزيارات الصفية التشاركية والمداولات الإشرافية",
          category: "هدف تشغيلي أساسي مرتبط بالمهام الوظيفية",
          kpis: [
            { resultName: "تنفيذ زيارات صفية ومداولات إشرافية دورية لمعلمي المادة مع خطط تحسين فردية", indicatorType: "نسبة", weight: 25, min: 85, target: 95, up: 100, suggestedEvidence: ["سجل الزيارات الصفية", "نماذج المداولات الإشرافية"] },
            { resultName: "متابعة إعداد الخطط الفصلية والسجلات المصاحبة وتوحيد معايير التقويم المستمر", indicatorType: "نسبة", weight: 15, min: 90, target: 95, up: 100, suggestedEvidence: ["كشوف متابعة السجلات والخطط", "محاضر اجتماعات الأسرة"] }
          ]
        },
        {
          name: "رفع مؤشرات التحصيل الدراسي للمادة عبر تحليل النتائج وتفعيل البرامج الإثرائية والعلاجية",
          category: "هدف يساهم في تطوير وتحسين العمل",
          kpis: [
            { resultName: "إعداد تقارير تحليل نتائج المادة لكل فصل دراسي ومتابعة أثر الخطط العلاجية على الفئات المستهدفة", indicatorType: "عدد", weight: 20, min: 2, target: 4, up: 6, suggestedEvidence: ["تقارير التحليل الإحصائي", "مؤشرات تحسن الطلبة"] },
            { resultName: "رعاية الطلبة المجيدين وإعدادهم للمسابقات العلمية والمنهجية", indicatorType: "عدد", weight: 15, min: 2, target: 4, up: 6, suggestedEvidence: ["كشوف الطلبة المجيدين", "نتائج المسابقات"] }
          ]
        },
        {
          name: "قيادة مجتمعات التعلم المهنية وتبادل الخبرات داخل المدرسة وخارجها",
          category: "هدف تطوير مهني ونقل أثر",
          kpis: [
            { resultName: "تخطيط وتنفيذ برامج إنماء مهني وحلقات نقاش تلبي الاحتياجات التدريبية لمعلمي المادة", indicatorType: "عدد", weight: 15, min: 2, target: 4, up: 6, suggestedEvidence: ["خطة الإنماء المهني", "كشوف الحضور والتقييم"] },
            { resultName: "تنفيذ مبادرة أو تبادل خبرات مع مدارس الولاية لتطوير ممارسات المادة", indicatorType: "عدد", weight: 10, min: 1, target: 2, up: 3, suggestedEvidence: ["تقرير تبادل الزيارات أو المبادرة"] }
          ]
        }
      ]
    },
    {
      id: "tpl_lab_tech",
      title: "فني مختبر علوم",
      desc: "3 أهداف متوازنة (100%): التشغيل والسلامة والرقمنة 35% • الابتكار والبحث والإذاعة 35% • التطوير المهني 30%",
      jobTitle: "فني مختبر علوم",
      goals: [
        {
          name: "رفع كفاءة تشغيل مختبرات العلوم وتطبيق معايير الأمن والسلامة وتنظيم العهدة إلكترونياً",
          category: "هدف تشغيلي أساسي مرتبط بالمهام الوظيفية",
          kpis: [
            { resultName: "تجهيز الدروس العملية والتجارب المقررة وتحديث جدول الحجوزات الأسبوعي بالتنسيق مع معلمي العلوم", indicatorType: "نسبة", weight: 20, min: 85, target: 95, up: 100, suggestedEvidence: ["كشوف التجهيز الأسبوعي", "تقارير تنفيذ التجارب من البوابة التعليمية"] },
            { resultName: "توثيق إجراءات الأمن والسلامة والمعايرة وتصنيف وترقيم الأدوات والكشافات والعهدة المخبرية", indicatorType: "نسبة", weight: 15, min: 85, target: 95, up: 100, suggestedEvidence: ["كشافات الدواليب المرقمة", "سجلات السلامة والمعايرة والعهدة"] }
          ]
        },
        {
          name: "توظيف موارد المختبر لتنمية مهارات البحث العلمي والابتكار وإبراز مواهب الطلبة",
          category: "هدف يساهم في تطوير وتحسين العمل",
          kpis: [
            { resultName: "حصر الطلبة الموهوبين وتقديم الدعم الفني المخبري لتنفيذ مشاريع وابتكارات وبحوث علمية", indicatorType: "عدد", weight: 20, min: 2, target: 4, up: 6, suggestedEvidence: ["استمارة حصر الطلبة الموهوبين", "صور وتقارير المشاريع الطلابية"] },
            { resultName: "التنسيق لتقديم فقرات إذاعية ومعارض علمية تبرز أنشطة المختبر والسلامة ومواهب الطلبة", indicatorType: "عدد", weight: 15, min: 2, target: 4, up: 6, suggestedEvidence: ["توثيق الفقرات الإذاعية", "صور المعارض والفعاليات العلمية"] }
          ]
        },
        {
          name: "تطوير الكفايات المهنية وتبادل الخبرات في مجال إدارة مختبرات العلوم",
          category: "هدف تطوير مهني ونقل أثر",
          kpis: [
            { resultName: "المشاركة في البرامج التدريبية والورش التخصصية الحضورية أو عبر منصة التدريب الإلكتروني", indicatorType: "عدد", weight: 15, min: 2, target: 3, up: 4, suggestedEvidence: ["شهادات البرامج التدريبية", "تقرير توظيف الأثر"] },
            { resultName: "تنفيذ ورشة عمل أو مجتمع تعلم مهني أو إعداد دليل تطبيقي لتجويد العمل المخبري", indicatorType: "عدد", weight: 15, min: 1, target: 2, up: 3, suggestedEvidence: ["كشف الحضور وتقييم الورشة", "الدليل التطبيقي أو ورقة العمل"] }
          ]
        }
      ]
    },
    {
      id: "tpl_specialist",
      title: "أخصائي مصادر تعلم / أنشطة مدرسية",
      desc: "3 أهداف متوازنة (100%): تفعيل المركز والأنشطة 40% • رعاية المواهب 35% • التحول الرقمي والإنماء 25%",
      jobTitle: "أخصائي مصادر تعلم / أنشطة",
      goals: [
        {
          name: "تفعيل مرافق وبرامج المدرسة لخدمة المناهج الدراسية وتنمية مهارات البحث والقراءة",
          category: "هدف تشغيلي أساسي مرتبط بالمهام الوظيفية",
          kpis: [
            { resultName: "تنفيذ حصص وبرامج منظمة لتوظيف المصادر والأنشطة بالتعاون مع معلمي المواد", indicatorType: "عدد", weight: 25, min: 15, target: 25, up: 35, suggestedEvidence: ["سجل التفعيل والحجوزات", "تقرير الاستخدام الشهري"] },
            { resultName: "تنظيم وجرد وتحديث الفهارس والأجهزة والمقتنيات بدقة تامة", indicatorType: "نسبة", weight: 15, min: 85, target: 95, up: 100, suggestedEvidence: ["كشوف الجرد والفهرسة"] }
          ]
        },
        {
          name: "اكتشاف ورعاية المواهب الطلابية وتمثيل المدرسة في المسابقات والفعاليات",
          category: "هدف يساهم في تطوير وتحسين العمل",
          kpis: [
            { resultName: "حصر الطلبة الموهوبين وتنفيذ برامج رعاية ومسابقات داخلية وخارجية", indicatorType: "عدد", weight: 20, min: 3, target: 5, up: 8, suggestedEvidence: ["سجل المواهب الطلابية", "شهادات المشاركة والمراكز"] },
            { resultName: "تنظيم فعاليات وبرامج إذاعية ومعارض لإبراز إبداعات الطلبة", indicatorType: "عدد", weight: 15, min: 2, target: 4, up: 6, suggestedEvidence: ["صور الفعاليات المعتمدة", "تقارير التنفيذ"] }
          ]
        },
        {
          name: "التحول الرقمي وتطوير الكفايات المهنية ونقل الأثر",
          category: "هدف تطوير مهني ونقل أثر",
          kpis: [
            { resultName: "تطبيق أداة أو مبادرة رقمية لتنظيم العمل وتسهيل خدمات المستفيدين", indicatorType: "عدد", weight: 15, min: 1, target: 2, up: 3, suggestedEvidence: ["توثيق المبادرة ورضا المستفيدين"] },
            { resultName: "حضور أو تقديم ورش تدريبية تخصصية وتبادل خبرات", indicatorType: "عدد", weight: 10, min: 2, target: 3, up: 4, suggestedEvidence: ["شهادات حضور / كشوف تنفيذ"] }
          ]
        }
      ]
    },
    {
      id: "tpl_counselor",
      title: "أخصائي اجتماعي / نفسي / توجيه مهني",
      desc: "3 أهداف متوازنة (100%): الرعاية والإرشاد الطلابي 45% • التوعية والشراكة المجتمعية 30% • الإنماء المهني 25%",
      jobTitle: "أخصائي اجتماعي / توجيه مهني",
      goals: [
        {
          name: "تعزيز الرعاية السلوكية والانضباط الطلابي أو الإرشاد المهني ومتابعة الحالات الفردية",
          category: "هدف تشغيلي أساسي مرتبط بالمهام الوظيفية",
          kpis: [
            { resultName: "دراسة ومتابعة الحالات الفردية / جلسات الإرشاد والتوجيه للطلبة وتوثيق خطط التدخل بنجاح", indicatorType: "نسبة", weight: 25, min: 85, target: 92, up: 98, suggestedEvidence: ["سجل متابعة الحالات (بسرية تامة)", "تقارير التقدم السلوكي أو المهني"] },
            { resultName: "تنفيذ برامج وقائية لتعزيز الانتظام الدراسي والانضباط السلوكي وخفض الغياب", indicatorType: "عدد", weight: 20, min: 3, target: 5, up: 8, suggestedEvidence: ["تقارير الغياب والانضباط", "نماذج البرامج الوقائية المنفذة"] }
          ]
        },
        {
          name: "تفعيل البرامج التوعوية والشراكة الفاعلة مع أولياء الأمور ومؤسسات المجتمع المحلي",
          category: "هدف يساهم في تطوير وتحسين العمل",
          kpis: [
            { resultName: "تنظيم لقاءات توعوية أو محاضرات أو استشارات للطلبة وأولياء الأمور بالتعاون مع الجهات المختصة", indicatorType: "عدد", weight: 20, min: 2, target: 4, up: 6, suggestedEvidence: ["كشوف الحضور وتوثيق اللقاءات", "استبانات قياس الأثر"] },
            { resultName: "إعداد مطبوعات أو مواد توعوية رقمية ورسائل توجيهية للمجتمع المدرسي", indicatorType: "عدد", weight: 10, min: 2, target: 4, up: 6, suggestedEvidence: ["نماذج النشرات والمواد التوعوية"] }
          ]
        },
        {
          name: "التطوير المهني وتوظيف الممارسات الحديثة في العمل الإرشادي",
          category: "هدف تطوير مهني ونقل أثر",
          kpis: [
            { resultName: "المشاركة في برامج تدريبية أو ملتقيات تخصصية وتوظيفها في المدرسة", indicatorType: "عدد", weight: 15, min: 2, target: 3, up: 4, suggestedEvidence: ["شهادات الحضور وتقرير الأثر"] },
            { resultName: "تقديم ورقة عمل أو مبادرة إرشادية أو دراسة ظاهرة تربوية داخل المدرسة", indicatorType: "عدد", weight: 10, min: 1, target: 2, up: 3, suggestedEvidence: ["ورقة العمل أو الدراسة المعتمدة"] }
          ]
        }
      ]
    },
    {
      id: "tpl_admin",
      title: "منسق شؤون مدرسية / إداري مدرسة",
      desc: "3 أهداف متوازنة (100%): جودة التنظيم الإداري والبوابة 45% • التحول الرقمي والأرشفة 30% • التطوير المهني 25%",
      jobTitle: "منسق شؤون مدرسية",
      goals: [
        {
          name: "رفع كفاءة التنظيم الإداري وإنجاز المعاملات والمراسلات بدقة والتزام زمني عالٍ",
          category: "هدف تشغيلي أساسي مرتبط بالمهام الوظيفية",
          kpis: [
            { resultName: "إنجاز المراسلات الرسمية وتحديث بيانات البوابة التعليمية والملفات الإدارية ضمن المدة المحددة", indicatorType: "نسبة", weight: 25, min: 90, target: 96, up: 100, suggestedEvidence: ["سجل الصادر والوارد", "تقارير دقة البيانات بالبوابة"] },
            { resultName: "تنظيم محاضر الاجتماعات والتقارير الدورية واللجان المدرسية وحفظها بصورة معتمدة", indicatorType: "نسبة", weight: 20, min: 90, target: 95, up: 100, suggestedEvidence: ["ملفات محاضر الاجتماعات", "فهرس اللجان المدرسية"] }
          ]
        },
        {
          name: "تطوير الأرشفة الإلكترونية وتبسيط إجراءات العمل الإداري بالمدرسة",
          category: "هدف يساهم في تطوير وتحسين العمل",
          kpis: [
            { resultName: "رقمنة وأرشفة السجلات والملفات الإدارية لتسهيل الوصول والاسترجاع الفوري", indicatorType: "نسبة", weight: 20, min: 80, target: 90, up: 100, suggestedEvidence: ["هيكل الأرشيف الإلكتروني", "نماذج السجلات المؤرشفة"] },
            { resultName: "تنفيذ مبادرة أو نماذج إلكترونية لتسريع الخدمات الإدارية للمعلمين وأولياء الأمور", indicatorType: "عدد", weight: 10, min: 1, target: 2, up: 3, suggestedEvidence: ["نماذج المبادرة ورضا المستفيدين"] }
          ]
        },
        {
          name: "تطوير المهارات الإدارية والتقنية ونقل الخبرات للزملاء",
          category: "هدف تطوير مهني ونقل أثر",
          kpis: [
            { resultName: "حضور برامج تدريبية في الإدارة المكتبية والتحول الرقمي وتطبيقها عملياً", indicatorType: "عدد", weight: 15, min: 2, target: 3, up: 4, suggestedEvidence: ["شهادات الحضور"] },
            { resultName: "تقديم ورشة أو دليل إرشادي مبسّط للإجراءات الإدارية أو البوابة التعليمية", indicatorType: "عدد", weight: 10, min: 1, target: 2, up: 3, suggestedEvidence: ["الدليل الإرشادي أو كشف الورشة"] }
          ]
        }
      ]
    }
  ];

  /* ==================== EJADA SCORING & SMART AUDIT ENGINE ==================== */

  function evaluateKpi(kpi) {
    const actual = Number(kpi.actual) || 0;
    const min = Number(kpi.min) || 0;
    const target = Number(kpi.target) || 1;
    const up = Number(kpi.up) || target;
    const weight = Number(kpi.weight) || 0;

    let tier = "below";
    let tierLabel = "دون الحد الأدنى";
    let multiplier = 0;

    if (actual <= 0) {
      tier = "below";
      tierLabel = "لم يبدأ بعد";
      multiplier = 0;
    } else if (actual >= up && up > 0) {
      tier = "up";
      tierLabel = "يفوق المستهدف";
      multiplier = 1.15;
    } else if (actual >= target && target > 0) {
      tier = "target";
      tierLabel = "محقق للمستهدف";
      const span = Math.max(up - target, 1);
      multiplier = 1.0 + 0.15 * ((actual - target) / span);
    } else if (actual >= min && min > 0) {
      tier = "min";
      tierLabel = "الحد الأدنى";
      const span = Math.max(target - min, 1);
      multiplier = 0.70 + 0.30 * ((actual - min) / span);
    } else {
      tier = "below";
      tierLabel = "دون الحد الأدنى";
      multiplier = min > 0 ? Math.max(0, 0.65 * (actual / min)) : 0;
    }

    const rawPct = target > 0 ? Math.min(120, Math.round((actual / target) * 100)) : 0;
    const earnedPoints = Math.min(weight * 1.15, weight * multiplier);

    return { tier, tierLabel, rawPct, earnedPoints, multiplier };
  }

  function evaluateProfile(profile) {
    const goals = (profile && profile.goals) || [];
    let totalWeight = 0;
    let totalKpis = 0;
    let metCount = 0;
    let exceedCount = 0;
    let totalEarned = 0;
    let rawSum = 0;
    let totalEvidenceFiles = 0;
    let kpisWithEvidence = 0;

    goals.forEach((g) => {
      (g.kpis || []).forEach((k) => {
        totalKpis++;
        totalWeight += Number(k.weight) || 0;
        const ev = evaluateKpi(k);
        totalEarned += ev.earnedPoints;
        rawSum += Math.min(100, ev.rawPct);
        if (ev.tier === "target" || ev.tier === "up") metCount++;
        if (ev.tier === "up") exceedCount++;
        const evCount = (k.evidences || []).length;
        totalEvidenceFiles += evCount;
        if (evCount > 0) kpisWithEvidence++;
      });
    });

    const weightedScore = totalWeight > 0 ? Math.min(100, (totalEarned / totalWeight) * 100) : 0;
    const rawBonusScore = totalWeight > 0 ? (totalEarned / totalWeight) * 100 : 0;
    const avgCompletion = totalKpis > 0 ? Math.round(rawSum / totalKpis) : 0;
    const evidenceCoverage = totalKpis > 0 ? Math.round((kpisWithEvidence / totalKpis) * 100) : 0;

    let ratingLabel = "في بداية التنفيذ";
    let ratingClass = "tier-below";
    if (rawBonusScore >= 106) {
      ratingLabel = "يفوق التوقعات (متميز)";
      ratingClass = "tier-up";
    } else if (rawBonusScore >= 90) {
      ratingLabel = "يلبي التوقعات (جيد جداً)";
      ratingClass = "tier-target";
    } else if (rawBonusScore >= 65) {
      ratingLabel = "يلبي جزئياً (مقبول)";
      ratingClass = "tier-min";
    } else if (rawBonusScore > 0) {
      ratingLabel = "قيد التنفيذ (دون المتوقع حالياً)";
      ratingClass = "tier-below";
    }

    return {
      totalWeight,
      totalGoals: goals.length,
      totalKpis,
      metCount,
      exceedCount,
      weightedScore: Number(weightedScore.toFixed(1)),
      rawBonusScore: Number(rawBonusScore.toFixed(1)),
      avgCompletion,
      totalEvidenceFiles,
      kpisWithEvidence,
      evidenceCoverage,
      ratingLabel,
      ratingClass
    };
  }

  function auditSmartGoals(profile) {
    const issues = [];
    const stats = evaluateProfile(profile);

    if (stats.totalGoals < 2 || stats.totalGoals > 5) {
      issues.push({
        level: "warn",
        msg: `عدد الأهداف الحالية (${stats.totalGoals}) — توصي منظومة إجادة عادةً بين 3 إلى 5 أهداف رئيسية متوازنة.`
      });
    }
    if (stats.totalWeight !== 100) {
      issues.push({
        level: "danger",
        msg: `مجموع الأوزان الحالية يساوي ${stats.totalWeight}%، ويجب أن يساوي 100% بالضبط للقبول في منصة إجادة.`
      });
    }

    ((profile && profile.goals) || []).forEach((g, gi) => {
      if (!g.name || g.name.trim().length < 10) {
        issues.push({ level: "warn", msg: `الهدف (${gi + 1}): صياغة الهدف قصيرة جداً، يُفضّل توضيح النتيجة والأثر.` });
      }
      if (!g.kpis || g.kpis.length === 0) {
        issues.push({ level: "danger", msg: `الهدف (${gi + 1}): لا يحتوي على أي نتائج رئيسية قابلة للقياس.` });
      }
      (g.kpis || []).forEach((k, ki) => {
        const min = Number(k.min), target = Number(k.target), up = Number(k.up);
        if (!(min < target && target < up)) {
          issues.push({
            level: "danger",
            msg: `الهدف ${gi + 1} / مؤشر ${ki + 1}: عتبات القياس غير متصاعدة (الحد الأدنى ${min}، المستهدف ${target}، فوق المستهدف ${up}).`
          });
        }
        if (k.indicatorType === "نسبة" && (up > 100 || min < 0)) {
          issues.push({
            level: "warn",
            msg: `الهدف ${gi + 1} / مؤشر ${ki + 1}: مؤشر النسبة يجب أن يكون بين 0 و 100.`
          });
        }
        if ((Number(k.weight) || 0) <= 0) {
          issues.push({ level: "danger", msg: `الهدف ${gi + 1} / مؤشر ${ki + 1}: الوزن النسبي يجب أن يكون أكبر من صفر.` });
        }
      });
    });

    const dangerCount = issues.filter((i) => i.level === "danger").length;
    const warnCount = issues.filter((i) => i.level === "warn").length;
    const score = Math.max(0, 100 - dangerCount * 20 - warnCount * 8);

    return { issues, score, dangerCount, warnCount };
  }

  function createProfileFromTemplate(fields, templateId) {
    const tpl = ROLE_TEMPLATES.find((t) => t.id === templateId);
    return {
      id: uid("prof"),
      employeeName: fields.employeeName || "موظف جديد",
      jobTitle: fields.jobTitle || (tpl ? tpl.jobTitle : "معلم مادة"),
      schoolName: fields.schoolName || "",
      governorate: fields.governorate || "سلطنة عُمان",
      ministry: "سلطنة عُمان — وزارة التعليم",
      academicYear: fields.academicYear || "2026 / 2027م",
      directManager: fields.directManager || "",
      supervisor: fields.supervisor || "",
      customLogo: fields.customLogo || null,
      goals: tpl
        ? tpl.goals.map((g) => ({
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
          }))
        : [],
      initiatives: [],
      visits: []
    };
  }

  function createInitialState() {
    // Clean raw state for teacher distribution — triggers First-Run Welcome Setup
    return {
      version: 1,
      edition: "teachers-clean",
      theme: "light",
      needsOnboarding: true,
      activeProfileId: null,
      profiles: [],
      weeklyReminder: {
        enabled: true,
        dayOfWeek: 0, // Sunday (الأحد — بداية أسبوع العمل في سلطنة عُمان)
        hour: 8,
        notificationsEnabled: false,
        lastNotifiedWeekKey: null,
        lastDismissedWeekKey: null
      }
    };
  }

  global.EjadaDefaults = {
    GOAL_CATEGORIES,
    INDICATOR_TYPES,
    ROLE_TEMPLATES,
    SAMPLE_INITIATIVE_TEMPLATE,
    uid,
    createProfileFromTemplate,
    createInitialState,
    evaluateKpi,
    evaluateProfile,
    auditSmartGoals
  };
})(window);
