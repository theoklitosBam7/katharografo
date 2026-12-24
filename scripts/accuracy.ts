// Scores the engine on messages that people transliterated by hand, and saves the scores for the accuracy page.
import { writeFileSync } from 'node:fs';
import type { Convert } from '../src/conversion.ts';
import { DOUBTFUL_BELOW } from '../app/spellings.ts';
import { loadEngine } from './files.ts';
import { TEST_SETS, readLines, type TestSet } from './test-messages.ts';

const WORD = /[\p{L}\p{N}]+(?:['’]\p{L}+)?/gu;

const wordsOf = (text: string): string[] => text.toLowerCase().replaceAll('ς', 'σ').match(WORD) ?? [];
const withoutAccents = (word: string): string => word.normalize('NFD').replace(/[\u0301\u0308]/g, '');
const isLatin = (word: string): boolean => /[a-z]/.test(word);

/** A word of one text and its counterpart in the other. One side is missing when a word was added or left out. */
interface Pair {
  actual?: string;
  expected?: string;
  /** The page puts a red line under the actual word. */
  marked: boolean;
}

interface OutputWord {
  text: string;
  marked: boolean;
}

/** Pairs the words of two texts with the fewest words to add, remove or change. */
function pairWords(actual: OutputWord[], expected: string[]): Pair[] {
  const costs = [Array.from({ length: expected.length + 1 }, (_, j) => j)];
  const changeCost = (i: number, j: number) => costs[i]![j]! + (actual[i]!.text === expected[j] ? 0 : 1);
  actual.forEach((_, i) => {
    const row = [i + 1];
    expected.forEach((_, j) => row.push(Math.min(costs[i]![j + 1]! + 1, row[j]! + 1, changeCost(i, j))));
    costs.push(row);
  });

  const pairs: Pair[] = [];
  let i = actual.length;
  let j = expected.length;
  while (i > 0 || j > 0) {
    const cost = costs[i]![j]!;
    if (i > 0 && j > 0 && cost === changeCost(i - 1, j - 1)) {
      i--;
      j--;
      pairs.push({ actual: actual[i]!.text, expected: expected[j]!, marked: actual[i]!.marked });
    } else if (i > 0 && cost === costs[i - 1]![j]! + 1) {
      i--;
      pairs.push({ actual: actual[i]!.text, marked: actual[i]!.marked });
    } else {
      j--;
      pairs.push({ expected: expected[j]!, marked: false });
    }
  }
  return pairs;
}

const isWrong = ({ actual, expected }: Pair): boolean => actual !== expected;

function convertToWords(convert: Convert, line: string): OutputWord[] {
  let output = '';
  let from = 0;
  const markedPlaces: { start: number; end: number }[] = [];
  for (const word of convert(line).words) {
    output += line.slice(from, word.start);
    if (word.certainty < DOUBTFUL_BELOW) {
      markedPlaces.push({ start: output.length, end: output.length + word.output.length });
    }
    output += word.output;
    from = word.end;
  }
  output += line.slice(from);
  // The engine sees two words in σ'αγαπώ, and the human versions count as one.
  return [...output.matchAll(WORD)].map(({ 0: word, index }) => ({
    text: wordsOf(word)[0]!,
    marked: markedPlaces.some(({ start, end }) => start < index + word.length && end > index),
  }));
}

type Mistake = 'spelling' | 'latin' | 'accent' | 'count' | 'english';

function kindOf({ actual, expected }: Pair): Mistake {
  if (actual === undefined || expected === undefined) return 'count';
  if (withoutAccents(actual) === withoutAccents(expected)) return 'accent';
  if (isLatin(actual) === isLatin(expected)) return 'spelling';
  return isLatin(actual) ? 'latin' : 'english';
}

// Our own sentences, because we do not show the messages of other people.
const EXAMPLES: { kind: Mistake; typed: string; right: string }[] = [
  { kind: 'spelling', typed: 'to fyllo epese', right: 'το φύλλο έπεσε' },
  { kind: 'latin', typed: 'o Antetokounmpo epaikse kala', right: 'ο Αντετοκούνμπο έπαιξε καλά' },
  { kind: 'accent', typed: 'pou to vrikes', right: 'πού το βρήκες' },
  { kind: 'count', typed: 'olakala', right: 'όλα καλά' },
  { kind: 'english', typed: 'o boss mou', right: 'ο boss μου' },
];

/** The parts of the whole in percent, with one decimal. */
const percent = (part: number, whole: number): number => Math.round((1000 * part) / whole) / 10;

interface SetScore {
  pairs: Pair[];
  /** The words of the human versions. */
  words: number;
  /** The same messages, one person's version against another's. */
  peopleDiffer: number;
  peopleWords: number;
  messages: number;
  people: number;
}

function scoreSet(convert: Convert, set: TestSet): SetScore {
  const outputs = readLines(set.greeklish).map(line => convertToWords(convert, line));
  // A message can have several human versions. Each one counts.
  const versions = readLines(set.greek).map(wordsOf);
  const messages = outputs.length;
  const score: SetScore = {
    pairs: versions.flatMap((version, i) => pairWords(outputs[i % messages]!, version)),
    words: versions.flat().length,
    peopleDiffer: 0,
    peopleWords: 0,
    messages,
    people: versions.length / messages,
  };
  versions.forEach((version, i) => {
    for (let other = i % messages; other < versions.length; other += messages) {
      if (other === i) continue;
      const otherWords = versions[other]!.map(text => ({ text, marked: false }));
      score.peopleDiffer += pairWords(otherWords, version).filter(isWrong).length;
      score.peopleWords += version.length;
    }
  });
  return score;
}

/** Removes the accents from the human versions and counts the words that do not come back the same. */
function wrongAccents(convert: Convert, sets: TestSet[]): number {
  let words = 0;
  let wrong = 0;
  for (const line of sets.flatMap(set => readLines(set.greek))) {
    const right = line.normalize('NFC');
    // Without accents each letter keeps its place, so a word has the same position in both texts.
    for (const { start, end, output } of convert(withoutAccents(right).normalize('NFC')).words) {
      const word = right.slice(start, end).toLowerCase();
      if (!/^[α-ωά-ώΐΰ]+$/.test(word)) continue;
      words++;
      if (output.toLowerCase() !== word) wrong++;
    }
  }
  return percent(wrong, words);
}

const convert = await loadEngine();
const scores = TEST_SETS.map(set => ({ set, score: scoreSet(convert, set) }));
for (const { set, score } of scores) {
  console.log(`${set.name} (${score.messages} messages): ${wrongIn([score]).toFixed(1)}% wrong words`);
}

function showMistake(typed: string, right: string): string {
  const { text } = convert(typed);
  if (text === right) throw new Error(`The engine now gets "${typed}" right. Choose another example.`);
  return text;
}

function wrongIn(sets: SetScore[]): number {
  const words = sets.reduce((sum, { words }) => sum + words, 0);
  return percent(sets.flatMap(({ pairs }) => pairs).filter(isWrong).length, words);
}

const real = scores.filter(({ set }) => set.real);
const realScores = real.map(({ score }) => score);
const pairs = realScores.flatMap(score => score.pairs);
const mistakes = pairs.filter(isWrong);
const written = pairs.filter(({ actual }) => actual !== undefined);
const writtenWrong = written.filter(isWrong);
const sum = (key: 'messages' | 'peopleDiffer' | 'peopleWords') =>
  realScores.reduce((total, score) => total + score[key], 0);
const share = (kind: Mistake) => percent(mistakes.filter(pair => kindOf(pair) === kind).length, mistakes.length);

const result = {
  messages: sum('messages'),
  wrong: wrongIn(realScores),
  peopleDiffer: percent(sum('peopleDiffer'), sum('peopleWords')),
  sets: Object.fromEntries(
    real.map(({ set, score }) => [set.id, { messages: score.messages, people: score.people, wrong: wrongIn([score]) }]),
  ),
  mistakes: EXAMPLES.map(({ kind, typed, right }) => ({
    kind,
    share: share(kind),
    typed,
    output: showMistake(typed, right),
    right,
  })),
  redLine: {
    marked: percent(written.filter(({ marked }) => marked).length, written.length),
    caught: percent(writtenWrong.filter(({ marked }) => marked).length, writtenWrong.length),
  },
};
writeFileSync('app/scores.json', JSON.stringify(result, null, 2) + '\n');
console.log(`All real messages: ${result.wrong.toFixed(1)}% wrong words`);
console.log(`Two people on the same message: ${result.peopleDiffer.toFixed(1)}% different words`);
const accents = wrongAccents(
  convert,
  real.map(({ set }) => set),
);
console.log(`The same messages in Greek without accents: ${accents.toFixed(1)}% wrong words`);
console.log('Saved in app/scores.json for the accuracy page');
