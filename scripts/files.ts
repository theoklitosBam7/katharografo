import { readFileSync } from 'node:fs';
import { createEngine } from '../src/engine.ts';
import type { Convert, EngineData } from '../src/conversion.ts';

const read = (path: string): Uint8Array<ArrayBuffer> =>
  new Uint8Array(readFileSync(new URL(`../${path}`, import.meta.url)));

export const readData = (): EngineData => ({
  dictionary: read('data/dictionary.txt'),
  english: read('data/english.txt'),
  language: read('data/language.bin'),
});

export const loadEngine = (): Promise<Convert> => createEngine(read('engine/engine.wasm'), readData());
