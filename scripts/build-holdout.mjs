#!/usr/bin/env node
/**
 * Builds fixtures/holdout.jsonl: hand-written documents whose names are NOT in
 * the gazetteer. They measure the honest limit of the name recognizer instead
 * of flattering it with names the tool already knows.
 */
import fs from 'node:fs';
import path from 'node:path';
import { egyptianCheckDigit, isValidSaudiId, isValidEmiratesId, luhn } from '../src/recognizers.js';

const OUT = path.resolve(import.meta.dirname, '..', 'fixtures', 'holdout.jsonl');

const eg = (first13) => `${first13}${egyptianCheckDigit(first13)}`;
const checkDigit = (body, isValid) => {
  for (let digit = 0; digit <= 9; digit++) if (isValid(`${body}${digit}`).checksum) return `${body}${digit}`;
  throw new Error('no check digit');
};
const sa = (body9) => checkDigit(body9, isValidSaudiId);
const ae = (body14) => checkDigit(body14, isValidEmiratesId);
const card = (body15) => checkDigit(body15, (value) => ({ checksum: luhn(value) }));

const documents = [
  {
    id: 'holdout-001',
    text: `شكوى من بيتر سمير، الرقم القومي ${eg('2950315123456')}، موبايل 01234567890، العنوان 7 شارع الجيش، الزقازيق.`,
    labels: [
      ['NAME', 'بيتر سمير'],
      ['EG_NID', eg('2950315123456')],
      ['MOBILE', '01234567890'],
      ['ADDRESS', '7 شارع الجيش، الزقازيق'],
    ],
  },
  {
    id: 'holdout-002',
    text: `الملف بتاع مارينا فؤاد، هويتها ${sa('105432198')}، وجوالها +966543219876، والآيبان SA0380000000608010167519.`,
    labels: [
      ['NAME', 'مارينا فؤاد'],
      ['SA_ID', sa('105432198')],
      ['MOBILE', '+966543219876'],
      ['IBAN', 'SA0380000000608010167519'],
    ],
  },
  {
    id: 'holdout-003',
    text: `أندرو نبيل، الهوية الإماراتية ${ae('78419901234567')}، ساكن في حي النزهة، أبوظبي، وبطاقته ${card('411111111111111')}.`,
    labels: [
      ['NAME', 'أندرو نبيل'],
      ['AE_EID', ae('78419901234567')],
      ['ADDRESS', 'حي النزهة، أبوظبي'],
      ['CARD', card('411111111111111')],
    ],
  },
  {
    id: 'holdout-004',
    text: `كاثرين صابر بتبعت تقول إن الرقم ${eg('2881120123456')} مش بيتقبل، ومحتاجة رد بسرعة.`,
    labels: [
      ['NAME', 'كاثرين صابر'],
      ['EG_NID', eg('2881120123456')],
    ],
  },
  {
    id: 'holdout-005',
    text: `جويل عاطف، موبايل 0501234567، ومقرّه برج النيل، الرياض.`,
    labels: [
      ['NAME', 'جويل عاطف'],
      ['MOBILE', '0501234567'],
      ['ADDRESS', 'برج النيل، الرياض'],
    ],
  },
];

const lines = documents.map((doc) => {
  const labels = [];
  for (const [type, value] of doc.labels) {
    const start = doc.text.indexOf(value);
    if (start < 0) throw new Error(`label not found in ${doc.id}: ${value}`);
    labels.push({ type, start, end: start + value.length, valid: true });
  }
  return JSON.stringify({ id: doc.id, text: doc.text, labels });
});

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${lines.join('\n')}\n`);
console.log(`written: ${OUT} (${documents.length} documents)`);
