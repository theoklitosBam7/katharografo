// Both scripts are reduced to one coarse "sound", so that every way to type a word finds every way to spell it.
// ευχαριστώ, efharisto and eyxaristw all become "evxaristo". engine/lib.blood holds the same rules.

const GREEK_LETTERS: Record<string, string> = {
  α: 'a',
  β: 'v',
  γ: 'g',
  δ: 'd',
  ε: 'e',
  ζ: 'z',
  η: 'i',
  θ: '8',
  ι: 'i',
  κ: 'k',
  λ: 'l',
  μ: 'm',
  ν: 'n',
  ξ: 'ks',
  ο: 'o',
  π: 'p',
  ρ: 'r',
  σ: 's',
  ς: 's',
  τ: 't',
  υ: 'i',
  φ: 'v',
  χ: 'x',
  ψ: 'ps',
  ω: 'o',
};

const GREEK_PAIRS: Record<string, string> = {
  ου: 'u',
  αι: 'e',
  ει: 'i',
  οι: 'i',
  υι: 'i',
  αυ: 'av',
  ευ: 'ev',
  ηυ: 'iv',
  μπ: 'b',
  ντ: 'd',
  γκ: 'g',
  γγ: 'g',
  τζ: 'ts',
};

const LATIN_LETTERS: Record<string, string[]> = {
  a: ['a'],
  b: ['v', 'b'],
  c: ['s', 'k'],
  d: ['d'],
  e: ['e'],
  f: ['v'],
  g: ['g'],
  h: ['i', 'x'],
  i: ['i'],
  j: ['ks', 'x'],
  k: ['k'],
  l: ['l'],
  m: ['m'],
  n: ['n'],
  o: ['o'],
  p: ['p'],
  q: ['8', 'k'],
  r: ['r'],
  s: ['s'],
  t: ['t'],
  u: ['i', 'u', '8'],
  // v looks like ν, and is the ω key on a Greek keyboard.
  v: ['v', 'n', 'o'],
  w: ['o'],
  x: ['x', 'ks'],
  y: ['i', 'g'],
  z: ['z'],
  '0': ['8'],
  '3': ['ks'],
  '4': ['ps'],
  '6': ['ks'],
  '8': ['8'],
  '9': ['8'],
};

const LATIN_PAIRS: Record<string, string> = {
  th: '8',
  ch: 'x',
  ph: 'v',
  ou: 'u',
  oy: 'u',
  ai: 'e',
  ei: 'i',
  oi: 'i',
  mp: 'b',
  nt: 'd',
  gk: 'g',
  au: 'av',
  ay: 'av',
  eu: 'ev',
  ey: 'ev',
  tz: 'ts',
  dh: 'd',
  nd: 'd',
  mb: 'b',
  kh: 'x',
};

const MODERN_GREEK = /^[α-ωάέήίόύώϊϋΐΰ]+$/;

const LONGEST_WORD = 40;
const MOST_READINGS = 512;

const ACCENT = '\u0301';
const DIAERESIS = '\u0308';

/** Drops the silent n before x, and repeated sounds. */
function fold(sound: string): string {
  let folded = '';
  for (let i = 0; i < sound.length; i++) {
    const silent = sound[i] === 'n' && sound[i + 1] === 'x';
    if (!silent && sound[i] !== folded.at(-1)) folded += sound[i];
  }
  return folded;
}

/** The sound of a Greek word, or null when the word has a character that is not a modern Greek letter. */
export function greekSound(word: string): string | null {
  const lower = word.toLowerCase();
  if (!MODERN_GREEK.test(lower)) return null;
  const letters = [...lower].map(letter => {
    const [base = '', ...marks] = letter.normalize('NFD');
    return { base, accent: marks.includes(ACCENT), diaeresis: marks.includes(DIAERESIS) };
  });
  let sound = '';
  for (let i = 0; i < letters.length; i++) {
    const letter = letters[i]!;
    const next = letters[i + 1];
    // An accent on the first vowel or a diaeresis on the second one means two separate vowels, as in ρολόι and Μαΐου.
    const joined = next && !letter.accent && !letter.diaeresis && !next.diaeresis;
    const pair = joined ? GREEK_PAIRS[letter.base + next.base] : undefined;
    if (pair) {
      sound += pair;
      i++;
      continue;
    }
    sound += GREEK_LETTERS[letter.base];
  }
  return fold(sound);
}

/** Every way to read the letters of a word, one at a time or in pairs. */
function allSounds(
  letters: string,
  pairs: Record<string, string>,
  singles: (letter: string, next: string) => string[],
): Set<string> {
  const sounds = new Set<string>();
  if (letters.length > LONGEST_WORD) return sounds;
  let readings = 0;
  const read = (at: number, sound: string): void => {
    if (readings === MOST_READINGS) return;
    if (at === letters.length) {
      readings++;
      sounds.add(fold(sound));
      return;
    }
    const pair = pairs[letters.slice(at, at + 2)];
    if (pair) read(at + 2, sound + pair);
    for (const single of singles(letters[at]!, letters[at + 1] ?? '')) read(at + 1, sound + single);
  };
  read(0, '');
  return sounds;
}

/** Every sound that a word typed in Latin letters can stand for. */
export const latinSounds = (word: string): Set<string> =>
  allSounds(word.toLowerCase(), LATIN_PAIRS, letter => LATIN_LETTERS[letter] ?? []);

/** Every sound that a Greek word typed without accents can stand for. Its missing accent may separate two vowels. */
export const unaccentedSounds = (word: string): Set<string> =>
  allSounds(word, GREEK_PAIRS, (letter, next) =>
    GREEK_PAIRS[letter + next] && !/[ιυ]/.test(next) ? [] : [GREEK_LETTERS[letter]!],
  );
