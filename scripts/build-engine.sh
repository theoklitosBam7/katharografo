#!/bin/sh
# Builds engine/engine.wasm. We commit the result, so only people who change the engine need Blood 0.0.22.
# Blood needs a WebAssembly linker: put wasm-ld from LLVM on the PATH, or set BLOOD_WASM_LD to one.
set -eu

cd "$(dirname "$0")/../engine"

case "$(blood --version)" in
  "blood 0.0.22 "*) ;;
  *) echo "This engine is pinned to Blood 0.0.22" >&2; exit 1 ;;
esac

blood check
blood test
blood build katharografo --emit cdylib --target wasm32-unknown-unknown --opt 3 -o engine.wasm
