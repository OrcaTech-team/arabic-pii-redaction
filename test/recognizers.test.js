import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detect,
  findCards,
  findDates,
  findEmails,
  findIbans,
  findIps,
  findPhones,
  findPlates,
  findTaxIds,
  findUrls,
  findUsernames,
  findPassports,
  findCoordinates,
} from '../src/recognizers/index.js';
import { egyptianCheckDigit, isValidEgyptianId, isValidSaudiId } from '../src/recognizers/national-id.js';
import { isValidIban } from '../src/recognizers/iban.js';
import { luhn } from '../src/recognizers/card.js';
import { TYPES } from '../src/types.js';

const spans = (text, list) => list.map((span) => text.slice(span.start, span.end));

test('Egyptian national ID: check digit and shape', () => {
  const value = '25705130725501';
  assert.equal(egyptianCheckDigit(value.slice(0, 13)), Number(value[13]));
  assert.deepEqual(isValidEgyptianId(value), { shape: true, checksum: true });
  assert.equal(isValidEgyptianId('25705130725500').checksum, false);
  assert.equal(isValidEgyptianId('12345').shape, false);
  assert.equal(egyptianCheckDigit('123'), null);
});

test('Saudi ID uses Luhn', () => {
  assert.equal(isValidSaudiId('1023456789').shape, true);
  assert.equal(isValidSaudiId('999').shape, false);
});

test('cards: Luhn, spaces and dashes, shape gate', () => {
  assert.equal(luhn('4111 1111 1111 1111'), true);
  assert.equal(luhn('4111-1111-1111-1112'), false);
  const text = 'card 4111 1111 1111 1111 and 5555-5555-5555-4444';
  assert.equal(spans(text, findCards(text)).length, 2);
  assert.equal(findCards('id 1234567890123').length, 0, 'must not start with 1');
});

test('IBAN: length and mod-97', () => {
  assert.equal(isValidIban('EG380019000500000000263180002').checksum, true);
  assert.equal(isValidIban('EG380019000500000000263180003').checksum, false);
  assert.equal(isValidIban('FR7630006000011234567890189').shape, false, 'unsupported country');
  const text = 'حساب EG380019000500000000263180002 للتحويل';
  assert.deepEqual(spans(text, findIbans(text)), ['EG380019000500000000263180002']);
});

test('phones: Egyptian, Saudi and UAE mobiles, plus a landline', () => {
  const text = 'اتصل 01065701624 أو +201008903396 أو 00966501234567 أو 0561234567 أو 0223456789';
  // 0561234567 is both a Saudi and a UAE mobile; detect() resolves the overlap
  // to one span, which is what a redactor would see.
  const found = detect(text);
  assert.equal(found.filter((s) => s.type === TYPES.MOBILE).length, 4);
  assert.equal(found.filter((s) => s.type === TYPES.LANDLINE).length, 1);
});

test('phones: a number inside a longer digit run is not a phone', () => {
  assert.equal(findPhones('رقم 9910657016247').length, 0);
});

test('emails and urls', () => {
  assert.deepEqual(spans('mail: salem.hany+pii@example.co.uk', findEmails('mail: salem.hany+pii@example.co.uk')), [
    'salem.hany+pii@example.co.uk',
  ]);
  const text = 'زر https://example.com/a?b=1. ثم www.example.org';
  assert.deepEqual(spans(text, findUrls(text)), ['https://example.com/a?b=1', 'www.example.org']);
});

test('IPs: v4 and v6, and not version numbers', () => {
  const text = 'من 10.0.0.7 إلى 2001:db8:85a3::8a2e:370:7334 والإصدار 1.2.3.4.5';
  const found = spans(text, findIps(text));
  assert.ok(found.includes('10.0.0.7'));
  assert.ok(found.some((value) => value.startsWith('2001:db8')));
  assert.equal(found.filter((value) => value === '1.2.3.4.5').length, 0);
});

test('dates of birth: numeric, ISO and Arabic month names', () => {
  const text = 'مواليد 12/03/1985 و1985-03-12 و12 مارس 1985';
  assert.equal(findDates(text).length, 3);
  assert.equal(findDates('الاجتماع 12/03/2030').length, 0, 'a future date is not a birth date');
});

test('tax IDs: grouped and labelled', () => {
  const text = 'الرقم الضريبي 123-456-789 ولدينا أيضاً 987-654-321';
  assert.equal(findTaxIds(text).length, 2);
});

test('plates: spaced letters only', () => {
  const text = 'لوحة أ ب ج 1234 وسيارة ر ق م 4764';
  assert.equal(findPlates(text).length, 2);
  assert.equal(findPlates('رقم 4764').length, 0);
});

test('usernames: a handle, not an email', () => {
  const text = 'تابعنا @orcatech_team على المنصة، والبريد team@orcatech.online';
  assert.deepEqual(spans(text, findUsernames(text)), ['@orcatech_team']);
});

test('Arabic-Indic digits are read as ASCII without moving offsets', () => {
  const text = 'موبايل ٠١٠٦٥٧٠١٦٢٤ هنا';
  const found = detect(text);
  assert.equal(found.length, 1);
  assert.equal(text.slice(found[0].start, found[0].end), '٠١٠٦٥٧٠١٦٢٤');
});

test('overlaps resolve to one span, the more specific type wins', () => {
  const text = 'الرقم القومي 25705130725501';
  const found = detect(text);
  assert.equal(found.length, 1);
  assert.equal(found[0].type, TYPES.EG_NID);
});

test('names need two gazetteer words, or an honorific', () => {
  const found = detect('الأستاذ محمود');
  assert.equal(found.filter((span) => span.type === TYPES.NAME).length, 1);
  assert.equal(detect('محمود').length, 0);
  assert.equal(detect('سالم الحمادي').length, 1);
});

test('strict mode drops spans whose checksum failed', () => {
  const text = 'الرقم القومي 25705130725500';
  assert.equal(detect(text).length, 1);
  assert.equal(detect(text, { strict: true }).length, 0);
});

test('only and skip filter by type', () => {
  const text = 'موبايل 01065701624 وبريد salem@example.com';
  assert.deepEqual(
    detect(text, { only: [TYPES.EMAIL] }).map((s) => s.type),
    [TYPES.EMAIL],
  );
  assert.deepEqual(
    detect(text, { skip: [TYPES.EMAIL] }).map((s) => s.type),
    [TYPES.MOBILE],
  );
});

test('empty and non-string input is handled', () => {
  assert.deepEqual(detect(''), []);
  assert.deepEqual(detect(/** @type {any} */ (null)), []);
});

test('passports: Egyptian letter prefix, and a Saudi two-letter number', () => {
  const eg = findPassports('جواز A12345678 وصورة');
  assert.equal(eg.length, 1);
  assert.equal(eg[0].country, 'EG');
  const sa = findPassports('passport AB1234567 here');
  assert.equal(sa.length, 1);
  assert.equal(sa[0].country, 'SA');
});

test('passport recognizer does not double-count the Egyptian shape', () => {
  const found = findPassports('A12345678');
  assert.equal(found.length, 1);
});

test('tax IDs: the labelled form without dashes', () => {
  const found = findTaxIds('الرقم الضريبي: 123456789');
  assert.equal(found.length, 1);
  const text = 'الرقم الضريبي: 123456789';
  assert.equal(text.slice(found[0].start, found[0].end), '123456789');
});

test('coordinates: a lat,lon pair but not a list of numbers', () => {
  const found = findCoordinates('الموقع 30.0444, 31.2357 هنا');
  assert.equal(found.length, 1);
  assert.equal(findCoordinates('الأسعار 10, 20, 30').length, 0);
});

test('names: honorifics and family-name runs', () => {
  assert.equal(detect('الدكتور أحمد سالم').filter((s) => s.type === TYPES.NAME).length, 1);
  assert.equal(detect('السيد محمود').filter((s) => s.type === TYPES.NAME).length, 1);
});

test('addresses: marker plus a known place, and place plus a number', () => {
  assert.ok(detect('يسكن في شارع الجيش، طنطا').some((s) => s.type === TYPES.ADDRESS));
  assert.ok(detect('الرياض 12345').some((s) => s.type === TYPES.ADDRESS));
  assert.equal(detect('القاهرة كبيرة').filter((s) => s.type === TYPES.ADDRESS).length, 0);
});
