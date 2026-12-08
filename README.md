# Final Identity Plan v1 — Browser Demo

Website: [finalidentityplan.org](https://finalidentityplan.org)

Repository: https://github.com/finalidentityplan/v1-demo

A fully client-side demo of the Final Identity Plan. It runs the actual core
protocol and the actual paper renderer in the browser as two WebAssembly
modules; nothing is sent to any server.

```text
wasm/fip1-core.{js,wasm}   core protocol, C11 reference implementation (17 KB)
wasm/fip1-paper.wasm       certificate -> A4 PNG, Rust shell generator (6.0 MB)
```

## What it does

| panel | operations |
|---|---|
| Identity | create a random identity; import a 44-word mnemonic; import a 35-byte root secret; reveal either |
| Certificate | choose validity and metadata; create; import from Base32 or hex; export Base32 or raw bytes; keep a local certificate store |
| Active signature | sign UTF-8 text or a file; verify a downloaded package against the loaded certificate |
| Challenge response | generate a 32-byte nonce; respond; verify a response package |
| Distribution letter | render the A4 300 DPI certificate as PNG, in mixed / English / Chinese (the 6 MB module downloads on first use) |
| H icons | render the two 8×8 icon grids from the certificate H field |

Signing runs four SLH-DSA-256s signatures (about 11 s in a browser); the paper
renderer takes about 1 s after its 6 MB module is downloaded.

The page opens with only the 17 KB core module. The distribution-letter module
is fetched the first time you generate a letter, with a visible progress state.

The interface is bilingual and opens in English; use the 中文 / EN switch in
the header, or link directly with `?lang=zh` or `?lang=en`.

## Files

| file | purpose |
|---|---|
| `index.html`, `app.css` | the page |
| `app.js` | UI layer (DOM only) |
| `fip1.js` | wasm bindings: identity, certificate, signatures, paper |
| `selftest.html` | in-browser self-test, see below |
| `wasm/` | the two compiled modules |
| `tools/build-wasm.sh` | reproduces both modules from pinned source commits |
| `tools/charset.txt` | characters kept when subsetting the embedded fonts |

## Run locally

```sh
python3 -m http.server 8080
# then open http://localhost:8080/
```

A local HTTP server is required: `fetch` cannot load the `.wasm` files from
`file://`, and `crypto.getRandomValues` needs a secure context (localhost counts).

## Browser self-test

Open `http://localhost:8080/selftest.html`. It exercises the whole pipeline and
prints PASS/FAIL:

- K = 0 mnemonic matches the normative vector;
- the K = 0 certificate is 489 bytes and its H matches the vector;
- signing produces 119,432 bytes, verification accepts it, and a flipped
  signature byte is rejected;
- signing different data is rejected as `FORMAT` (the `m` field no longer matches);
- challenge packages are 119,368 bytes, wrong nonces are rejected, tampered
  signatures are rejected;
- Base32 round-trips;
- the paper renderer produces a PNG.

## Build provenance

Both modules are compiled from the published repositories, not copied from a
private tree:

| module | source | commit |
|---|---|---|
| `fip1-core.*` | [v1-core-reference-implementation](https://github.com/finalidentityplan/v1-core-reference-implementation) | `903257b4dc06ef6fb245ab9f52b0a17127ea00df` |
| `fip1-paper.wasm` | [v1-shell-paper-generator](https://github.com/finalidentityplan/v1-shell-paper-generator) | `bafbedcbee2925b7eb59cdf1f6082ec4a68ca204` |

Rebuild with `tools/build-wasm.sh` (needs emscripten, Rust with
`wasm32-unknown-unknown`, and fonttools).

The paper module embeds Noto Sans CJK SC Regular/Bold subset to the characters
in `tools/charset.txt` (ASCII, Latin-1, CJK punctuation, fullwidth forms, and the
8105 characters of the 通用规范汉字表 / Table of General Standard Chinese
Characters). Subsetting was verified to leave rendering bit-identical; it keeps
the module inside Cloudflare Pages' per-file limit.

## Deployment

Cloudflare Pages:

- Framework preset: **None**
- Build command: *(empty)*
- Build output directory: `/`
- Custom domain: `demo.finalidentityplan.org`

No build step runs in CI; the wasm modules are committed.

## Limitations

- 14 s per signature is inherent to SLH-DSA-256s, not a demo bug.
- The identity lives in `sessionStorage` only; closing the tab discards it.
  Certificates are kept in `localStorage`. Neither is meant for real use.
- Fonts are subset, so rare characters outside the 8105-character table may not
  render on the letter.
- The demo is not audited. It is a demonstration of the protocol, not a wallet.

## Related repositories

| repository | content |
|---|---|
| [v1-core-spec](https://github.com/finalidentityplan/v1-core-spec) | core specification and normative vector |
| [v1-core-reference-implementation](https://github.com/finalidentityplan/v1-core-reference-implementation) | core wasm source |
| [v1-shell-cert-spec](https://github.com/finalidentityplan/v1-shell-cert-spec) | Base32 and Data Matrix encoding |
| [v1-shell-icons-spec](https://github.com/finalidentityplan/v1-shell-icons-spec) | H icons, loaded at runtime |
| [v1-shell-paper-generator](https://github.com/finalidentityplan/v1-shell-paper-generator) | paper wasm source |
| [v1-homepage](https://github.com/finalidentityplan/v1-homepage) | the public site |

## License

Copyright 2026 Final Identity Plan contributors.

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
