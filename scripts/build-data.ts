// Builds the three files in data/ from the texts in .cache/. Run scripts/download-sources.sh first.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';
import { greekSound } from '../src/sounds.ts';
import { TEST_SETS, readLines } from './test-messages.ts';

const PARLIAMENT_WORDS = 10_000_000;
// Speeches are formal, so everyday sentences count for more.
const WEIGHT = { parliament: 1, tatoeba: 20, commonVoice: 4 };
// A word that the dictionary does not list must appear this often before we trust its spelling.
const TRUSTED_COUNT = 12;
const SMALLEST_PAIR_COUNT = 3;
const SMALLEST_ENGLISH_COUNT = 3;
// Short words clash with Greeklish more often, so they must be common.
const SMALLEST_SHORT_ENGLISH_COUNT = 50;
const SMALLEST_AFTER_I_COUNT = 5;

const WORD = /[\p{L}\p{N}]+/gu;
const SENTENCE_END = /(?<=[.!;…·])\s+|\n/;

const counts = new Map<string, number>();
const pairs = new Map<string, number>();
let sentences = 0;

const add = (map: Map<string, number>, key: string, weight: number) => map.set(key, (map.get(key) ?? 0) + weight);

/** Pairs are keyed "previous next"; the first word of a sentence has an empty previous word. */
function learn(sentence: string, weight: number): void {
  let previous: string | null = '';
  for (const [token] of sentence.matchAll(WORD)) {
    const word = token.toLowerCase();
    // Words in capitals have no accents, so they would teach wrong spellings.
    const shouted = token.length > 1 && token === token.toUpperCase();
    if (shouted || greekSound(word) === null) {
      previous = null;
      continue;
    }
    add(counts, word, weight);
    if (previous !== null) add(pairs, `${previous} ${word}`, weight);
    if (previous === '') sentences += weight;
    previous = word;
  }
}

function run(command: string, args: string[]): Readable {
  const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'inherit'] });
  child.stdout.setEncoding('utf8');
  return child.stdout;
}

/** Yields the rows of a CSV stream. Quoted fields can hold commas, line breaks and doubled quotes. */
async function* csvRows(stream: AsyncIterable<string>): AsyncGenerator<string[]> {
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closing = false;
  for await (const chunk of stream) {
    for (const c of chunk) {
      if (closing) {
        closing = false;
        if (c === '"') {
          field += c;
          continue;
        }
        quoted = false;
      }
      if (quoted) {
        if (c === '"') closing = true;
        else field += c;
      } else if (c === '"') {
        quoted = true;
      } else if (c === ',') {
        row.push(field);
        field = '';
      } else if (c === '\n') {
        row.push(field);
        yield row;
        row = [];
        field = '';
      } else if (c !== '\r') {
        field += c;
      }
    }
  }
}

async function learnParliament(): Promise<void> {
  const rows = csvRows(run('unzip', ['-p', '.cache/parliament.zip', '*tell_all.csv']));
  const header = (await rows.next()).value as string[];
  const speech = header.indexOf('speech');
  let index = 0;
  let words = 0;
  for await (const row of rows) {
    // Every 10th speech, so that the sample covers all years.
    if (index++ % 10) continue;
    for (const sentence of (row[speech] ?? '').split(SENTENCE_END)) {
      words += sentence.split(' ').length;
      if (words > PARLIAMENT_WORDS) return;
      if (!testLines.has(sentence)) learn(sentence, WEIGHT.parliament);
    }
  }
}

const testLines = new Set(TEST_SETS.flatMap(set => readLines(set.greek)));

const dictionary = new Map<string, string>();
const elspell = new TextDecoder('iso-8859-7').decode(readFileSync('.cache/elspell.dic'));
for (const word of elspell.split(/\r?\n/).slice(1)) {
  if (!word) continue;
  const lower = word.toLowerCase();
  // Αθήνα has only a capital form and keeps it. Πέτρα is a name and also a common word, so it does not.
  if (!dictionary.has(lower) || word === lower) dictionary.set(lower, word);
}

for await (const line of createInterface({ input: run('bzip2', ['-dc', '.cache/tatoeba.tsv.bz2']) })) {
  const sentence = line.split('\t')[2] ?? '';
  if (!testLines.has(sentence)) learn(sentence, WEIGHT.tatoeba);
}
for (const line of readFileSync('.cache/common-voice-el.txt', 'utf8').split('\n')) {
  if (!testLines.has(line.trim())) learn(line.trim(), WEIGHT.commonVoice);
}
await learnParliament();

/** The engine finds a word by binary search on its sound, so every list is in this order. */
function bySound(words: Iterable<string>): string[] {
  return Array.from(words, word => ({ word, sound: greekSound(word)! }))
    .sort((a, b) => (a.sound < b.sound ? -1 : a.sound > b.sound ? 1 : a.word < b.word ? -1 : a.word > b.word ? 1 : 0))
    .map(entry => entry.word);
}

const lines = (words: string[]) => words.map(word => word + '\n').join('');

const dictionaryWords = bySound(dictionary.values());
writeFileSync('data/dictionary.txt', lines(dictionaryWords));

const english = new Map<string, number>();
const afterI = new Map<string, number>();
const englishText = readFileSync('.cache/common-voice-en.txt', 'utf8').toLowerCase().replaceAll('’', "'");
for (const [word] of englishText.matchAll(/[a-z]+(?:'[a-z]+)*/g)) add(english, word, 1);
for (const [, word = ''] of englishText.matchAll(/(?<![a-z'])i ([a-z]+(?:'[a-z]+)*)/g)) add(afterI, word, 1);
const englishWords = [...english]
  .filter(([word, count]) => count >= (word.length > 3 ? SMALLEST_ENGLISH_COUNT : SMALLEST_SHORT_ENGLISH_COUNT))
  .map(([word]) => word);
for (const [word, count] of afterI) if (count >= SMALLEST_AFTER_I_COUNT) englishWords.push(`i ${word}`);
writeFileSync('data/english.txt', lines(englishWords.sort()));

const words = bySound([...counts].filter(([w, n]) => dictionary.has(w) || n >= TRUSTED_COUNT).map(([w]) => w));
const ids = new Map(words.map((word, id) => [word, id]));
// Row 0 holds the first words of sentences, and row n + 1 the words that follow word n.
const rows: [number, number][][] = Array.from({ length: words.length + 1 }, () => []);
let pairCount = 0;
for (const [pair, count] of pairs) {
  const [previous = '', next = ''] = pair.split(' ');
  const row = previous === '' ? 0 : (ids.get(previous) ?? NaN) + 1;
  const id = ids.get(next);
  if (Number.isNaN(row) || id === undefined || count < SMALLEST_PAIR_COUNT) continue;
  rows[row]!.push([id, count]);
  pairCount++;
}

// data/README.md describes this layout.
const encoder = new TextEncoder();
const texts = words.map(word => encoder.encode(word));
const numbers: number[] = [words.length, pairCount, [...counts.values()].reduce((a, b) => a + b, 0), sentences];
for (const word of words) numbers.push(counts.get(word)!);
let offset = 0;
for (const text of texts) {
  numbers.push(offset);
  offset += text.length;
}
numbers.push(offset);
let start = 0;
for (const row of rows) {
  numbers.push(start);
  start += row.length;
}
numbers.push(start);
for (const row of rows) row.sort((a, b) => a[0] - b[0]);
for (const row of rows) for (const [id] of row) numbers.push(id);
for (const row of rows) for (const [, count] of row) numbers.push(count);
const file = Buffer.alloc(numbers.length * 4 + offset);
numbers.forEach((number, i) => file.writeUInt32LE(number, i * 4));
let at = numbers.length * 4;
for (const text of texts) {
  file.set(text, at);
  at += text.length;
}
writeFileSync('data/language.bin', file);

console.log({ dictionary: dictionaryWords.length, english: englishWords.length, words: words.length, pairCount });
