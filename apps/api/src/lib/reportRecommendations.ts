/**
 * What the report tells the customer to do, per predicted class.
 *
 * One entry per class, holding the English actions and the Arabic actions for the same
 * inspection. Keeping them together is the point: the two languages cannot drift out of
 * step, and a class added here arrives in both reports at once.
 */

export type RecommendedActions = { en: string[]; ar: string[] };

export const RECOMMENDATIONS: Record<string, RecommendedActions> = {
  Clean: {
    en: [
      'Module operating under clean surface conditions. Maintain the standard bi-monthly visual survey.',
      'Record the inspection date and the irradiance reading, so the next comparison has a baseline.',
      'Keep the module clear of new shading from equipment, cabling or vegetation.',
    ],
    ar: [
      'اللوح يعمل بسطح نظيف. حافظ على الفحص البصري الدوري كل شهرين.',
      'سجّل تاريخ الفحص وقيمة الإشعاع، عشان المقارنة الجاية يكون لها أساس.',
      'خلي اللوح بعيد عن أي تظليل جديد من معدات أو كابلات أو نباتات.',
    ],
  },
  'Bird-Drop': {
    en: [
      'Localized organic fouling detected. Schedule a manual soft-brush wash of the affected modules.',
      'Wash with demineralised water and a non-abrasive brush; never scrape dry droppings, they scratch the glass.',
      'Re-inspect the same module within two weeks: a hotspot under dried droppings can pit the cell.',
      'Record the cleaning date so the soiling rate stays measurable.',
    ],
    ar: [
      'اتساخ عضوي موضعي. حدّد غسيل يدوي بفرشاة ناعمة للألواح المصابة.',
      'اغسل بمياه منزوعة الأملاح وبفرشاة غير كاشطة، ومتكشطش المخلفات ناشفة لأنها بتجرح الزجاج.',
      'أعد فحص نفس اللوح خلال أسبوعين: النقطة الساخنة تحت المخلفات الجافة ممكن تحرق الخلية.',
      'سجّل تاريخ التنظيف عشان معدل الاتساخ يفضل قابل للقياس.',
    ],
  },
  Dusty: {
    en: [
      'Uniform particulate soiling layer identified. Wash the array when the measured soiling loss exceeds your cleaning threshold.',
      'Prefer early-morning washing, when the modules are cool and irradiance is low.',
      'For a manual wash, work from the top down and rinse before brushing to avoid abrasion.',
      'Track the soiling rate monthly so the cleaning interval follows the site rather than a fixed calendar.',
    ],
    ar: [
      'طبقة غبار منتظمة على السطح. اغسل المصفوفة لما الفقد المقاس يتجاوز حد التنظيف بتاعك.',
      'الأفضل الغسيل في أول الصبح لما الألواح تكون باردة والإشعاع منخفض.',
      'لو الغسيل يدوي، اشتغل من فوق لتحت واشطف قبل الفرشة عشان تتجنب الخدش.',
      'تابع معدل الاتساخ شهريًا عشان ميعاد التنظيف يتبع الموقع مش تقويم ثابت.',
    ],
  },
  'Snow-Covered': {
    en: [
      'Severe snow accumulation. Monitor natural snow shed before intervening.',
      'If clearing is necessary, use a non-abrasive rake only, and never strike the glass.',
      'Check the mounting structure for the added snow load, at the low edge and at the clamps.',
      'After the melt, re-inspect for micro-cracks and water ingress at the frame.',
    ],
    ar: [
      'تراكم ثلج كثيف. راقب سقوط الثلج طبيعيًا قبل أي تدخل.',
      'لو التنظيف ضروري، استخدم ممسحة غير كاشطة بس، ومتضربش الزجاج.',
      'افحص هيكل التثبيت من حمل الثلج الزائد، عند الحرف السفلي وعند المشابك.',
      'بعد ذوبان الثلج، أعد الفحص للتأكد من عدم وجود شروخ دقيقة أو تسرب مياه عند الإطار.',
    ],
  },
  'Electrical-Damage': {
    en: [
      'CRITICAL: Possible internal hotspot, bypass diode failure or string mismatch. Isolate the string before any further work.',
      'Perform on-site thermal imaging and a string IV curve trace before re-energising.',
      'Check the junction box for water ingress and replace any bypass diode showing thermal discolouration.',
      'Do not re-energise the string until the insulation resistance test passes.',
      'Log the module serial number and the measurements in the work order.',
    ],
    ar: [
      'حرج: احتمال نقطة ساخنة داخلية أو تلف دايوود تجاوز أو عدم توافق في السلسلة. افصل السلسلة قبل أي شغل إضافي.',
      'اعمل تصوير حراري في الموقع وتتبع منحنى التيار والجهد للسلسلة قبل إعادة التوصيل.',
      'افحص صندوق التوصيل من تسرب المياه، واستبدل أي دايوود تجاوز ظهر عليه تغيّر لوني حراري.',
      'متوصلش السلسلة بالكهرباء غير بعد ما اختبار مقاومة العزل ينجح.',
      'سجّل رقم سيريال اللوح والقياسات في أمر الشغل.',
    ],
  },
  'Physical-Damage': {
    en: [
      'CRITICAL: Mechanical glass fracture or delamination observed. Disconnect the module and replace it.',
      'A cracked module lets moisture into the cells; do not re-energise it to "test" it.',
      'Run a string-level insulation resistance test before re-energising the rest of the array.',
      'Record the serial number and attach the new module datasheet to the site file for the warranty claim.',
      'Re-check the clamps around the damaged module: a crack that starts at a clamp edge usually means over-torqued hardware.',
    ],
    ar: [
      'حرج: كسر ميكانيكي في الزجاج أو انفصال طبقات. افصل اللوح واستبدله.',
      'اللوح المشروخ بيسرّب رطوبة للخلايا، فمتوصّلوش بالكهرباء «للاختبار».',
      'اعمل اختبار مقاومة عزل على مستوى السلسلة قبل إعادة توصيل باقي المصفوفة.',
      'سجّل رقم السيريال، وأرفق ورقة بيانات اللوح الجديد بملف الموقع لمطالبة الضمان.',
      'أعد فحص المشابك حول اللوح المصاب: كسر يبدأ من حرف مشبك غالبًا معناه ربط أزيد من اللازم.',
    ],
  },
};

/** The actions for a predicted class, in both languages, or nothing for an unknown class. */
export const recommendationsFor = (predictedClass?: string | null): RecommendedActions | null => {
  if (!predictedClass) return null;
  return RECOMMENDATIONS[predictedClass] || null;
};
