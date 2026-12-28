import test from 'node:test';
import assert from 'node:assert/strict';
import {
  egyptianCheckDigit,
  isValidEgyptianId,
  isValidSaudiId,
  isValidEmiratesId,
  isValidIban,
  luhn,
  detect,
  findNames,
  findAddresses,
} from '../src/recognizers.js';

const withEgyptianCheck = (first13) => `${first13}${egyptianCheckDigit(first13)}`;

function bruteCheckDigit(build, isValid) {
  for (let digit = 0; digit <= 9; digit++) {
    const candidate = build(digit);
    if (isValid(candidate).checksum) return candidate;
  }
  throw new Error('no check digit found');
}

test('Egyptian national ID: checksum round trip', () => {
  const value = withEgyptianCheck('2900101123456');
  assert.equal(isValidEgyptianId(value).checksum, true);
  const broken = `${value.slice(0, 13)}${(Number(value[13]) + 1) % 10}`;
  assert.equal(isValidEgyptianId(broken).checksum, false);
  assert.equal(isValidEgyptianId(broken).shape, true, 'a wrong check digit keeps the shape');
});

test('Egyptian national ID: impossible month and governorate fail the shape check', () => {
  const badMonth = withEgyptianCheck('2901301123456');
  assert.equal(isValidEgyptianId(badMonth).shape, false);
  const badGovernorate = withEgyptianCheck('2900101993456');
  assert.equal(isValidEgyptianId(badGovernorate).shape, false);
});

test('Egyptian national ID: century digit 1 is rejected', () => {
  assert.equal(isValidEgyptianId('19001011234567').shape, false);
});

test('Saudi ID and Iqama: Luhn-family check digit', () => {
  const id = bruteCheckDigit((digit) => `101234567${digit}`, isValidSaudiId);
  assert.equal(isValidSaudiId(id).checksum, true);
  const iqama = bruteCheckDigit((digit) => `201234567${digit}`, isValidSaudiId);
  assert.equal(isValidSaudiId(iqama).checksum, true);
  assert.equal(isValidSaudiId(`${id.slice(0, 9)}${(Number(id[9]) + 1) % 10}`).checksum, false);
  assert.equal(isValidSaudiId('3012345678').shape, false, 'must start with 1 or 2');
});

test('Emirates ID: 784 prefix and Luhn check digit', () => {
  const id = bruteCheckDigit((digit) => `78419901234567${digit}`, isValidEmiratesId);
  assert.equal(id.length, 15);
  assert.equal(isValidEmiratesId(id).checksum, true);
  assert.equal(isValidEmiratesId(`${id.slice(0, 14)}${(Number(id[14]) + 1) % 10}`).checksum, false);
  assert.equal(isValidEmiratesId('784199012345678').shape, true);
  assert.equal(isValidEmiratesId('785199012345678').shape, false);
});

test('IBAN: mod-97 for Egypt, Saudi Arabia and the UAE', () => {
  assert.equal(isValidIban('SA0380000000608010167519').checksum, true);
  assert.equal(isValidIban('SA0380000000608010167518').checksum, false);
  assert.equal(isValidIban('EG380019000500000000263180002').checksum, true);
  assert.equal(isValidIban('AE070331234567890123456').checksum, true);
  assert.equal(isValidIban('EG380019000500000000263180003').checksum, false);
  assert.equal(isValidIban('EG3800190005').shape, false, 'wrong length is not an IBAN');
});

test('cards: Luhn', () => {
  assert.equal(luhn('4111111111111111'), true);
  assert.equal(luhn('4111111111111112'), false);
  assert.equal(luhn('5555555555554444'), true);
});

test('mobiles: local, international and 00-prefixed forms', () => {
  const cases = [
    '01012345678',
    '+201012345678',
    '00201012345678',
    '0512345678',
    '+966512345678',
    '00966512345678',
    '0523456789',
    '+971523456789',
  ];
  for (const value of cases) {
    const spans = detect(value, { names: false, addresses: false }).filter((span) => span.type === 'MOBILE');
    assert.equal(spans.length, 1, `${value} should be detected as a mobile`);
  }
});

test('a phone-like number inside a longer digit run is not a mobile', () => {
  const spans = detect('order 901012345678', { names: false, addresses: false }).filter((span) => span.type === 'MOBILE');
  assert.equal(spans.length, 0);
});

test('names need two gazetteer tokens in a row', () => {
  assert.equal(findNames('أحمد محمود').length, 1);
  assert.equal(findNames('أحمد').length, 0);
  assert.equal(findNames('أحمد ومحمود').length, 0, 'a conjunction breaks the run');
  const compound = findNames('عبد الله القحطاني');
  assert.equal(compound.length, 1);
  assert.equal(compound[0].tokens, 3);
});

test('addresses need a marker or a house number next to a known place', () => {
  assert.equal(findAddresses('شارع الجيش، الزقازيق').length, 1);
  assert.equal(findAddresses('حي النزهة، أبوظبي').length, 1);
  assert.equal(findAddresses('الرياض').length, 0);
  const numbered = findAddresses('7 شارع الجيش، الزقازيق');
  assert.equal(numbered.length, 1);
});

test('Arabic-Indic digits are detected with the same offsets', () => {
  const spans = detect('الرقم القومي ٢٩٠٠١٠١١٢٣٤٥٦٧', { names: false, addresses: false });
  assert.equal(spans.length, 1);
  assert.equal(spans[0].type, 'EG_NID');
});

test('strict mode drops shape-valid numbers with a broken checksum', () => {
  const value = withEgyptianCheck('2900101123456');
  const broken = `${value.slice(0, 13)}${(Number(value[13]) + 1) % 10}`;
  const text = `الرقم القومي ${broken}`;
  const soft = detect(text, { names: false, addresses: false });
  const strict = detect(text, { names: false, addresses: false, strict: true });
  assert.equal(soft.length, 1);
  assert.equal(soft[0].valid, false);
  assert.equal(strict.length, 0);
});

test('a 14-digit Egyptian ID is not also reported as a card', () => {
  const value = withEgyptianCheck('2900101123456');
  const spans = detect(`الرقم القومي ${value}`, { names: false, addresses: false });
  assert.deepEqual(spans.map((span) => span.type), ['EG_NID']);
});
