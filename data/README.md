# Language data

`node scripts/build-data.ts` makes these files. Each one has its own licence, and the MIT licence of the code does not cover them.

| File | Holds | Licence |
| --- | --- | --- |
| `dictionary.txt` | 826,887 Greek words | [MPL 1.1](MPL-1.1.txt) |
| `language.bin` | How often 116,345 words and 423,887 word pairs appear in texts | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `english.txt` | 11,326 common English words, and 193 that often follow "I" | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |

## Sources

**Dictionary.** elspell 0.9 by Steve Stavropoulos, based on earlier work by Evripidis Papakostas and others, as [LibreOffice ships it](https://github.com/LibreOffice/dictionaries/tree/8236765eb34de01083e0554c3ccafa6d8ff1ee18/el_GR). The author offers it under MPL 1.1, GPL 2.0 or LGPL 2.1, and we use it under MPL 1.1. His notice is in [elspell-README.txt](elspell-README.txt).

Our changed version is [`dictionary.txt`](https://github.com/theoklitosBam7/katharografo/blob/main/data/dictionary.txt), available under MPL 1.1. We changed the file on 24 December 2026:

- converted it from ISO 8859-7 to UTF-8
- removed the first line, which held the number of words
- removed a capital form when the same word is also listed in small letters
- sorted the words by sound

**Word counts.** We counted words and pairs, and publish no sentences.

- [A Greek Parliament Proceedings Dataset for Computational Linguistics and Political Analysis](https://doi.org/10.5281/zenodo.7005201) by Konstantina Dritsa, Kaiti Thoma, John Pavlopoulos and Panagiotis Louridas, CC BY 4.0. We used every 10th speech, up to 10 million words.
- [Tatoeba](https://tatoeba.org) sentences by its contributors, [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/). Each one counts 20 times.
- [Common Voice](https://github.com/common-voice/common-voice) Greek sentences, CC0. Each one counts 4 times.

**English words.** Words from the Common Voice English sentences: those of four or more letters that appear at least 3 times, and shorter ones that appear at least 50 times. A line such as `i love` marks a word that follows "I" at least 5 times.

## Layout

`dictionary.txt` is sorted by the sound of each word (see `src/sounds.ts`), then by the word. The engine finds a word by binary search on its sound.

`language.bin` holds little-endian 32-bit numbers, then text. With `n` words and `p` pairs:

| Part | Numbers |
| --- | --- |
| `n`, `p`, the sum of all word counts, the number of sentences | 4 |
| Count of each word | `n` |
| Where the text of each word starts, and the end of the last one | `n` + 1 |
| Where each row of pairs starts, and the end of the last one | `n` + 2 |
| Second word of each pair, sorted within its row | `p` |
| Count of each pair | `p` |
| The words as UTF-8 text, in the same order as `dictionary.txt` | |

Row 0 holds the words that open a sentence. Row `i` + 1 holds the words that follow word `i`.
