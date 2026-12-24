#!/bin/sh
# Downloads the texts that build-data.ts reads. None of them is committed.
set -eu

cd "$(dirname "$0")/.."
mkdir -p .cache
cd .cache

fetch() {
  file=$1
  checksum=$2
  url=$3
  [ -f "$file" ] || curl -fL --retry 3 -o "$file" "$url"
  echo "$checksum  $file" | shasum -a 256 -c -
}

common_voice=https://raw.githubusercontent.com/common-voice/common-voice/01c8d7db710b1f1476184b1ee36fc9fc77b941d2/server/data

fetch elspell.dic e5b9b9c2cf05bbc59e03fe302b462dae85968f822f4fc219a8ed2879d6943720 \
  https://raw.githubusercontent.com/LibreOffice/dictionaries/8236765eb34de01083e0554c3ccafa6d8ff1ee18/el_GR/el_GR.dic
fetch parliament.zip d9c459bdf4971b9f1493320d8232fff4ca9262e94944e4c66962bf4148a0bc66 \
  "https://zenodo.org/api/records/7005201/files/Greek%20Parliament%20Proceedings%20Dataset_Support%20Files_Word%20Usage%20Change%20Computations.zip/content"
fetch tatoeba.tsv.bz2 5875e4fa51bbec43c50825af9c87b084a606c1ba763b786f6b058237e2c71e0d \
  https://huggingface.co/ciscoriordan/dilemma/resolve/58138019d8d8dc379c9835291d42a6dfef9e43e6/data/el_lm_inputs/tatoeba_ell_sentences.tsv.bz2
fetch common-voice-el.txt de2e862f1c909b8001347bdd6a09fbc2992d8f0929c70cc3bad621c0e97c8d8a \
  "$common_voice/el/sentence-collector.txt"
fetch common-voice-en.txt 4c1b143520a5faa647c65fb2b4469627b274db8c167f0ecf66233bc385bd5072 \
  "$common_voice/en/sentence-collector.txt"

# The data build leaves out every sentence that is also a test answer.
cd ..
node scripts/download-messages.ts
