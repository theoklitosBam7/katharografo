// Compresses the language data for the browser. Many hosts do not compress .bin files, so we do it here.
// Also joins the licences of everything that the page ships.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

mkdirSync('app/packed', { recursive: true });
for (const [source, name] of [
  ['dictionary.txt', 'dictionary'],
  ['english.txt', 'english'],
  ['language.bin', 'language'],
]) {
  writeFileSync(`app/packed/${name}.packed`, gzipSync(readFileSync(`data/${source}`), { level: 9 }));
}

const licences = [
  'LICENSE',
  'data/README.md',
  'data/elspell-README.txt',
  'data/MPL-1.1.txt',
  'node_modules/@fontsource-variable/commissioner/LICENSE',
].map(path => `===== ${path} =====\n\n${readFileSync(path, 'utf8').trim()}\n`);
// The mark at the start tells the browser that the file is UTF-8, whatever the host says.
writeFileSync('app/packed/licences.txt', `\ufeff${licences.join('\n\n')}`);
