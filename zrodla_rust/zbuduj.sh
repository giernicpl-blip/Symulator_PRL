#!/bin/sh
# Buduje silnik gry (Rust -> WebAssembly) i zapisuje go jako ../silnik_wasm.js
# Wymaga: rustup target add wasm32-unknown-unknown   (opcjonalnie: wasm-opt z pakietu binaryen)
set -e
cd "$(dirname "$0")"
cargo build --release --lib --target wasm32-unknown-unknown
W=target/wasm32-unknown-unknown/release/silnik_rs.wasm
if command -v wasm-opt >/dev/null 2>&1; then
  wasm-opt -Os --enable-bulk-memory --enable-sign-ext --enable-mutable-globals --enable-nontrapping-float-to-int "$W" -o target/silnik.wasm
  W=target/silnik.wasm
fi
{ printf '/* Silnik gry Symulator PRL – Rust skompilowany do WebAssembly (źródła: zrodla_rust). */\nwindow.SILNIK_WASM = "'; base64 -w0 "$W"; printf '";\n'; } > ../silnik_wasm.js
echo "gotowe: ../silnik_wasm.js ($(wc -c < "$W") bajtów WASM)"
