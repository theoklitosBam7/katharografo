// The TypeScript twin of engine/lib.blood. Tests compare the two, and the app falls back to this one if
// WebAssembly does not load. Both use only +, *, / and comparisons on doubles, so their results are identical.
import { matchCase, rewrite, type Convert, type EngineData, type Word } from './conversion.ts';
import { shorthand } from './shorthand.ts';
import { greekSound, latinSounds, unaccentedSounds } from './sounds.ts';

interface Option {
  word: string;
  /** Position in the counted words, or -1 for a word that we have never seen in a text. */
  id: number;
  evidence: number;
  kept: boolean;
  english: boolean;
  /** The English word I, which is also how people type η, οι and ή. */
  isI: boolean;
  /** English often has this word after I, as in "I love". */
  followsI: boolean;
}

const GREEK = { kept: false, english: false, isI: false, followsI: false };

interface Token {
  start: number;
  end: number;
  source: string;
  opensSentence: boolean;
  /** Spaces surround the word, or a comma or similar mark follows it. */
  alone: boolean;
  /** An apostrophe follows the word, as in θ' ακούσω. */
  shortened: boolean;
}

interface Tokens {
  words: Token[];
  questionMarks: number[];
}

const SENTENCE_START = -2;
const UNSEEN = -1;

const START: Option = { word: '', id: SENTENCE_START, evidence: 1, ...GREEK };

const PAIR_SHARE = 0.6;
const WORD_SHARE = 0.4;
const UNSEEN_COUNT = 0.05;

// Keeping the Latin letters must score below any known Greek word, unless the word is English.
const KEEP_LATIN = 4e-11;
const KEEP_ENGLISH = 3e-5;
// Short English words such as to, me and an are also Greeklish, so they need an English word next to them.
const KEEP_SHORT_ENGLISH = 3e-6;
const AFTER_ENGLISH = 1e-2;
const AFTER_I = 0.5;

// Before an apostrophe, th is θ' and not τη.
const SHORT_THA = 100;

const MOST_OPTIONS = 24;
const MOST_ALTERNATIVES = 4;

const LETTER =
  '0-9A-Za-z\\u00c0-\\u00d6\\u00d8-\\u00f6\\u00f8-\\u024f\\u0300-\\u0373\\u0376\\u0377\\u037b-\\u037d\\u037f\\u0386\\u0388-\\u03ff\\u1f00-\\u1fff';
const CHUNK = /[^\0-\x20]+/g;
const LINK = new RegExp(`(?<![${LETTER}])(?:https?://|www\\.).*`, 'i');
const EMAIL = /^[^]+@[^]+\.[^]+$/;
const TRAILING_PUNCTUATION = /[.,;:!?)'"]+$/;
// Group 1 is a mention or a hashtag, group 2 a word, group 3 a sentence end.
const PART = new RegExp(`([@#][${LETTER}_.]+)|([${LETTER}]+(?:['’][${LETTER}]+)*)|([.!?;…·])`, 'g');

const standsAlone = (text: string, start: number, end: number): boolean =>
  /^[\0-\x20]?$/.test(text.slice(Math.max(start - 1, 0), start)) && /^[\0-\x20,;:!?]?$/.test(text.charAt(end));

/** A word as the English list writes it: small letters and a straight apostrophe. */
const englishForm = (word: string): string =>
  Array.from(word, letter => letter.toLowerCase())
    .join('')
    .replaceAll('’', "'");

// The ending in Anna's, or the short and in rock'n'roll.
const ENGLISH_PART = /'(?:s|t|d|m|re|ve|ll)$|'n'/;
const NAME_AFTER_APOSTROPHE = /['’][A-Z][a-z]/;

/** Whether an apostrophe is part of the word, as in don't, Anna's and O'Neal. In σ'αγαπώ it stands between two words. */
const staysWhole = (word: string, english: Set<string>): boolean =>
  english.has(englishForm(word)) || ENGLISH_PART.test(englishForm(word)) || NAME_AFTER_APOSTROPHE.test(word);

/** Finds the words to convert. Links, email addresses, mentions and hashtags are left out. */
function tokenize(text: string, english: Set<string>): Tokens {
  const words: Token[] = [];
  const questionMarks: number[] = [];
  let opensSentence = true;
  let scanned = 0;

  const scan = (from: number, to: number): void => {
    for (const part of text.slice(from, to).matchAll(PART)) {
      const start = from + part.index;
      const [whole, mention, word] = part;
      if (mention) {
        opensSentence ||= mention.endsWith('.');
      } else if (word) {
        for (const { 0: source, index } of word.matchAll(staysWhole(word, english) ? /.+/g : /[^'’]+/g)) {
          const at = start + index;
          const end = at + source.length;
          const shortened = /['’]/.test(text.charAt(end));
          words.push({ start: at, end, source, opensSentence, alone: standsAlone(text, at, end), shortened });
          opensSentence = false;
        }
      } else {
        opensSentence = true;
        if (whole === '?') questionMarks.push(start);
      }
    }
  };

  for (const { 0: chunk, index } of text.matchAll(CHUNK)) {
    if (text.slice(scanned, index).includes('\n')) opensSentence = true;
    scanned = index + chunk.length;
    const link = EMAIL.test(chunk) ? 0 : LINK.exec(chunk)?.index;
    if (link === undefined) {
      scan(index, scanned);
      continue;
    }
    scan(index, index + link);
    const rest = TRAILING_PUNCTUATION.exec(chunk);
    if (rest) scan(index + Math.max(rest.index, link), scanned);
  }
  return { words, questionMarks };
}

const UNACCENTED_GREEK = /^[Α-Ωα-ω]+$/;
const GREEK_CAPITALS = /^[Α-Ω]{2,}$/;
const GREEK_ACCENT = /[άέήίόύώΐΰ]/i;
const TWO_VOWELS = /[αεηιουω].*[αεηιουω]/i;

const plain = (word: string): string => word.normalize('NFD').replace(/[\u0301\u0308]/g, '');

/** People who type w for ω, or h for η, tell us the spelling as well as the sound. */
function spellingEvidence(latin: string, greek: string): number {
  const letters = plain(greek.toLowerCase());
  let evidence = 1;
  if (latin.includes('w') && letters.includes('ω')) evidence *= 12;
  if (/(?<![tcp])h/.test(latin) && letters.includes('η')) evidence *= 2.2;
  if (latin.includes('y') && letters.includes('υ')) evidence *= 1.8;
  if (latin.includes('ei') && letters.includes('ει')) evidence *= 12;
  if (latin.includes('oi') && letters.includes('οι')) evidence *= 12;
  if (latin.includes('ai') && letters.includes('αι')) evidence *= 12;
  // Before a vowel, th is almost never τη: arthw is αρθώ and not άρτιο.
  if (/th[aehiouwy]/.test(latin) && !letters.includes('θ')) evidence /= 200;
  return evidence;
}

/** Yields the positions whose sound matches, in a list that is sorted by sound. */
function* findSound(length: number, wordAt: (i: number) => string, sound: string): Generator<number> {
  let low = 0;
  let high = length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (greekSound(wordAt(middle))! < sound) low = middle + 1;
    else high = middle;
  }
  for (; low < length && greekSound(wordAt(low)) === sound; low++) yield low;
}

export function createReferenceEngine(data: EngineData): Convert {
  const decoder = new TextDecoder();
  const readList = (bytes: Uint8Array): string[] => decoder.decode(bytes).split('\n').slice(0, -1);
  const dictionary = readList(data.dictionary);
  const english = new Set(readList(data.english));

  // data/README.md describes this layout.
  const header = new DataView(data.language.buffer, data.language.byteOffset);
  const number = (index: number): number => header.getUint32(index * 4, true);
  const wordCount = number(0);
  const pairCount = number(1);
  const total = number(2);
  const sentences = number(3);
  const COUNTS = 4;
  const OFFSETS = COUNTS + wordCount;
  const ROWS = OFFSETS + wordCount + 1;
  const NEXT = ROWS + wordCount + 2;
  const PAIR_COUNTS = NEXT + pairCount;
  const TEXT = (PAIR_COUNTS + pairCount) * 4;
  const countedWord = (id: number): string =>
    decoder.decode(data.language.subarray(TEXT + number(OFFSETS + id), TEXT + number(OFFSETS + id + 1)));

  const seen = (id: number): number => (id === UNSEEN ? 0 : number(COUNTS + id));

  function pairSeen(previous: number, next: number): number {
    const row = previous === SENTENCE_START ? 0 : previous + 1;
    const end = number(ROWS + row + 1);
    let low = number(ROWS + row);
    let high = end;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (number(NEXT + middle) < next) low = middle + 1;
      else high = middle;
    }
    return low < end && number(NEXT + low) === next ? number(PAIR_COUNTS + low) : 0;
  }

  /** How likely `next` is after `previous`: a mix of how often the pair and the single word appear. */
  function follows(previous: number, next: number): number {
    const alone = (WORD_SHARE * (seen(next) + UNSEEN_COUNT)) / total;
    if (previous === UNSEEN || next === UNSEEN) return alone;
    const before = previous === SENTENCE_START ? sentences : seen(previous);
    return (PAIR_SHARE * pairSeen(previous, next)) / before + alone;
  }

  function idOf(word: string): number {
    const sound = greekSound(word);
    if (sound === null) return UNSEEN;
    for (const id of findSound(wordCount, countedWord, sound)) if (countedWord(id) === word) return id;
    return UNSEEN;
  }

  /** The Greek words for a word in small letters. A word in Greek letters lacks only its accents. */
  function greekOptions({ source, alone, shortened }: Token, typed: string, isGreek: boolean): Option[] {
    const found = new Map<string, Option>();
    const fits = (word: string): boolean => !isGreek || plain(word.toLowerCase()) === typed;
    for (const sound of isGreek ? unaccentedSounds(typed) : latinSounds(typed)) {
      for (const i of findSound(dictionary.length, at => dictionary[at]!, sound)) {
        const word = dictionary[i]!;
        if (!fits(word)) continue;
        const evidence = spellingEvidence(typed, word);
        found.set(word.toLowerCase(), { word, id: UNSEEN, evidence, ...GREEK });
      }
      for (const id of findSound(wordCount, countedWord, sound)) {
        const word = countedWord(id);
        if (!fits(word)) continue;
        const listed = found.get(word);
        if (listed) listed.id = id;
        else found.set(word, { word, id, evidence: spellingEvidence(typed, word), ...GREEK });
      }
    }
    for (const word of shorthand(source, alone)) found.set(word, { word, id: idOf(word), evidence: 1, ...GREEK });
    const theta = shortened && found.get('θ');
    if (theta) {
      // The words around θ' are the ones around θα.
      theta.id = idOf('θα');
      theta.evidence *= SHORT_THA;
    }
    const weight = (option: Option): number => option.evidence * (seen(option.id) + UNSEEN_COUNT);
    return [...found.values()]
      .sort((a, b) => weight(b) - weight(a) || (a.word < b.word ? -1 : 1))
      .slice(0, MOST_OPTIONS);
  }

  function isListed(word: string): boolean {
    for (const i of findSound(dictionary.length, at => dictionary[at]!, greekSound(word)!)) {
      if (dictionary[i] === word) return true;
    }
    return false;
  }

  function optionsFor(token: Token, hasAccents: boolean): Option[] {
    const word = englishForm(token.source);
    const plainLatin = /^[a-z0-9]*[a-z][a-z0-9]*$/.test(word);
    // Greek in capitals has no accents. A person who types accents means που and not πού.
    const unaccented =
      UNACCENTED_GREEK.test(token.source) && !GREEK_CAPITALS.test(token.source) && !(hasAccents && isListed(word));
    const converts = plainLatin || unaccented;
    const kept: Option = {
      word,
      id: converts ? UNSEEN : idOf(word),
      evidence: converts ? KEEP_LATIN : 1,
      kept: true,
      english: english.has(word),
      isI: word === 'i',
      followsI: english.has(`i ${word}`),
    };
    if (kept.english) kept.evidence = word.length > 3 ? KEEP_ENGLISH : KEEP_SHORT_ENGLISH;
    return converts ? [...greekOptions(token, word, unaccented), kept] : [kept];
  }

  /** How well `option` fits after `before`. */
  function arrival(before: Option, option: Option): number {
    if (!option.kept) return option.evidence * follows(before.id, option.id);
    if (before.isI && option.followsI) return AFTER_I;
    // Between two English words, a lone i can still be the Greek ή, so it gets no help.
    if (before.english && option.english && !option.isI) return AFTER_ENGLISH;
    return option.evidence;
  }

  /** The most likely row of options for the whole text (the Viterbi algorithm). */
  function chooseBest(words: Token[], options: Option[][]): Option[] {
    let scores = [1];
    let previous = [START];
    const cameFrom: number[][] = [];
    options.forEach((row, at) => {
      const origins: number[] = [];
      const next = row.map(option => {
        let best = -1;
        let origin = 0;
        scores.forEach((score, i) => {
          const before = words[at]!.opensSentence ? START : previous[i]!;
          const reached = score * arrival(before, option);
          if (reached > best) {
            best = reached;
            origin = i;
          }
        });
        origins.push(origin);
        return best;
      });
      // Long texts would otherwise reach zero.
      const highest = Math.max(...next);
      scores = next.map(score => score / highest);
      cameFrom.push(origins);
      previous = row;
    });
    let at = scores.indexOf(1);
    const best: Option[] = [];
    for (let i = options.length - 1; i >= 0; i--) {
      best.unshift(options[i]![at]!);
      at = cameFrom[i]![at]!;
    }
    return best;
  }

  function describe(at: number, words: Token[], options: Option[][], best: Option[]): Word {
    const { start, end, source, opensSentence } = words[at]!;
    const pick = best[at]!;
    const row = options[at]!;
    const before = opensSentence ? START : best[at - 1]!;
    const after = words[at + 1]?.opensSentence === false ? best[at + 1] : undefined;
    const likelihood = (option: Option): number => {
      const reached = arrival(before, option);
      return after ? reached * arrival(option, after) : reached;
    };
    const scored = row.map(option => ({ option, score: likelihood(option) }));
    const sum = scored.reduce((all, { score }) => all + score, 0);
    // A word that is not English and has no Greek spelling is a guess, not a certainty.
    const lacksAccent = pick.evidence === KEEP_LATIN && TWO_VOWELS.test(source);
    const unknown = row.length === 1 && !pick.english && (/[a-z]/i.test(source) || lacksAccent);
    return {
      start,
      end,
      output: pick.kept ? source : matchCase(source, pick.word),
      certainty: unknown ? 0 : Math.floor((100 * likelihood(pick)) / sum),
      common: row.some(option => seen(option.id) * 10_000 > total * 3),
      alternatives: scored
        .filter(({ option }) => option !== pick && !option.kept)
        .sort((a, b) => b.score - a.score)
        .slice(0, MOST_ALTERNATIVES)
        .map(({ option }) => matchCase(source, option.word)),
    };
  }

  return text => {
    const { words: tokens, questionMarks } = tokenize(text, english);
    const hasAccents = tokens.some(({ source }) => GREEK_ACCENT.test(source));
    const options = tokens.map(token => optionsFor(token, hasAccents));
    const best = chooseBest(tokens, options);
    const words = tokens.map((_, at) => describe(at, tokens, options, best));
    const isGreek = words.some(word => /[Ͱ-Ͽ]/.test(word.output));
    const marks = isGreek ? questionMarks : [];
    return { text: rewrite(text, words, marks), words, questionMarks: marks };
  };
}
