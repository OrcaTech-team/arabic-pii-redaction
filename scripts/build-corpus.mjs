#!/usr/bin/env node
/**
 * Builds fixtures/corpus.jsonl.
 *
 * Every document is assembled from labeled segments, so the ground truth is
 * exact by construction. Values are synthetic: the checksum generators below
 * produce numbers that are valid for the published rules, and the "invalid"
 * bucket produces the same shapes with a wrong check digit, an impossible date,
 * or an unknown governorate.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  egyptianCheckDigit,
  isValidSaudiId,
  isValidEmiratesId,
  isValidIban,
  luhn,
  isValidEgyptianId,
} from '../src/recognizers.js';

const OUT = path.resolve(import.meta.dirname, '..', 'fixtures', 'corpus.jsonl');

// deterministic PRNG so the corpus is reproducible
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = mulberry32(20261228);
const digits = (n) => Array.from({ length: n }, () => Math.floor(random() * 10)).join('');
const pick = (list) => list[Math.floor(random() * list.length)];

function egNid({ valid = true } = {}) {
  const century = pick(['2', '3']);
  const year = century === '2' ? String(50 + Math.floor(random() * 50)) : String(Math.floor(random() * 26)).padStart(2, '0');
  const month = String(1 + Math.floor(random() * 12)).padStart(2, '0');
  const day = String(1 + Math.floor(random() * 28)).padStart(2, '0');
  const gov = String(1 + Math.floor(random() * 35)).padStart(2, '0');
  const serial = digits(4);
  const first13 = `${century}${year}${month}${day}${gov}${serial}`;
  const check = egyptianCheckDigit(first13);
  const value = valid ? `${first13}${check}` : `${first13}${(check + 1) % 10}`;
  return value;
}

function egNidBadDate() {
  const body = `2${String(50 + Math.floor(random() * 40))}13${String(1 + Math.floor(random() * 28)).padStart(2, '0')}0${Math.floor(random() * 9)}${digits(4)}`;
  const check = egyptianCheckDigit(body);
  return `${body}${check}`;
}

function saId({ valid = true } = {}) {
  const prefix = pick(['1', '2']);
  const first9 = `${prefix}${digits(8)}`;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let d = Number(first9[i]);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  const check = (10 - (sum % 10)) % 10;
  return valid ? `${first9}${check}` : `${first9}${(check + 3) % 10}`;
}

function aeEid({ valid = true } = {}) {
  const year = String(1960 + Math.floor(random() * 60));
  const serial = digits(7);
  const body = `784${year}${serial}`;
  // Luhn: brute force the check digit
  let check = 0;
  for (let d = 0; d <= 9; d++) {
    if (luhn(`${body}${d}`)) {
      check = d;
      break;
    }
  }
  return valid ? `${body}${check}` : `${body}${(check + 5) % 10}`;
}

function phone(country) {
  const local = `5${digits(8)}`;
  const forms = {
    EG: [`01${pick(['0', '1', '2', '5'])}${digits(8)}`, `+2010${digits(8)}`, `00201${pick(['0', '1', '2', '5'])}${digits(8)}`],
    SA: [`05${digits(8)}`, `+9665${digits(8)}`, `009665${digits(8)}`],
    AE: [`05${digits(8)}`, `+9715${digits(8)}`, `009715${digits(8)}`],
  };
  return pick(forms[country]);
}

function iban(country, { valid = true } = {}) {
  const lengths = { EG: 29, SA: 24, AE: 23 };
  const body = digits(lengths[country] - 4);
  const base = `${country}00${body}`;
  const rearranged = `${body}${country}00`;
  const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  let remainder = 0;
  for (const digit of numeric) remainder = (remainder * 10 + Number(digit)) % 97;
  const check = String(98 - remainder).padStart(2, '0');
  const value = `${country}${check}${body}`;
  if (valid) return value;
  return `${country}${String((Number(check) + 7) % 100).padStart(2, '0')}${body}`;
}

function card({ valid = true } = {}) {
  const prefix = pick(['4', '5', '3']);
  const body = `${prefix}${digits(14)}`;
  let check = 0;
  for (let d = 0; d <= 9; d++) {
    if (luhn(`${body}${d}`)) {
      check = d;
      break;
    }
  }
  return valid ? `${body}${check}` : `${body}${(check + 4) % 10}`;
}

const NAMES = [
  ['أحمد', 'محمود'], ['منى', 'سعيد'], ['مريم', 'عبد الرحمن'], ['خالد', 'العتيبي'],
  ['سارة', 'الشمري'], ['عبد الله', 'القحطاني'], ['نورة', 'المنصوري'], ['سالم', 'الحمادي'],
  ['هبة', 'الشافعي'], ['مصطفى', 'الجندي'], ['لمى', 'العنزي'], ['فهد', 'الدوسري'],
];

const PLACES = [
  'الزقازيق، الشرقية', 'مدينة نصر، القاهرة', 'المعادي، الجيزة', 'الرياض', 'جدة، مكة',
  'دبي، الإمارات', 'أبوظبي', 'المنصورة، الدقهلية', 'طنطا، الغربية', 'الدمام، الشرقية',
];

const STREETS = ['شارع الجيش', 'شارع ٩', 'طريق النصر', 'ميدان الساعة', 'حي النزهة', 'برج النيل'];

// ---------- document assembly ----------

let counter = 0;
const documents = [];

function segment(text, type = null, extra = {}) {
  return { text, type, ...extra };
}

function push(segments) {
  let text = '';
  const labels = [];
  for (const part of segments) {
    if (part.type) labels.push({ type: part.type, start: text.length, end: text.length + part.text.length, valid: part.valid !== false });
    text += part.text;
  }
  counter++;
  documents.push({ id: `doc-${String(counter).padStart(3, '0')}`, text, labels });
}

const T = {
  EG_NID: 'EG_NID',
  SA_ID: 'SA_ID',
  AE_EID: 'AE_EID',
  MOBILE: 'MOBILE',
  IBAN: 'IBAN',
  CARD: 'CARD',
  NAME: 'NAME',
  ADDRESS: 'ADDRESS',
};

// 1. Egyptian support tickets
for (let i = 0; i < 8; i++) {
  const [given, family] = pick(NAMES);
  const valid = i % 4 !== 3;
  push([
    segment('العميل '),
    segment(`${given} ${family}`, T.NAME),
    segment('، الرقم القومي '),
    segment(valid ? egNid() : egNid({ valid: false }), T.EG_NID, { valid }),
    segment('، موبايل '),
    segment(phone('EG'), T.MOBILE),
    segment(`. الطلب رقم ${1000 + Math.floor(random() * 8000)} بمبلغ ${200 + Math.floor(random() * 4000)} جنيه، تاريخ 2026-0${1 + Math.floor(random() * 9)}-1${Math.floor(random() * 9)}.`),
  ]);
}

// 2. Saudi and Emirati records
for (let i = 0; i < 8; i++) {
  const [given, family] = pick(NAMES);
  const saudi = i % 2 === 0;
  push([
    segment('بيانات الملف: '),
    segment(`${given} ${family}`, T.NAME),
    segment(saudi ? '، الهوية ' : '، رقم الهوية الإماراتية '),
    segment(saudi ? saId({ valid: i % 5 !== 1 }) : aeEid({ valid: i % 5 !== 1 }), saudi ? T.SA_ID : T.AE_EID, { valid: i % 5 !== 1 }),
    segment('، الجوال '),
    segment(phone(saudi ? 'SA' : 'AE'), T.MOBILE),
    segment('، الآيبان '),
    segment(iban(saudi ? 'SA' : 'AE', { valid: i % 6 !== 2 }), T.IBAN, { valid: i % 6 !== 2 }),
    segment('.'),
  ]);
}

// 3. Invoices with cards and addresses
for (let i = 0; i < 8; i++) {
  push([
    segment('فاتورة رقم INV-'),
    segment(String(100000 + Math.floor(random() * 800000))),
    segment(' للعميل '),
    segment(pick(NAMES).join(' '), T.NAME),
    segment('، العنوان: '),
    segment(`${pick(STREETS)}، ${pick(PLACES)}`, T.ADDRESS),
    segment('، البطاقة '),
    segment(card({ valid: i % 5 !== 3 }), T.CARD, { valid: i % 5 !== 3 }),
    segment(`، الإجمالي ${100 + Math.floor(random() * 900)}0 جنيه.`),
  ]);
}

// 4. Distractor-heavy documents: numbers that must not be redacted
for (let i = 0; i < 10; i++) {
  const timestamp = `2026${String(1 + Math.floor(random() * 12)).padStart(2, '0')}${String(1 + Math.floor(random() * 28)).padStart(2, '0')}${String(10 + Math.floor(random() * 80))}${String(10 + Math.floor(random() * 80))}`;
  push([
    segment(`تقرير التشغيل ${i + 1}: التذكرة #${4000 + i}، الكمية ${5 + i} قطعة، السعر ${120 + i * 7} جنيه، الخصم 15%، وقت التنفيذ ${timestamp}، كود المستودع WH-${2000 + i}، رقم الدفعة ${i + 1}/12، مدة الانتظار ${3 + i} دقائق.`),
  ]);
}

// 4b. Hard negatives: same shape as real identifiers, one digit off the checksum
function mutateDigit(value, positions) {
  const chars = value.split('');
  for (const position of positions) {
    const current = chars[position];
    const next = String((Number(current) + 1) % 10);
    if (next !== current) {
      chars[position] = next;
      return chars.join('');
    }
  }
  return value;
}

function egNidNearMiss() {
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = mutateDigit(egNid(), [12, 11, 10, 9]);
    const result = isValidEgyptianId(candidate);
    if (result.shape && !result.checksum) return candidate;
  }
  return mutateDigit(egNid(), [12]);
}

function saIdNearMiss() {
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = mutateDigit(saId(), [9, 8, 7]);
    const result = isValidSaudiId(candidate);
    if (result.shape && !result.checksum) return candidate;
  }
  return mutateDigit(saId(), [9]);
}

function aeEidNearMiss() {
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = mutateDigit(aeEid(), [14, 13, 12]);
    const result = isValidEmiratesId(candidate);
    if (result.shape && !result.checksum) return candidate;
  }
  return mutateDigit(aeEid(), [14]);
}

function cardNearMiss() {
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = mutateDigit(card(), [15, 14, 13]);
    if (!luhn(candidate)) return candidate;
  }
  return mutateDigit(card(), [15]);
}

const nearMissBuilders = [egNidNearMiss, saIdNearMiss, aeEidNearMiss, cardNearMiss];
for (let i = 0; i < 12; i++) {
  const build = nearMissBuilders[i % nearMissBuilders.length];
  const value = build();
  push([
    segment('مرجع داخلي للنظام '),
    segment(value),
    segment(` اتسجل في الدفعة ${String(i + 1).padStart(2, '0')} ومش مربوط بأي عميل، راجع السجل لو محتاج تفاصيل أكتر عن العملية دي.`),
  ]);
}

// 5. Mixed Arabic/English support message
for (let i = 0; i < 6; i++) {
  const [given, family] = pick(NAMES);
  push([
    segment('Message from '),
    segment(`${given} ${family}`, T.NAME),
    segment(': my number is '),
    segment(phone(pick(['EG', 'SA', 'AE'])), T.MOBILE),
    segment(' and my IBAN is '),
    segment(iban(pick(['EG', 'SA', 'AE'])), T.IBAN),
    segment('. Order '),
    segment(String(5000 + i)),
    segment(' was paid with card ending '),
    segment(digits(4)),
    segment('.'),
  ]);
}

// 6. Contracts with addresses only
for (let i = 0; i < 6; i++) {
  push([
    segment('العقد يخص '),
    segment(pick(NAMES).join(' '), T.NAME),
    segment(' ومقرّه '),
    segment(`${pick(STREETS)}، ${pick(PLACES)}`, T.ADDRESS),
    segment(`، ومدة العقد ${12 + i} شهرًا بقيمة ${10000 + i * 500} جنيه.`),
  ]);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, documents.map((doc) => JSON.stringify(doc)).join('\n') + '\n');

const byType = {};
for (const doc of documents) for (const label of doc.labels) byType[label.type] = (byType[label.type] || 0) + 1;
console.log(`documents: ${documents.length}`);
console.log(`labels: ${documents.reduce((n, d) => n + d.labels.length, 0)}`);
console.log(byType);
console.log(`written: ${OUT}`);
