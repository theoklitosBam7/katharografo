export interface EngineData {
  dictionary: Uint8Array<ArrayBuffer>;
  english: Uint8Array<ArrayBuffer>;
  language: Uint8Array<ArrayBuffer>;
}

export interface Word {
  /** Position in the source text, in UTF-16 units. */
  start: number;
  end: number;
  output: string;
  /** From 0 to 100: how much of the evidence points to this spelling and not to the others. */
  certainty: number;
  /** The word sounds like an everyday word such as της, so its spelling depends on the sentence. */
  common: boolean;
  /** Other Greek spellings, best first. */
  alternatives: string[];
}

export interface Conversion {
  text: string;
  words: Word[];
  /** Positions of the question marks that became Greek ones. */
  questionMarks: number[];
}

export type Convert = (text: string) => Conversion;

/** Gives a Greek word the capitals of the word that was typed. */
export function matchCase(typed: string, greek: string): string {
  if (/^[A-ZΑ-Ω0-9]{2,}$/.test(typed)) {
    return greek.normalize('NFD').replaceAll('\u0301', '').normalize('NFC').toUpperCase();
  }
  return /^[A-ZΑ-Ω]/.test(typed) ? greek[0]!.toUpperCase() + greek.slice(1) : greek;
}

/** Puts the converted words in the text. The Greek question mark is a semicolon. */
export function rewrite(text: string, words: Word[], questionMarks: number[]): string {
  const marks = questionMarks.map(start => ({ start, end: start + 1, output: ';' }));
  let result = '';
  let from = 0;
  for (const { start, end, output } of [...words, ...marks].sort((a, b) => a.start - b.start)) {
    result += text.slice(from, start) + output;
    from = end;
  }
  return result + text.slice(from);
}
