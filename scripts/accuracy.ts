// Scores the engine on messages that people transliterated by hand.
import type { Convert } from '../src/conversion.ts';
import { loadEngine } from './files.ts';
import { TEST_SETS, readLines } from './test-messages.ts';

const WORD = /[\p{L}\p{N}]+(?:['’]\p{L}+)?/gu;

const wordsOf = (text: string): string[] => text.toLowerCase().replaceAll('ς', 'σ').match(WORD) ?? [];

/** The fewest words to add, remove or change to turn one text into the other. */
function wordErrors(actual: string[], expected: string[]): number {
  let row = Array.from({ length: expected.length + 1 }, (_, i) => i);
  actual.forEach((word, i) => {
    const next = [i + 1];
    expected.forEach((other, j) => {
      next.push(Math.min(row[j + 1]! + 1, next[j]! + 1, row[j]! + (word === other ? 0 : 1)));
    });
    row = next;
  });
  return row[expected.length]!;
}

interface Score {
  errors: number;
  words: number;
}

const percent = ({ errors, words }: Score): string => ((100 * errors) / words).toFixed(1) + '%';

function score(convert: Convert): void {
  const real: Score = { errors: 0, words: 0 };
  for (const set of TEST_SETS) {
    const outputs = readLines(set.greeklish).map(line => wordsOf(convert(line).text));
    const result: Score = { errors: 0, words: 0 };
    // A message can have several human versions. Each one counts.
    readLines(set.greek).forEach((line, i) => {
      const expected = wordsOf(line);
      result.errors += wordErrors(outputs[i % outputs.length]!, expected);
      result.words += expected.length;
    });
    if (set.real) {
      real.errors += result.errors;
      real.words += result.words;
    }
    console.log(`${set.name} (${outputs.length} messages): ${percent(result)} wrong words`);
  }
  console.log(`All real messages: ${percent(real)} wrong words`);
}

score(await loadEngine());
