/**
 * Arabic personal names.
 *
 * The rule: a run of words that are all in the given-name or family-name
 * gazetteer is a name, once the run is two words long. An honorific in front
 * (السيد، الأستاذ، د.، م.) lowers that to one word, because "الأستاذ محمود"
 * is a person and "محمود" alone is usually a first name in a list.
 */
import { TYPES } from '../types.js';
import { FAMILY_NAMES, GIVEN_NAMES } from '../data/gazetteers.js';

const GAZETTEER = new Set([...GIVEN_NAMES, ...FAMILY_NAMES]);
const ARABIC_WORD = /^[\u0621-\u064A][\u0621-\u064A\u0640'’-]{1,}$/;
const HONORIFICS = new Set([
  'السيد',
  'السيدة',
  'الآنسة',
  'الأستاذ',
  'الأستاذة',
  'الدكتور',
  'الدكتورة',
  'المهندس',
  'المهندسة',
  'الشيخ',
  'الحاج',
  'د',
  'د.',
  'م',
  'م.',
  'أ',
  'أ.',
]);

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findNames(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  const tokens = [...text.matchAll(/[\u0621-\u064A.]+/g)];
  /** @type {RegExpMatchArray[]} */
  let run = [];
  let honorific = false;

  const flush = () => {
    if (run.length >= 2 || (run.length === 1 && honorific)) {
      spans.push({
        type: TYPES.NAME,
        start: run[0].index ?? 0,
        end: (run[run.length - 1].index ?? 0) + run[run.length - 1][0].length,
        valid: true,
        confidence: run.length >= 2 ? 0.85 : 0.6,
        recognizer: 'name',
        tokens: run.length,
      });
    }
    run = [];
    honorific = false;
  };

  for (const token of tokens) {
    const word = token[0];
    if (HONORIFICS.has(word)) {
      flush();
      honorific = true;
      continue;
    }
    if (GAZETTEER.has(word) && ARABIC_WORD.test(word)) {
      run.push(token);
      continue;
    }
    flush();
  }
  flush();
  return spans;
}
