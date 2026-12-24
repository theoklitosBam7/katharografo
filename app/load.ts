import wasmUrl from '../engine/engine.wasm?url';
import type { Convert } from '../src/conversion.ts';
import { createEngine } from '../src/engine.ts';
import dictionaryUrl from './packed/dictionary.packed?url';
import englishUrl from './packed/english.packed?url';
import languageUrl from './packed/language.packed?url';

async function download(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

async function unpack(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const packed = await (await download(url)).blob();
  const stream = packed.stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function loadConverter(): Promise<Convert> {
  const [dictionary, english, language] = await Promise.all([dictionaryUrl, englishUrl, languageUrl].map(unpack));
  const data = { dictionary: dictionary!, english: english!, language: language! };
  try {
    return await createEngine(await (await download(wasmUrl)).arrayBuffer(), data);
  } catch (error) {
    console.warn('The WebAssembly engine did not start, so the TypeScript one runs instead.', error);
    const { createReferenceEngine } = await import('../src/reference-engine.ts');
    return createReferenceEngine(data);
  }
}
