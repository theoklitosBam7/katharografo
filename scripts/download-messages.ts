// Downloads the test messages to .cache/. They always come from the same commit, so everyone scores the same text.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { MESSAGES_FOLDER, TEST_SETS } from './test-messages.ts';

const SOURCE = 'https://raw.githubusercontent.com/nlpaueb/greeklish/db2b6481e6b2da3b8fad95e39cf851cefd8616e9/data/';

for (const path of TEST_SETS.flatMap(set => [set.greeklish, set.greek])) {
  const file = MESSAGES_FOLDER + path;
  if (existsSync(file)) continue;
  const response = await fetch(SOURCE + path);
  if (!response.ok) throw new Error(`${response.url} answered ${response.status}`);
  const messages = await response.bytes();
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, messages);
}
console.log(`The test messages are in ${MESSAGES_FOLDER}`);
