/**
 * Recognizers for Egyptian, Saudi and Emirati personal data.
 *
 * Design rule: a failed checksum lowers confidence, it does not make a value
 * safe to send. For a redaction tool a false negative costs a customer record,
 * a false positive costs one bracketed token, so the structural recognizers
 * flag first and label confidence second.
 */

export const TYPES = {
  EG_NID: 'EG_NID',
  SA_ID: 'SA_ID',
  AE_EID: 'AE_EID',
  MOBILE: 'MOBILE',
  IBAN: 'IBAN',
  CARD: 'CARD',
  NAME: 'NAME',
  ADDRESS: 'ADDRESS',
};

// ---------- checksums ----------

const EG_WEIGHTS = [2, 7, 6, 5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

export function egyptianCheckDigit(first13) {
  if (!/^\d{13}$/.test(first13)) return null;
  const sum = first13.split('').reduce((acc, d, i) => acc + Number(d) * EG_WEIGHTS[i], 0);
  let check = 11 - (sum % 11);
  if (check > 9) check -= 10;
  return check;
}

export function isValidEgyptianId(value) {
  const digits = String(value).replace(/\D/g, '');
  if (!/^[23]\d{13}$/.test(digits)) return { shape: false, checksum: false };
  const check = egyptianCheckDigit(digits.slice(0, 13));
  const month = Number(digits.slice(3, 5));
  const day = Number(digits.slice(5, 7));
  const governorate = Number(digits.slice(7, 9));
  const dateOk = month >= 1 && month <= 12 && day >= 1 && day <= 31;
  const govOk = (governorate >= 1 && governorate <= 35) || governorate === 88;
  return { shape: dateOk && govOk, checksum: check === Number(digits[13]) };
}

/** Saudi national ID / Iqama: 10 digits, 1 = citizen, 2 = resident. */
export function isValidSaudiId(value) {
  const digits = String(value).replace(/\D/g, '');
  if (!/^[12]\d{9}$/.test(digits)) return { shape: false, checksum: false };
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let d = Number(digits[i]);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  const check = (10 - (sum % 10)) % 10;
  return { shape: true, checksum: check === Number(digits[9]) };
}

/** UAE Emirates ID: 784-YYYY-NNNNNNN-C, 15 digits, Luhn. */
export function isValidEmiratesId(value) {
  const digits = String(value).replace(/\D/g, '');
  if (!/^784\d{12}$/.test(digits)) return { shape: false, checksum: false };
  return { shape: true, checksum: luhn(digits) };
}

export function luhn(value) {
  const digits = String(value).replace(/\D/g, '');
  if (digits.length < 12) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/** IBAN mod-97, with the country lengths we support. */
export const IBAN_LENGTHS = { EG: 29, SA: 24, AE: 23 };

export function isValidIban(value) {
  const compact = String(value).replace(/[\s-]/g, '').toUpperCase();
  const country = compact.slice(0, 2);
  const expected = IBAN_LENGTHS[country];
  if (!expected || compact.length !== expected || !/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(compact)) {
    return { shape: false, checksum: false };
  }
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  let remainder = 0;
  for (const digit of numeric) remainder = (remainder * 10 + Number(digit)) % 97;
  return { shape: true, checksum: remainder === 1 };
}

// ---------- gazetteers ----------

export const EG_GOVERNORATES = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'الدقهلية', 'البحر الأحمر', 'البحيرة', 'الفيوم', 'الغربية',
  'الإسماعيلية', 'المنوفية', 'المنيا', 'القليوبية', 'الوادي الجديد', 'السويس', 'أسوان', 'أسيوط',
  'بني سويف', 'بورسعيد', 'دمياط', 'الشرقية', 'جنوب سيناء', 'كفر الشيخ', 'مطروح', 'الأقصر',
  'قنا', 'شمال سيناء', 'سوهاج',
];

export const CITIES = [
  'الزقازيق', 'القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'طنطا', 'أسيوط', 'المنيا', 'سوهاج',
  'بورسعيد', 'دمياط', 'الإسماعيلية', 'السويس', 'الأقصر', 'أسوان', 'الغردقة', 'شرم الشيخ',
  'مدينة نصر', 'المعادي', 'المهندسين', '6 أكتوبر', 'الشيخ زايد', 'العبور', 'العاشر من رمضان',
  'الرياض', 'جدة', 'الدمام', 'الخبر', 'مكة', 'المدينة المنورة', 'الطائف', 'أبها', 'تبوك',
  'دبي', 'أبوظبي', 'الشارقة', 'عجمان', 'العين', 'رأس الخيمة', 'الفجيرة',
];

const ADDRESS_MARKERS = ['شارع', 'ش ', 'حي', 'مدينة', 'قرية', 'برج', 'عمارة', 'طريق', 'ميدان', 'كومباوند'];

export const GIVEN_NAMES = [
  'أحمد', 'محمد', 'محمود', 'مصطفى', 'مصطفي', 'عمر',
  'عمرو', 'علي', 'على', 'حسن', 'حسين', 'إبراهيم',
  'ابراهيم', 'يوسف', 'كريم', 'طارق', 'خالد', 'سامي',
  'سامح', 'هشام', 'شريف', 'وليد', 'ياسر', 'أيمن',
  'ايمن', 'عماد', 'رمضان', 'سعيد', 'صلاح', 'فتحي',
  'مجدي', 'نبيل', 'نادر', 'عادل', 'عاطف', 'عبدالله',
  'عبد الله', 'عبدالرحمن', 'عبد الرحمن', 'عبدالعزيز', 'عبد العزيز', 'مينا',
  'بيشوي', 'مارك', 'جورج', 'مريم', 'فاطمة', 'فاطمه',
  'عائشة', 'عايشه', 'نور', 'نورهان', 'دعاء', 'سارة',
  'ساره', 'منى', 'مني', 'هدى', 'هند', 'رانيا',
  'ياسمين', 'أمل', 'امل', 'إيمان', 'ايمان', 'شيماء',
  'دينا', 'هبة', 'هبه', 'مي', 'سلمى', 'سلمي',
  'ملك', 'جميلة', 'خديجة', 'زينب', 'أسماء', 'اسماء',
  'فهد', 'سلطان', 'تركي', 'بندر', 'ماجد', 'سعود',
  'ناصر', 'راشد', 'سيف', 'حمدان', 'مروان', 'خليفة',
  'زايد', 'سالم', 'عبدالرحيم', 'لمى', 'لطيفة', 'شما',
  'علياء', 'روان', 'جنى', 'نورة', 'عبد', 'الله',
  'الرحمن', 'الرحيم', 'العزيز', 'السلام', 'الستار', 'الوهاب',
  'إسماعيل', 'إيهاب', 'أشرف', 'أمجد', 'أنس', 'باسم',
  'بلال', 'تامر', 'ثابت', 'جابر', 'جاد', 'جمال',
  'حازم', 'حمدي', 'رأفت', 'راغب', 'ربيع', 'رجب',
  'رمزي', 'سليمان', 'سمير', 'شادي', 'صابر', 'صفوت',
  'ضياء', 'طلعت', 'عز', 'عصام', 'علاء', 'عوض',
  'فؤاد', 'كمال', 'لؤي', 'ماهر', 'محسن', 'مدحت',
  'مراد', 'معتز', 'ممدوح', 'منتصر', 'منصور', 'نجيب',
  'نصار', 'نعمان', 'نورالدين', 'هاني', 'وائل', 'وجدي',
  'يحيى', 'يعقوب', 'أمينة', 'آية', 'إسراء', 'أنغام',
  'إنجي', 'بسمة', 'بشرى', 'تسنيم', 'تهاني', 'جهاد',
  'حنان', 'حياة', 'رحمه', 'رشا', 'رضوى', 'رنا',
  'سماح', 'سمية', 'سهام', 'صفاء', 'ضحى', 'عبير',
  'عزة', 'علا', 'غادة', 'فرح', 'قمر', 'كريمة',
  'لبنى', 'ليلى', 'ماجدة', 'مروة', 'منال', 'منة',
  'مها', 'ميار', 'نادية', 'نرمين', 'نسرين', 'نعمة',
  'نهى', 'نورا', 'وفاء', 'يسرا', 'آلاء', 'شروق',
  'سمر', 'بدر', 'ثامر', 'جاسر', 'حمد', 'حمود',
  'سعد', 'شايع', 'صقر', 'ضاري', 'طلال', 'عبداللطيف',
  'عثمان', 'عمران', 'فارس', 'فيصل', 'مبارك', 'متعب',
  'مشعل', 'مصعب', 'مطر', 'ميثم', 'نواف', 'هزاع',
  'أروى', 'أضواء', 'بدور', 'بشاير', 'جواهر', 'حصة',
  'دانة', 'دلال', 'رزان', 'ريم', 'شهد', 'صيتة',
  'غالية', 'لولوة', 'منيرة', 'ميثاء', 'نوف', 'هيا',
  'وضحى',
];

export const FAMILY_NAMES = [
  'حسن', 'حسين', 'السيد', 'الشافعي', 'عبدالعال', 'الجندي',
  'الشريف', 'النجار', 'الحداد', 'الخطيب', 'منصور', 'سليمان',
  'إسماعيل', 'اسماعيل', 'عبدالحميد', 'رمضان', 'شعبان', 'متولي',
  'غنيم', 'عوض', 'سعفان', 'بدوي', 'الزيني', 'الشامي',
  'الفقي', 'سعيد', 'عبدالله', 'القحطاني', 'الغامدي', 'العتيبي',
  'الشهري', 'الحربي', 'الدوسري', 'المطيري', 'الزهراني', 'السبيعي',
  'الشمري', 'العنزي', 'البلوشي', 'المنصوري', 'النعيمي', 'المرزوقي',
  'الحمادي', 'الفهد', 'الصباح', 'المهيري', 'الكعبي', 'الظاهري',
  'الألفي', 'البدوي', 'البنا', 'الجزار', 'الحلواني', 'الخشاب',
  'الديب', 'الزيات', 'السقا', 'الشاذلي', 'الشرقاوي', 'الششتاوي',
  'الصعيدي', 'الطحاوي', 'العشري', 'الغزالي', 'الفتاح', 'القاضي',
  'القليوبي', 'المليجي', 'الهواري', 'الوكيل', 'بدر', 'بركات',
  'بسيوني', 'توفيق', 'جاد', 'حجازي', 'حسنين', 'خليل',
  'درويش', 'رجائي', 'زهران', 'سالم', 'سعداوي', 'سلامة',
  'سيف', 'شلبي', 'صبري', 'صيام', 'ضاحي', 'عبدالرازق',
  'عبدالفتاح', 'عبدالمنعم', 'عرابي', 'عرفة', 'عطية', 'عليوة',
  'فايد', 'فتحي', 'قرني', 'كامل', 'مرسي', 'مسعود',
  'مصيلحي', 'مهران', 'نجم', 'هريدي', 'يوسف', 'الأنصاري',
  'الجهني', 'الحميد', 'الخالدي', 'الدعجاني', 'الرشيدي', 'الرويلي',
  'السلمي', 'السويدي', 'الصقير', 'العجمي', 'العلي', 'الفيفي',
  'الكناني', 'المالكي', 'المهنا', 'النفيعي', 'الهاجري', 'الوادعي',
  'اليامي', 'الجابري', 'الحوسني', 'الخوري', 'الرميثي', 'الشامسي',
  'الصوافي', 'العامري', 'العبيدي', 'الفارسي', 'القاسمي', 'الكواري',
  'المزروعي', 'النقبي', 'الهاشمي', 'اليبهوني', 'بوهندي', 'بوراشد',
  'عبيد', 'لوتاه', 'منصوري', 'ناصر',
];

const GAZETTEER = new Set([...GIVEN_NAMES, ...FAMILY_NAMES]);
const ARABIC_WORD = /^[\u0621-\u064A][\u0621-\u064A\u0640'-]{1,}$/;

// ---------- recognizers ----------

function pushSpan(spans, type, start, end, meta = {}) {
  spans.push({ type, start, end, ...meta });
}

export function findStructured(text) {
  const spans = [];

  // IBAN, with or without spaces
  const ibanRe = /\b([A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,32})\b/g;
  let m;
  while ((m = ibanRe.exec(text))) {
    const raw = m[1];
    const result = isValidIban(raw);
    if (result.shape) {
      pushSpan(spans, TYPES.IBAN, m.index, m.index + raw.length, { valid: result.checksum });
    }
  }

  // Cards
  const cardRe = /\b(?:\d[ -]?){12,18}\d\b/g;
  while ((m = cardRe.exec(text))) {
    const raw = m[0];
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) continue;
    if (!/^[3-6]/.test(digits)) continue;
    // Shape gate only: a bad Luhn digit is still card-shaped data and stays redacted in soft mode.
    pushSpan(spans, TYPES.CARD, m.index, m.index + raw.length, { valid: luhn(digits) });
  }

  // Egyptian national ID
  const egRe = /(?<!\d)([23]\d{13})(?!\d)/g;
  while ((m = egRe.exec(text))) {
    const raw = m[1];
    const result = isValidEgyptianId(raw);
    if (!result.shape) continue;
    pushSpan(spans, TYPES.EG_NID, m.index, m.index + raw.length, { valid: result.checksum });
  }

  // Saudi national ID / Iqama
  const saRe = /(?<!\d)([12]\d{9})(?!\d)/g;
  while ((m = saRe.exec(text))) {
    const raw = m[1];
    const result = isValidSaudiId(raw);
    if (!result.shape) continue;
    pushSpan(spans, TYPES.SA_ID, m.index, m.index + raw.length, { valid: result.checksum });
  }

  // UAE Emirates ID
  const aeRe = /(?<!\d)(784[ -]?\d{4}[ -]?\d{7}[ -]?\d)(?!\d)/g;
  while ((m = aeRe.exec(text))) {
    const raw = m[1];
    const result = isValidEmiratesId(raw);
    if (!result.shape) continue;
    pushSpan(spans, TYPES.AE_EID, m.index, m.index + raw.length, { valid: result.checksum });
  }

  // Mobiles: Egypt, Saudi, UAE, in local and international forms
  const phonePatterns = [
    { re: /(?<!\d)(?:\+?20|0020|0)1[0125]\d{8}(?!\d)/g, country: 'EG' },
    { re: /(?<!\d)(?:\+?966|00966|0)5\d{8}(?!\d)/g, country: 'SA' },
    { re: /(?<!\d)(?:\+?971|00971|0)5\d{8}(?!\d)/g, country: 'AE' },
  ];
  for (const pattern of phonePatterns) {
    while ((m = pattern.re.exec(text))) {
      pushSpan(spans, TYPES.MOBILE, m.index, m.index + m[0].length, { country: pattern.country, valid: true });
    }
  }

  return spans;
}

export function findNames(text) {
  const spans = [];
  const tokens = [...text.matchAll(/[\u0621-\u064A]+/g)];
  let run = [];
  const flush = () => {
    if (run.length >= 2) {
      pushSpan(spans, TYPES.NAME, run[0].index, run[run.length - 1].index + run[run.length - 1][0].length, {
        tokens: run.length,
        valid: true,
      });
    }
    run = [];
  };
  for (const token of tokens) {
    const word = token[0];
    if (GAZETTEER.has(word) && ARABIC_WORD.test(word)) run.push(token);
    else flush();
  }
  flush();
  return spans;
}

export function findAddresses(text) {
  const spans = [];
  const places = [...EG_GOVERNORATES, ...CITIES].sort((a, b) => b.length - a.length);

  // Marker-anchored: "شارع ...، الرياض" / "حي النزهة، أبوظبي"
  for (const marker of ADDRESS_MARKERS) {
    let from = 0;
    for (;;) {
      const index = text.indexOf(marker, from);
      if (index < 0) break;
      from = index + marker.length;
      const window = text.slice(index, Math.min(text.length, index + 60));
      const place = places.find((candidate) => window.includes(candidate));
      if (!place) continue;
      const placeIndex = text.indexOf(place, index);
      spans.push({ type: TYPES.ADDRESS, start: index, end: placeIndex + place.length, valid: true, place });
    }
  }

  // Number-anchored: "الرياض 12345" or "٧ الرياض"
  for (const place of places) {
    let from = 0;
    for (;;) {
      const index = text.indexOf(place, from);
      if (index < 0) break;
      from = index + place.length;
      const before = text.slice(Math.max(0, index - 15), index);
      const number = /(\d{1,4})\s*$/.exec(before);
      if (!number) continue;
      const start = Math.max(0, index - 15) + number.index;
      spans.push({ type: TYPES.ADDRESS, start, end: index + place.length, valid: true, place });
    }
  }

  return spans;
}

// EG national IDs are 14 digits, which is also a card length: when both shapes
// match, the one carrying a plausible Egyptian birth date and governorate wins.
const PRIORITY = [TYPES.IBAN, TYPES.EG_NID, TYPES.AE_EID, TYPES.SA_ID, TYPES.CARD, TYPES.MOBILE, TYPES.ADDRESS, TYPES.NAME];

/**
 * Arabic-Indic (U+0660..U+0669) and extended Arabic-Indic (U+06F0..U+06F9)
 * digits map to ASCII one-to-one, so a normalized copy keeps every offset.
 */
export function normalizeDigits(text) {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (char) => {
    const code = char.codePointAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

export function detect(text, { names = true, addresses = true, strict = false } = {}) {
  let found = [...findStructured(normalizeDigits(text))];
  if (strict) found = found.filter((span) => span.valid !== false);
  if (addresses) found.push(...findAddresses(text));
  if (names) found.push(...findNames(text));

  found.sort((a, b) => a.start - b.start || PRIORITY.indexOf(a.type) - PRIORITY.indexOf(b.type) || b.end - a.end);
  const kept = [];
  for (const span of found) {
    if (kept.some((other) => span.start < other.end && other.start < span.end)) continue;
    kept.push(span);
  }
  return kept.sort((a, b) => a.start - b.start);
}
