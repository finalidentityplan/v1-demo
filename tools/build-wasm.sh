#!/bin/sh
# Rebuild the two WebAssembly modules shipped in wasm/.
#
# Inputs are pinned by commit; nothing is copied out of the source repositories
# except the compiled artifacts.
#
# Requirements: git, emscripten (emcc), rustup with the wasm32-unknown-unknown
# target, python3 with fonttools.
set -eu

CORE_REPO=${CORE_REPO:-https://github.com/finalidentityplan/v1-core-reference-implementation}
CORE_REF=${CORE_REF:-4ee2d4e58891de8a37909d4077a8ae1718c8ff5b}
PAPER_REPO=${PAPER_REPO:-https://github.com/finalidentityplan/v1-shell-paper-generator}
PAPER_REF=${PAPER_REF:-bafbedcbee2925b7eb59cdf1f6082ec4a68ca204}
WORK=${WORK:-.build}

here=$(cd "$(dirname "$0")/.." && pwd)
cd "$here"

fetch() { # url ref dest
    rm -rf "$3"
    mkdir -p "$3"
    git -C "$3" init -q
    git -C "$3" remote add origin "$1"
    git -C "$3" fetch -q --depth 1 origin "$2"
    git -C "$3" checkout -q FETCH_HEAD
    # the paper generator consumes the icons through a submodule
    git -C "$3" -c protocol.file.allow=always submodule update --init --recursive -q
}

echo "==> fetching sources"
fetch "$CORE_REPO" "$CORE_REF" "$WORK/core"
fetch "$PAPER_REPO" "$PAPER_REF" "$WORK/paper"

echo "==> core wasm (C11 + emscripten)"
EXPORTS='["_fip1_identity_create","_fip1_identity_destroy","_fip1_identity_export_entropy","_fip1_identity_export_mnemonic","_fip1_identity_import_entropy","_fip1_identity_import_mnemonic","_fip1_identity_sign","_fip1_certificate_create","_fip1_certificate_destroy","_fip1_certificate_export","_fip1_certificate_get_info","_fip1_certificate_import","_fip1_certificate_metadata_at","_fip1_certificate_metadata_count","_fip1_certificate_verify_signature","_malloc","_free"]'
emcc -O2 \
    "$WORK/core/src/fip1.c" \
    "$WORK/core/backend/slh_kdf.c" "$WORK/core/backend/secure_mem.c" \
    "$WORK/core/backend/slhdsa/"*.c \
    "$WORK/core/backend/id/"*.c \
    -I "$WORK/core/include" -I "$WORK/core/internal" \
    -I "$WORK/core/backend" -I "$WORK/core/backend/slhdsa" -I "$WORK/core/backend/id" \
    -o wasm/fip1-core.js --no-entry \
    -sMODULARIZE=1 -sEXPORT_NAME=createFIP1Core \
    -sALLOW_MEMORY_GROWTH=1 -sENVIRONMENT=web,worker \
    -sEXPORTED_FUNCTIONS="$EXPORTS" \
    -sEXPORTED_RUNTIME_METHODS='["ccall","cwrap","HEAPU8","HEAPU32","HEAP32"]'

echo "==> paper wasm (Rust, fonts subset to tools/charset.txt)"
python3 - "$WORK/paper/fonts" <<'PY'
import sys, pathlib
from fontTools import subset
fonts = pathlib.Path(sys.argv[1])
charset = pathlib.Path('tools/charset.txt')
for name in ('NotoSansCJKsc-Regular.otf', 'NotoSansCJKsc-Bold.otf'):
    subset.main([str(fonts / name), f'--text-file={charset}',
                 f'--output-file={fonts / name}', '--layout-features=',
                 '--no-hinting', '--desubroutinize', '--drop-tables+=DSIG'])
    print(f'  subset {name}: {len(charset.read_text())} chars')
PY
( cd "$WORK/paper" && cargo build -q --release --target wasm32-unknown-unknown --lib )
cp "$WORK/paper/target/wasm32-unknown-unknown/release/v1_shell_paper_generator.wasm" wasm/fip1-paper.wasm

echo "==> done"
ls -l wasm/
sha256sum wasm/*
