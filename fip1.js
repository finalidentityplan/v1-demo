'use strict';

/* Final Identity Plan v1 — browser bindings.
 *
 * Wraps the two WebAssembly modules:
 *   wasm/fip1-core.{js,wasm}   core protocol (C11 reference implementation)
 *   wasm/fip1-paper.wasm       certificate -> A4 PNG (Rust shell generator)
 *
 * No DOM access here; app.js is the UI layer, selftest.html tests this module.
 */

const FIP1 = (() => {
  const WASM_DIR = 'wasm/';

  const C = {
    ENTROPY: 35, WORDS: 44, WORD_BYTES: 16,
    PK_SET: 256, MULTIHASH: 128, SIG_SET: 119168,
    CERT_BASE: 410, CERT_MAX: 922,
    ACTIVE: 119432, CHALLENGE: 119368, NONCE: 32, R: 32,
  };
  const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const STATUS = ['OK', 'ARG', 'FORMAT', 'CHECKSUM', 'HASH', 'SIGNATURE', 'RNG', 'NOMEM', 'UNSUPPORTED'];
  const INFO = { H: 0, PK: 128, NB: 384, NA: 392, MLEN: 400, META: 402, RAWLEN: 916 };

  const enc = (s) => new TextEncoder().encode(s);
  const dec = (b) => new TextDecoder().decode(b);
  const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  const statusName = (s) => STATUS[s] || ('?' + s);

  function unhex(s) {
    const t = String(s).replace(/[\s:]/g, '').toLowerCase();
    if (t.length % 2) throw new Error('hex 长度必须是偶数');
    const out = new Uint8Array(t.length / 2);
    for (let i = 0; i < out.length; i++) {
      const v = parseInt(t.slice(i * 2, i * 2 + 2), 16);
      if (Number.isNaN(v)) throw new Error('非法 hex 字符');
      out[i] = v;
    }
    return out;
  }

  function b32encode(bytes) {
    let out = '', bits = 0, nbits = 0;
    for (const b of bytes) {
      bits = (bits << 8) | b; nbits += 8;
      while (nbits >= 5) { nbits -= 5; out += B32[(bits >> nbits) & 31]; }
      bits &= (1 << nbits) - 1;
    }
    if (nbits) out += B32[(bits << (5 - nbits)) & 31];
    return out;
  }

  function b32decode(text) {
    const map = { I: 1, L: 1, O: 0 };
    for (let i = 0; i < B32.length; i++) map[B32[i]] = i;
    const chars = [...String(text).toUpperCase()].filter((c) => !/[\s-]/.test(c));
    let bits = 0, nbits = 0;
    const out = [];
    for (const c of chars) {
      if (!(c in map)) throw new Error('Base32 非法字符: ' + c);
      bits = (bits << 5) | map[c]; nbits += 5;
      if (nbits >= 8) { nbits -= 8; out.push((bits >> nbits) & 0xff); bits &= (1 << nbits) - 1; }
    }
    if (bits !== 0) throw new Error('Base32 尾部填充非零');
    return new Uint8Array(out);
  }

  let core = null;
  let paper = null;

  const u8 = () => core.HEAPU8;
  const dv = () => new DataView(core.HEAPU8.buffer);
  const alloc = (n) => core._malloc(n);
  const free = (p) => { if (p) core._free(p); };
  const put = (bytes) => { const p = alloc(bytes.length); u8().set(bytes, p); return p; };
  const get = (p, n) => u8().slice(p, p + n);
  const rd32 = (p) => dv().getUint32(p, true);

  async function init() {
    if (core) return;
    if (typeof createFIP1Core !== 'function') throw new Error('缺少 wasm/fip1-core.js');
    core = await createFIP1Core({ locateFile: (f) => WASM_DIR + f });
  }

  function paperReady() { return paper !== null; }

  async function loadPaper() {
    if (paper) return paper;
    const res = await fetch(WASM_DIR + 'fip1-paper.wasm');
    if (!res.ok) throw new Error('无法下载 fip1-paper.wasm');
    const { instance } = await WebAssembly.instantiate(await res.arrayBuffer(), {});
    paper = instance.exports;
    return paper;
  }

  /* ---------- identity ---------- */
  function identityCreate() {
    const out = alloc(4);
    const st = core._fip1_identity_create(out);
    const h = rd32(out);
    free(out);
    if (st !== 0) throw new Error('identity_create: ' + statusName(st));
    return h;
  }
  function identityFromEntropy(bytes) {
    if (bytes.length !== C.ENTROPY) throw new Error('K 必须是 35 字节');
    const p = put(bytes), out = alloc(4);
    const st = core._fip1_identity_import_entropy(p, out);
    const h = rd32(out);
    free(p); free(out);
    if (st !== 0) throw new Error('import_entropy: ' + statusName(st));
    return h;
  }
  function identityFromPhrase(words) {
    if (words.length !== C.WORDS) throw new Error('必须是 44 个单词，当前 ' + words.length);
    const ptrs = words.map((w) => put(enc(w + '\0')));
    const arr = alloc(C.WORDS * 4);
    ptrs.forEach((p, i) => dv().setUint32(arr + i * 4, p, true));
    const out = alloc(4);
    const st = core._fip1_identity_import_mnemonic(arr, out);
    const h = rd32(out);
    ptrs.forEach(free); free(arr); free(out);
    if (st !== 0) {
      throw new Error('import_mnemonic: ' + statusName(st) + (st === 3 ? '（校验和不符）' : ''));
    }
    return h;
  }
  function destroyIdentity(h) { if (h) core._fip1_identity_destroy(h); }
  function exportPhrase(h) {
    const buf = alloc(C.WORDS * C.WORD_BYTES);
    const st = core._fip1_identity_export_mnemonic(h, buf);
    if (st !== 0) { free(buf); throw new Error('export_mnemonic: ' + statusName(st)); }
    const words = [];
    for (let i = 0; i < C.WORDS; i++) {
      let s = '';
      for (let j = 0; j < C.WORD_BYTES; j++) {
        const c = u8()[buf + i * C.WORD_BYTES + j];
        if (!c) break;
        s += String.fromCharCode(c);
      }
      words.push(s);
    }
    free(buf);
    return words;
  }
  function exportEntropy(h) {
    const buf = alloc(C.ENTROPY);
    const st = core._fip1_identity_export_entropy(h, buf);
    if (st !== 0) { free(buf); throw new Error('export_entropy: ' + statusName(st)); }
    const out = get(buf, C.ENTROPY);
    free(buf);
    return out;
  }

  /* ---------- certificate ---------- */
  function certCreate(identity, notBefore, notAfter, entries) {
    const opts = alloc(24);
    dv().setUint32(opts + 0, notBefore >>> 0, true);
    dv().setUint32(opts + 4, Math.floor(notBefore / 4294967296), true);
    dv().setUint32(opts + 8, notAfter >>> 0, true);
    dv().setUint32(opts + 12, Math.floor(notAfter / 4294967296), true);
    const ptrs = [];
    const arr = alloc(Math.max(entries.length, 1) * 8);
    entries.forEach((e, i) => {
      const kp = put(enc(e.prefix + '\0'));
      const vp = put(enc(e.value + '\0'));
      ptrs.push(kp, vp);
      dv().setUint32(arr + i * 8, kp, true);
      dv().setUint32(arr + i * 8 + 4, vp, true);
    });
    dv().setUint32(opts + 16, arr, true);
    dv().setUint32(opts + 20, entries.length, true);
    const out = alloc(4);
    const st = core._fip1_certificate_create(identity, opts, out);
    const h = rd32(out);
    free(opts); free(arr); ptrs.forEach(free); free(out);
    if (st !== 0) throw new Error('certificate_create: ' + statusName(st));
    return h;
  }
  function certImport(bytes) {
    const p = put(bytes), out = alloc(4);
    const st = core._fip1_certificate_import(p, bytes.length, out);
    const h = rd32(out);
    free(p); free(out);
    if (st !== 0) throw new Error('certificate_import: ' + statusName(st));
    return h;
  }
  function destroyCert(h) { if (h) core._fip1_certificate_destroy(h); }
  function certExport(h) {
    const cap = C.CERT_MAX, buf = alloc(cap), lenp = alloc(4);
    const st = core._fip1_certificate_export(h, buf, cap, lenp);
    const len = rd32(lenp);
    const out = get(buf, len);
    free(buf); free(lenp);
    if (st !== 0) throw new Error('certificate_export: ' + statusName(st));
    return out;
  }
  function certInfo(h) {
    const buf = alloc(1024);
    const st = core._fip1_certificate_get_info(h, buf);
    if (st !== 0) { free(buf); throw new Error('certificate_get_info: ' + statusName(st)); }
    const info = {
      H: get(buf + INFO.H, C.MULTIHASH),
      pkSet: get(buf + INFO.PK, C.PK_SET),
      notBefore: rd32(buf + INFO.NB),
      notAfter: rd32(buf + INFO.NA),
      metadataLen: dv().getUint16(buf + INFO.MLEN, true),
      rawLen: rd32(buf + INFO.RAWLEN),
    };
    free(buf);
    return info;
  }
  function metadataList(h) {
    const cnt = alloc(4);
    core._fip1_certificate_metadata_count(h, cnt);
    const n = rd32(cnt);
    free(cnt);
    const out = [];
    for (let i = 0; i < n; i++) {
      const pre = alloc(3), pv = alloc(4), pl = alloc(4);
      core._fip1_certificate_metadata_at(h, i, pre, pv, pl);
      const prefix = String.fromCharCode(u8()[pre], u8()[pre + 1]);
      const vp = rd32(pv), vl = rd32(pl);
      out.push({ prefix, value: dec(get(vp, vl)) });
      free(pre); free(pv); free(pl);
    }
    return out;
  }

  /* ---------- signatures ---------- */
  function signActive(identity, cert, data) {
    const dp = put(data), pkg = alloc(C.ACTIVE), lenp = alloc(4);
    const st = core._fip1_identity_sign(identity, cert, dp, data.length, pkg, C.ACTIVE, lenp);
    const len = rd32(lenp);
    const out = get(pkg, len);
    free(dp); free(pkg); free(lenp);
    if (st !== 0) throw new Error('sign: ' + statusName(st));
    return out;
  }
  /* Returns { valid, status }. A non-zero status means the package was
   * rejected structurally (wrong length, H mismatch, or the signed data-hash
   * field does not match), not that the signature merely failed. */
  function verifyActive(cert, data, pkgBytes) {
    const dp = put(data), pp = put(pkgBytes), vp = alloc(4);
    const st = core._fip1_certificate_verify_signature(cert, dp, data.length, pp, pkgBytes.length, vp);
    const valid = u8()[vp] !== 0;
    free(dp); free(pp); free(vp);
    return { valid, status: st };
  }
  function respondChallenge(identity, cert, nonce) {
    if (nonce.length !== C.NONCE) throw new Error('nonce 必须是 32 字节');
    const np = put(nonce), pkg = alloc(C.CHALLENGE), lenp = alloc(4);
    const st = core._fip1_identity_respond(identity, cert, np, pkg, C.CHALLENGE, lenp);
    const len = rd32(lenp);
    const out = get(pkg, len);
    free(np); free(pkg); free(lenp);
    if (st !== 0) throw new Error('respond: ' + statusName(st));
    return out;
  }
  function verifyChallenge(cert, nonce, pkgBytes) {
    const np = put(nonce), pp = put(pkgBytes), vp = alloc(4);
    const st = core._fip1_certificate_verify_challenge(cert, np, pp, pkgBytes.length, vp);
    const valid = u8()[vp] !== 0;
    free(np); free(pp); free(vp);
    return { valid, status: st };
  }

  /* ---------- paper ---------- */
  async function renderPaper(certBytes, lang) {
    const e = await loadPaper();
    const inPtr = e.fip1_paper_alloc(certBytes.length);
    new Uint8Array(e.memory.buffer).set(certBytes, inPtr);
    const lenPtr = e.fip1_paper_alloc(4);
    const pngPtr = e.fip1_paper_render(inPtr, certBytes.length, lang, lenPtr);
    if (!pngPtr) {
      e.fip1_paper_free(inPtr, certBytes.length);
      e.fip1_paper_free(lenPtr, 4);
      throw new Error('纸张渲染失败');
    }
    const len = new DataView(e.memory.buffer).getUint32(lenPtr, true);
    const png = new Uint8Array(e.memory.buffer).slice(pngPtr, pngPtr + len);
    e.fip1_paper_free(inPtr, certBytes.length);
    e.fip1_paper_free(lenPtr, 4);
    e.fip1_paper_free(pngPtr, len);
    return png;
  }

  return {
    C, hex, unhex, b32encode, b32decode, enc, dec, statusName,
    init, loadPaper, paperReady,
    identityCreate, identityFromEntropy, identityFromPhrase, destroyIdentity,
    exportPhrase, exportEntropy,
    certCreate, certImport, certExport, certInfo, metadataList, destroyCert,
    signActive, verifyActive, respondChallenge, verifyChallenge,
    renderPaper,
  };
})();
