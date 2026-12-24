// Runs engine/engine.wasm, which is built from the Blood code in engine/.
import { rewrite, type Convert, type EngineData, type Word } from './conversion.ts';

interface EngineExports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors?: () => void;
  blood_alloc(size: number, align: number): number;
  blood_free(address: number, size: number): void;
  katharografo_convert(...addressesAndLengths: number[]): number;
}

interface Block {
  address: number;
  length: number;
}

export async function createEngine(wasm: BufferSource, data: EngineData): Promise<Convert> {
  const { instance } = await WebAssembly.instantiate(wasm, {});
  const engine = instance.exports as unknown as EngineExports;
  engine.__wasm_call_ctors?.();

  const reserve = (length: number): Block => {
    const address = engine.blood_alloc(Math.max(length, 1), 16) >>> 0;
    if (address === 0) throw new Error(`The engine has no memory for ${length} bytes`);
    return { address, length };
  };
  const release = ({ address, length }: Block): void => engine.blood_free(address, Math.max(length, 1));
  const store = (bytes: Uint8Array): Block => {
    const block = reserve(bytes.length);
    new Uint8Array(engine.memory.buffer, block.address, block.length).set(bytes);
    return block;
  };

  const lists = [data.dictionary, data.english, data.language].map(store);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  function run(text: Uint8Array): string {
    const input = store(text);
    let output = reserve(text.length * 16 + 256);
    const convert = (): number =>
      engine.katharografo_convert(...[...lists, input, output].flatMap(({ address, length }) => [address, length])) >>>
      0;
    let length = convert();
    if (length > output.length) {
      release(output);
      output = reserve(length);
      length = convert();
    }
    const answer = decoder.decode(new Uint8Array(engine.memory.buffer, output.address, length));
    release(output);
    release(input);
    return answer;
  }

  return text => {
    const bytes = encoder.encode(text);
    let byte = 0;
    let unit = 0;
    // The engine counts bytes, and JavaScript counts UTF-16 units. Positions only grow within each kind of line.
    const unitAt = (position: number): number => {
      if (position < byte) byte = unit = 0;
      unit += decoder.decode(bytes.subarray(byte, position)).length;
      byte = position;
      return unit;
    };
    const words: Word[] = [];
    const questionMarks: number[] = [];
    for (const line of run(bytes).split('\n').slice(0, -1)) {
      const [start, end, certainty, common, output = '', ...alternatives] = line.split('\t');
      if (start === '?') questionMarks.push(unitAt(Number(end)));
      else {
        words.push({
          start: unitAt(Number(start)),
          end: unitAt(Number(end)),
          output,
          certainty: Number(certainty),
          common: common === '1',
          alternatives,
        });
      }
    }
    return { text: rewrite(text, words, questionMarks), words, questionMarks };
  };
}
