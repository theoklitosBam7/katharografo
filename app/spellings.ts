import { matchCase, type Convert, type Word } from '../src/conversion.ts';
import type { Pick } from './draft.ts';

/** From the typed word in small letters to the spelling that this person wants for it. */
export type Spellings = Map<string, string>;

export interface ShownWord extends Word {
  typed: string;
  /** The person should look at this word. */
  doubtful: boolean;
}

// The accuracy page says how many words this marks and how many mistakes it catches.
export const DOUBTFUL_BELOW = 70;

/** Puts the person's own choices over the choices of the engine. */
export function applyChoices(text: string, words: Word[], picks: Pick[], spellings: Spellings): ShownWord[] {
  const pickAt = new Map(picks.map(pick => [pick.start, pick]));
  return words.map(word => {
    const typed = text.slice(word.start, word.end);
    const pick = pickAt.get(word.start);
    const remembered = spellings.get(typed.toLowerCase());
    const chosen = pick?.typed === typed ? pick.spelling : remembered && matchCase(typed, remembered);
    if (chosen === undefined) return { ...word, typed, doubtful: word.certainty < DOUBTFUL_BELOW };
    const others = [word.output, ...word.alternatives].filter(other => other !== chosen && other !== typed);
    return { ...word, typed, output: chosen, alternatives: others, doubtful: false };
  });
}

/** The entry to remember for a choice, or null when the choice is only right at its own place. */
export function toRemember(word: ShownWord, spelling: string, convert: Convert): [string, string] | null {
  const shouted = word.typed.length > 1 && word.typed === word.typed.toUpperCase();
  if (word.common || shouted || word.typed.length < 2) return null;
  const typed = word.typed.toLowerCase();
  if (spelling === word.typed) return [typed, typed];
  // A capital may come from the start of a sentence, so we take the form that the dictionary lists.
  const [listed] = convert(typed).words;
  const forms = listed ? [listed.output, ...listed.alternatives] : [];
  return [typed, forms.find(form => form.toLowerCase() === spelling.toLowerCase()) ?? spelling];
}

/** Puts an entry last, also when the word had another spelling before, so that the newest entries are at the end. */
export function remember(spellings: Spellings, [typed, spelling]: [string, string]): void {
  spellings.delete(typed);
  spellings.set(typed, spelling);
}

/** The entries with these letters on either side, the newest first. Accents and capitals do not count. */
export function findSpellings(spellings: Spellings, letters: string): [string, string][] {
  const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ς', 'σ');
  const wanted = plain(letters.trim());
  return [...spellings].reverse().filter(entry => entry.some(text => plain(text).includes(wanted)));
}

/** One entry on each line, as the page shows them, so that a person can read and edit the file. */
export const writeSpellings = (spellings: Spellings): string =>
  [...spellings].map(([typed, spelling]) => `${typed} = ${spelling}\n`).join('');

/** The entries in a file, or null when it is not a list of spellings. */
export function readSpellings(file: string): Spellings | null {
  const spellings: Spellings = new Map();
  for (const line of file.split('\n')) {
    if (!line.trim()) continue;
    const entry = /^([^\s=]+)\s*=\s*(\S.*)$/.exec(line.trim());
    if (!entry) return null;
    spellings.set(entry[1]!.toLowerCase(), entry[2]!);
  }
  return spellings.size ? spellings : null;
}

const LETTERS: [string, string][] = [
  ['th', 'θ'],
  ['ch', 'χ'],
  ['kh', 'χ'],
  ['ph', 'φ'],
  ['ps', 'ψ'],
  ['ks', 'ξ'],
  ['ou', 'ου'],
  ['oy', 'ου'],
  ['a', 'α'],
  ['b', 'μπ'],
  ['c', 'κ'],
  ['d', 'δ'],
  ['e', 'ε'],
  ['f', 'φ'],
  ['g', 'γ'],
  ['h', 'η'],
  ['i', 'ι'],
  ['j', 'τζ'],
  ['k', 'κ'],
  ['l', 'λ'],
  ['m', 'μ'],
  ['n', 'ν'],
  ['o', 'ο'],
  ['p', 'π'],
  ['q', 'κ'],
  ['r', 'ρ'],
  ['s', 'σ'],
  ['t', 'τ'],
  ['u', 'υ'],
  ['v', 'β'],
  ['w', 'ω'],
  ['x', 'χ'],
  ['y', 'υ'],
  ['z', 'ζ'],
  ['3', 'ξ'],
  ['4', 'ψ'],
  ['8', 'θ'],
  ['9', 'θ'],
];

/** Spells an unknown name, typed in Greeklish or without accents, letter by letter, with the accent on each syllable where Greek allows it. */
export function guessSpellings(typed: string): string[] {
  let rest = typed.toLowerCase();
  let greek = '';
  while (rest) {
    const [typedLetters, letters] = /^[α-ω]/.test(rest)
      ? [rest[0]!, rest[0]!]
      : (LETTERS.find(([latin]) => rest.startsWith(latin)) ?? []);
    if (!typedLetters) return [];
    greek += letters;
    rest = rest.slice(typedLetters.length);
  }
  // Names of men, such as Spanoulis, end in -ης.
  greek = greek.replace(/ισ$/, 'ης').replace(/σ$/, 'ς');
  const vowels = [...greek.matchAll(/ου|αι|ει|οι|αυ|ευ|[αεηιουω]/g)].map(match => match.index + match[0].length);
  const lastThree = vowels.slice(-3).reverse();
  if (lastThree.length < 2) return [matchCase(typed, greek)];
  // The accent most often falls on the syllable before the last one, but on the third from the end in -όπουλος.
  const [last, beforeLast, thirdLast] = lastThree as [number, number, number?];
  const usual = thirdLast ? [beforeLast, last, thirdLast] : [beforeLast, last];
  const order = thirdLast && greek.endsWith('οπουλος') ? [thirdLast, beforeLast, last] : usual;
  const accented = order.map(end => (greek.slice(0, end) + '\u0301' + greek.slice(end)).normalize('NFC'));
  return [...new Set(accented.map(word => matchCase(typed, word)))];
}
