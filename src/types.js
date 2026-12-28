/**
 * The entity types this package knows, and one line about each.
 *
 * `example` is deliberately fake: it is printed by `pii types` and never used
 * as a test fixture, so the documentation cannot drift into real data.
 *
 * @typedef {object} Span
 * @property {string} type      one of TYPES
 * @property {number} start     index of the first character in the source text
 * @property {number} end       index after the last character
 * @property {boolean} [valid]  the checksum (when the type has one) agreed
 * @property {number} [confidence] 0..1, structural confidence before any checksum
 * @property {string} [recognizer] which module found it
 * @property {string} [country]    the country a number belongs to, when known
 * @property {number} [tokens]     how many words a name run had
 * @property {string} [place]      the place an address matched
 *
 * @typedef {object} Finding
 * @property {string} type
 * @property {number} start
 * @property {number} end
 * @property {boolean} valid
 * @property {number} confidence
 * @property {string} recognizer
 * @property {string} policy
 */

/** @type {Readonly<Record<string, string>>} */
export const TYPES = Object.freeze({
  EG_NID: 'EG_NID',
  SA_ID: 'SA_ID',
  AE_EID: 'AE_EID',
  PASSPORT: 'PASSPORT',
  TAX_ID: 'TAX_ID',
  IBAN: 'IBAN',
  CARD: 'CARD',
  MOBILE: 'MOBILE',
  LANDLINE: 'LANDLINE',
  EMAIL: 'EMAIL',
  URL: 'URL',
  IP: 'IP',
  DOB: 'DOB',
  GEO: 'GEO',
  PLATE: 'PLATE',
  USERNAME: 'USERNAME',
  NAME: 'NAME',
  ADDRESS: 'ADDRESS',
});

/**
 * @type {ReadonlyArray<{type: string, label: string, description: string, example: string, checksum: boolean}>}
 */
export const TYPE_INFO = Object.freeze([
  {
    type: TYPES.EG_NID,
    label: 'Egyptian national ID',
    description: '14 digits: century, date of birth, governorate, serial and a check digit.',
    example: '2XXXXXXXXXXXXX',
    checksum: true,
  },
  {
    type: TYPES.SA_ID,
    label: 'Saudi national ID or Iqama',
    description: '10 digits starting with 1 (citizen) or 2 (resident), Luhn check.',
    example: '1XXXXXXXXX',
    checksum: true,
  },
  {
    type: TYPES.AE_EID,
    label: 'Emirates ID',
    description: '15 digits, 784-YYYY-NNNNNNN-C, Luhn check.',
    example: '784-XXXX-XXXXXXXX-X',
    checksum: true,
  },
  {
    type: TYPES.PASSPORT,
    label: 'Passport number',
    description: 'Egyptian A + 8 digits, or a Saudi letter prefix + 7 to 8 digits.',
    example: 'AXXXXXXXX',
    checksum: false,
  },
  {
    type: TYPES.TAX_ID,
    label: 'Egyptian tax registration number',
    description: '9 digits, usually written 3-3-3.',
    example: 'XXX-XXX-XXX',
    checksum: false,
  },
  {
    type: TYPES.IBAN,
    label: 'IBAN',
    description: 'Egypt (29), Saudi Arabia (24) and the UAE (23), mod-97 checked.',
    example: 'EGXX XXXX XXXX XXXX XXXX XXXX XXXX X',
    checksum: true,
  },
  {
    type: TYPES.CARD,
    label: 'Payment card',
    description: '13 to 19 digits, Luhn checked, spaces and dashes allowed.',
    example: '4XXX XXXX XXXX XXXX',
    checksum: true,
  },
  {
    type: TYPES.MOBILE,
    label: 'Mobile number',
    description: 'Egyptian 010/011/012/015, Saudi 05, UAE 05, in local or international form.',
    example: '01XXXXXXXXX',
    checksum: false,
  },
  {
    type: TYPES.LANDLINE,
    label: 'Landline',
    description: 'Egyptian and Gulf area codes with a 7 or 8 digit subscriber number.',
    example: '0XX XXXXXXX',
    checksum: false,
  },
  {
    type: TYPES.EMAIL,
    label: 'Email address',
    description: 'ASCII local part, a domain with at least one dot, optional plus tag.',
    example: 'name@example.com',
    checksum: false,
  },
  {
    type: TYPES.URL,
    label: 'URL',
    description: 'http, https and www links, including the query string.',
    example: 'https://example.com/path',
    checksum: false,
  },
  {
    type: TYPES.IP,
    label: 'IP address',
    description: 'IPv4 and IPv6.',
    example: '192.0.2.1',
    checksum: false,
  },
  {
    type: TYPES.DOB,
    label: 'Date of birth',
    description: 'dd/mm/yyyy, yyyy-mm-dd and Arabic month names, with a plausible birth year.',
    example: '01/01/1990',
    checksum: false,
  },
  {
    type: TYPES.GEO,
    label: 'Coordinates',
    description: 'A latitude and longitude pair written together.',
    example: '00.0000, 00.0000',
    checksum: false,
  },
  {
    type: TYPES.PLATE,
    label: 'Egyptian plate',
    description: 'Three Arabic letters and up to four digits, as printed on the plate.',
    example: 'أ ب ج 1234',
    checksum: false,
  },
  {
    type: TYPES.USERNAME,
    label: 'Social handle',
    description: 'An @handle that is not part of an email address.',
    example: '@example',
    checksum: false,
  },
  {
    type: TYPES.NAME,
    label: 'Arabic name',
    description: 'One to four words from the given-name and family-name gazetteers, honouring honorifics.',
    example: 'اسم',
    checksum: false,
  },
  {
    type: TYPES.ADDRESS,
    label: 'Arabic address',
    description: 'A governorate or city plus a street, building or district marker.',
    example: 'شارع ...',
    checksum: false,
  },
]);
