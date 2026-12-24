// The AUEB research messages. People wrote them on forums, so we score with them and never commit them.
import { readFileSync } from 'node:fs';

export const MESSAGES_FOLDER = '.cache/aueb/data/';

export interface TestSet {
  id: string;
  name: string;
  /** Real messages were typed by people. The others were made from Greek text by a program. */
  real: boolean;
  greeklish: string;
  /** Holds one or more human transliterations of the whole Greeklish file, one after the other. */
  greek: string;
}

export const TEST_SETS: TestSet[] = [
  {
    id: 'accepted',
    name: 'Gazzetta, accepted',
    real: true,
    greeklish: 'real_world/greeklish/greeklish_gazzetta_accepted.txt',
    greek: 'real_world/greek/greek_gazzetta_accepted.txt',
  },
  {
    id: 'rejected',
    name: 'Gazzetta, rejected',
    real: true,
    greeklish: 'real_world/greeklish/greeklish_gazzetta_rejected.txt',
    greek: 'real_world/greek/greek_gazzetta_rejected.txt',
  },
  {
    id: 'survivor',
    name: 'Survivor bot',
    real: true,
    greeklish: 'real_world/greeklish/greeklish_survivorbot_msc.txt',
    greek: 'real_world/greek/greek_survivorbot_msc.txt',
  },
  {
    id: 'friends',
    name: 'Friends subtitles',
    real: false,
    greeklish: 'artificial/greeklish/greeklish_friends_test.txt',
    greek: 'artificial/greek/greek_friends_test.txt',
  },
  {
    id: 'para5',
    name: 'Para5 subtitles',
    real: false,
    greeklish: 'artificial/greeklish/greeklish_para5_test.txt',
    greek: 'artificial/greek/greek_para5_test.txt',
  },
];

export function readLines(path: string): string[] {
  return readFileSync(MESSAGES_FOLDER + path, 'utf8')
    .replace(/\n$/, '')
    .split('\n');
}
