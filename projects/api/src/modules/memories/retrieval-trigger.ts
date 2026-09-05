/**
 * F06 §4: memory is not retrieved on every turn.
 *
 * For "ingetin besok jam 9" a search is pure cost with no benefit, and CRUD is
 * ~85% of traffic — so this is not a micro-optimisation, it is the difference
 * that decides the margin (05-unit-economics.md).
 */
const QUESTION_WORDS = [
  'kapan',
  'berapa',
  'siapa',
  'di mana',
  'dimana',
  'apa',
  'kenapa',
  'gimana',
  'bagaimana',
  'mana',
];

const REFERENCE_WORDS = [
  'yang kemarin',
  'yang tadi',
  'yang dulu',
  'yang aku',
  'yang saya',
  'file itu',
  'waktu itu',
  'dulu',
  'kemarin',
  'tadi',
  'inget nggak',
  'ingat nggak',
];

/**
 * A message referring to the past is worth a lookup; a message filing
 * something new is not. False positives cost one search, false negatives cost
 * an answer the user knows satsy should have — so the list leans generous.
 */
export function shouldRetrieveMemory(text: string): boolean {
  const normalised = text.toLowerCase();

  if (normalised.trimEnd().endsWith('?')) {
    return true;
  }

  const hasQuestionWord = QUESTION_WORDS.some((word) =>
    new RegExp(`(^|\\s)${word}(\\s|$)`, 'u').test(normalised),
  );

  return (
    hasQuestionWord ||
    REFERENCE_WORDS.some((phrase) => normalised.includes(phrase))
  );
}
