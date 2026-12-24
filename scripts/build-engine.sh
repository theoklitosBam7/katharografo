#!/bin/sh
# Builds engine/engine.wasm. We commit the result, so only people who change the engine need Blood.
# engine/package.blood pins the version of Blood, and Blood itself checks it.
# Blood needs a WebAssembly linker: put wasm-ld from LLVM on the PATH, or set BLOOD_WASM_LD to one.
set -eu

cd "$(dirname "$0")/../engine"

blood check
blood test
blood build katharografo --emit cdylib --target wasm32-unknown-unknown --opt 3 -o engine.wasm
