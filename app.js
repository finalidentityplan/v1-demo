'use strict';

/* UI layer for the Final Identity Plan demo. Protocol work lives in fip1.js;
 * this file owns the DOM, the language switch, and file inputs.
 *
 * Only the core wasm is loaded on page open. The 6 MB paper wasm is fetched
 * the first time a distribution letter is rendered. */

const { hex, unhex, b32encode, b32decode, enc, dec } = FIP1;
const ICON_CDN = 'https://cdn.jsdelivr.net/gh/finalidentityplan/v1-shell-icons-spec@6420c9f/icons/';

const I18N = {
  zh: {
    'page.title': '最终身份计划 · 演示',
    'brand.cn': '最终身份计划 · 演示',
    'brand.en': 'FINAL IDENTITY PLAN · DEMO',
    'header.home': '官网',
    'boot.loading': '正在加载核心 wasm…',
    'boot.ok': '核心协议已加载。分发函模块在首次生成时按需下载（约 6 MB）。',
    'boot.fail': '核心 wasm 加载失败：{0}',

    'id.title': '1. 身份 / Identity',
    'id.hint': '根秘密 K 为 35 字节（280 bit），可编码为 44 个 BIP39 单词。四组私钥由 K 确定性派生，不存储。',
    'id.create': '新建随机身份',
    'id.showPhrase': '显示 44 词',
    'id.showK': '显示 K',
    'id.forget': '忘记身份',
    'id.phrasePh': '导入助记词：44 个单词，用空格分隔',
    'id.entropyPh': '导入原始熵：70 个 hex 字符',
    'id.import': '导入',
    'id.empty': '尚未加载身份。',
    'id.ready': '身份就绪  K = {0}\n短语：{1} … {2}（44 词）',
    'id.phraseOut': '44 词助记词（泄露即等于泄露全部私钥）\n{0}',
    'id.kOut': '根秘密 K（35 字节）\n{0}',

    'cert.title': '2. 证书 / Certificate',
    'cert.hint': '证书 = FIP01CRT || H || Z。先有身份才能创建证书。有效期与元数据都会被 H 覆盖。',
    'cert.from': '生效',
    'cert.to': '过期',
    'cert.addMeta': '+ 添加元数据',
    'cert.create': '创建证书',
    'cert.importPh': '导入证书：Crockford Base32 或 hex',
    'cert.import': '导入',
    'cert.empty': '尚未加载证书。',
    'cert.ready': '证书就绪（{0} 字节，metadata {1} 字节）\nH = {2}…\n有效期 {3} → {4}\n元数据 {5} 条：\n{6}\nBase32 前 40 字符：{7}…',
    'cert.prefixPh': 'NM',
    'cert.valuePh': '值',
    'cert.b32Out': '证书 Base32（{0} 字符）\n{1}',
    'cert.exportB32': '导出 Base32',
    'cert.download': '下载证书字节',
    'cert.save': '存入证书库',
    'cert.listEmpty': '证书库为空。',
    'cert.load': '载入',
    'cert.del': '删除',

    'sign.title': '3. 签名 / Signature',
    'sign.hint': '四组 SLH-DSA 对同一输入签名，输出 119,432 字节。浏览器里约十几秒，请耐心等待。',
    'sign.dataPh': '要签名 / 验证的数据（UTF-8 文本）',
    'sign.clearFile': '清除文件',
    'sign.sign': '签名',
    'sign.download': '下载签名包',
    'sign.verify': '验证签名包',
    'sign.signing': '签名中（十几秒）…',
    'sign.verifying': '验证中…',
    'sign.sourceText': '数据来源：上方文本框',
    'sign.sourceFile': '数据来源：文件 {0}（{1}）',
    'sign.ok': '签名成功（{0} 字节）\n前缀 {1}\nH {2}…',
    'sign.valid': '签名有效 ✅',
    'sign.invalid': '签名无效 ❌（签名被篡改）',

    'cha.title': '4. 挑战响应 / Challenge-response',
    'cha.hint': '验证方给 32 字节 nonce，签名方生成 32 字节 r，双方都不知道对方会选什么。',
    'cha.genNonce': '生成 nonce',
    'cha.noncePh': '或粘贴 64 个 hex 字符的 nonce',
    'cha.respond': '响应挑战',
    'cha.download': '下载响应包',
    'cha.verify': '验证响应包',
    'cha.responding': '签名中（十几秒）…',
    'cha.ok': '响应已生成（{0} 字节）\n前缀 {1}',
    'cha.valid': '响应有效 ✅',
    'cha.invalid': '响应无效 ❌（签名被篡改）',

    'paper.title': '5. 公钥分发函 / Distribution letter',
    'paper.hint': '由 Rust 编译的 fip1-paper.wasm 渲染，A4 300 DPI，2480 × 3508。首次使用时才下载该模块。',
    'paper.lang': '语言',
    'paper.langMixed': '中英混合',
    'paper.langEn': 'English',
    'paper.langZh': '中文',
    'paper.render': '生成分发函',
    'paper.download': '下载 PNG',
    'paper.downloading': '正在下载分发函模块（约 6 MB）…',
    'paper.rendering': '渲染中…',

    'icons.title': '6. 公钥哈希图标 / H icons',
    'icons.hint': 'H 的前 64 字节和后 64 字节各映射成 8×8 图标阵列，用于纸面与电脑带外比对。图标资产直接引用规范仓库。',
    'icons.show': '显示两幅图标阵列',

    'foot.local': '两组 WebAssembly：核心协议（C）· 纸张渲染（Rust）。全部在本地浏览器中运行，不向服务器发送任何数据。',

    'err.needIdentity': '先创建或导入身份。',
    'err.needCert': '先创建或载入证书。',
    'err.needBoth': '需要身份和证书。',
    'err.pickFile': '请选择文件。',
    'err.badDates': '有效期不合法。',
    'err.dateOrder': '生效时间晚于过期时间。',
    'err.badPrefix': '元数据前缀必须是两个大写字母：{0}',
    'err.emptyValue': '元数据 {0} 的值为空。',
    'err.rejected': '已拒绝：{0}（数据与包内 m 不一致，或证书不匹配）',
    'err.rejectedNonce': '已拒绝：{0}（nonce 与包内不一致，或证书不匹配）',
  },
  en: {
    'page.title': 'Final Identity Plan · Demo',
    'brand.cn': '最终身份计划 · 演示',
    'brand.en': 'FINAL IDENTITY PLAN · DEMO',
    'header.home': 'Website',
    'boot.loading': 'Loading the core wasm…',
    'boot.ok': 'Core protocol loaded. The distribution-letter module is fetched on first use (~6 MB).',
    'boot.fail': 'Core wasm failed to load: {0}',

    'id.title': '1. Identity',
    'id.hint': 'The root secret K is 35 bytes (280 bit) and encodes to 44 BIP39 words. Four private keys are derived deterministically; none are stored.',
    'id.create': 'New random identity',
    'id.showPhrase': 'Show 44 words',
    'id.showK': 'Show K',
    'id.forget': 'Forget identity',
    'id.phrasePh': 'Import mnemonic: 44 space-separated words',
    'id.entropyPh': 'Import raw entropy: 70 hex characters',
    'id.import': 'Import',
    'id.empty': 'No identity loaded.',
    'id.ready': 'Identity ready  K = {0}\nPhrase: {1} … {2} (44 words)',
    'id.phraseOut': '44-word mnemonic (anyone holding it can rebuild every private key)\n{0}',
    'id.kOut': 'Root secret K (35 bytes)\n{0}',

    'cert.title': '2. Certificate',
    'cert.hint': 'Certificate = FIP01CRT || H || Z. An identity is required first. Validity and metadata are both covered by H.',
    'cert.from': 'Valid from',
    'cert.to': 'Valid until',
    'cert.addMeta': '+ Add metadata',
    'cert.create': 'Create certificate',
    'cert.importPh': 'Import certificate: Crockford Base32 or hex',
    'cert.import': 'Import',
    'cert.empty': 'No certificate loaded.',
    'cert.ready': 'Certificate ready ({0} bytes, metadata {1} bytes)\nH = {2}…\nValid {3} → {4}\n{5} metadata entries:\n{6}\nBase32 (first 40 chars): {7}…',
    'cert.prefixPh': 'NM',
    'cert.valuePh': 'value',
    'cert.b32Out': 'Certificate Base32 ({0} characters)\n{1}',
    'cert.exportB32': 'Export Base32',
    'cert.download': 'Download bytes',
    'cert.save': 'Save to store',
    'cert.listEmpty': 'The certificate store is empty.',
    'cert.load': 'Load',
    'cert.del': 'Delete',

    'sign.title': '3. Signature',
    'sign.hint': 'Four SLH-DSA signatures over the same input, 119,432 bytes total. This takes about ten seconds in a browser.',
    'sign.dataPh': 'Data to sign / verify (UTF-8 text)',
    'sign.clearFile': 'Clear file',
    'sign.sign': 'Sign',
    'sign.download': 'Download package',
    'sign.verify': 'Verify package',
    'sign.signing': 'Signing (about ten seconds)…',
    'sign.verifying': 'Verifying…',
    'sign.sourceText': 'Data source: the text box above',
    'sign.sourceFile': 'Data source: file {0} ({1})',
    'sign.ok': 'Signature ready ({0} bytes)\nPrefix {1}\nH {2}…',
    'sign.valid': 'Signature is valid ✅',
    'sign.invalid': 'Signature is invalid ❌ (signature bytes were altered)',

    'cha.title': '4. Challenge-response',
    'cha.hint': 'The verifier sends a 32-byte nonce; the signer generates a 32-byte r; neither party can predict the other.',
    'cha.genNonce': 'Generate nonce',
    'cha.noncePh': 'or paste a 64-character hex nonce',
    'cha.respond': 'Respond',
    'cha.download': 'Download response',
    'cha.verify': 'Verify response',
    'cha.responding': 'Signing (about ten seconds)…',
    'cha.ok': 'Response ready ({0} bytes)\nPrefix {1}',
    'cha.valid': 'Response is valid ✅',
    'cha.invalid': 'Response is invalid ❌ (signature bytes were altered)',

    'paper.title': '5. Public Key Distribution Letter',
    'paper.hint': 'Rendered by fip1-paper.wasm (Rust), A4 at 300 DPI, 2480 × 3508. The module is downloaded the first time you generate one.',
    'paper.lang': 'Language',
    'paper.langMixed': 'Mixed',
    'paper.langEn': 'English',
    'paper.langZh': '中文',
    'paper.render': 'Generate letter',
    'paper.download': 'Download PNG',
    'paper.downloading': 'Downloading the letter module (~6 MB)…',
    'paper.rendering': 'Rendering…',

    'icons.title': '6. Public-key hash icons',
    'icons.hint': 'The first and second 64 bytes of H each map to an 8×8 icon grid, for out-of-band comparison with the printed letter. Assets are referenced from the specification repository.',
    'icons.show': 'Show both icon grids',

    'foot.local': 'Two WebAssembly modules: core protocol (C) and letter rendering (Rust). Everything runs locally in the browser; no data is sent anywhere.',

    'err.needIdentity': 'Create or import an identity first.',
    'err.needCert': 'Load a certificate first.',
    'err.needBoth': 'An identity and a certificate are required.',
    'err.pickFile': 'Choose a file.',
    'err.badDates': 'Invalid validity dates.',
    'err.dateOrder': 'Valid-from is later than valid-until.',
    'err.badPrefix': 'Metadata prefix must be two uppercase letters: {0}',
    'err.emptyValue': 'Metadata {0} has an empty value.',
    'err.rejected': 'Rejected: {0} (the data does not match the package m field, or the certificate differs)',
    'err.rejectedNonce': 'Rejected: {0} (the nonce does not match the package, or the certificate differs)',
  },
};

let LANG = localStorage.getItem('fip1.lang') || 'zh';
{
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'zh' || q === 'en') LANG = q;   // deep link: /?lang=en
}

function t(key, ...args) {
  const s = (I18N[LANG] && I18N[LANG][key]) || (I18N.zh[key]) || key;
  return s.replace(/\{(\d+)\}/g, (_, i) => (args[+i] === undefined ? '' : args[+i]));
}

const S = {
  identity: 0, cert: 0, certRaw: null,
  sig: null, chal: null, certs: [],
  dataFile: null, dataName: '', boot: 'loading',
};

const $ = (id) => document.getElementById(id);
const fmtBytes = (n) => (n < 1024 ? n + ' B' : (n / 1024).toFixed(1) + ' KB');

/* ---------- language ---------- */
function applyLang() {
  document.documentElement.lang = LANG === 'zh' ? 'zh-CN' : 'en';
  document.title = t('page.title');
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  $('lang-zh').classList.toggle('active', LANG === 'zh');
  $('lang-en').classList.toggle('active', LANG === 'en');
  if (S.boot === 'loading') banner(t('boot.loading'));
  else if (S.boot === 'ok') banner(t('boot.ok'), 'ok');
  renderDataSource();
  renderIdentity();
  renderCert();
  renderStore();
}
function setLang(l) {
  LANG = l;
  localStorage.setItem('fip1.lang', l);
  applyLang();
}

/* ---------- small helpers ---------- */
function banner(text, kind) {
  const el = $('boot');
  el.textContent = text;
  el.className = 'banner' + (kind ? ' ' + kind : '');
}
function show(id, html, cls) {
  const el = $(id);
  el.className = 'out ' + (cls || '');
  el.innerHTML = html;
}
async function busy(btn, label, fn) {
  const old = btn.textContent;
  btn.disabled = true;
  btn.textContent = label;
  await new Promise((r) => setTimeout(r, 16));
  try { return await fn(); }
  finally { btn.disabled = false; btn.textContent = old; }
}
function download(name, bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function readFileInput(input) {
  const f = input.files && input.files[0];
  if (!f) throw new Error(t('err.pickFile'));
  return new Uint8Array(await f.arrayBuffer());
}

/* ---------- identity ---------- */
function setIdentity(h) {
  if (S.identity) FIP1.destroyIdentity(S.identity);
  S.identity = h;
  sessionStorage.setItem('fip1.identity', hex(FIP1.exportEntropy(h)));
  renderIdentity();
}
function renderIdentity() {
  if (!S.identity) return show('identity-out', t('id.empty'));
  const phrase = FIP1.exportPhrase(S.identity);
  show('identity-out', t('id.ready', hex(FIP1.exportEntropy(S.identity)), phrase[0], phrase[43]));
}

/* ---------- certificate ---------- */
function setCert(h, raw) {
  if (S.cert) FIP1.destroyCert(S.cert);
  S.cert = h;
  S.certRaw = raw || FIP1.certExport(h);
  renderCert();
}
function renderCert() {
  if (!S.cert) return show('cert-out', t('cert.empty'));
  const info = FIP1.certInfo(S.cert);
  const meta = FIP1.metadataList(S.cert);
  const fmt = (x) => new Date(x * 1000).toISOString().replace('.000Z', 'Z');
  const rows = meta.map((m) => `${m.prefix}: ${m.value}`).join('\n');
  show('cert-out', t('cert.ready',
    info.rawLen, info.metadataLen,
    hex(info.H).slice(0, 64), fmt(info.notBefore), fmt(info.notAfter),
    meta.length, rows || '—', b32encode(S.certRaw).slice(0, 40)));
}

/* ---------- certificate store ---------- */
function loadStore() {
  try { S.certs = JSON.parse(localStorage.getItem('fip1.certs') || '[]'); }
  catch { S.certs = []; }
  renderStore();
}
function saveStore() {
  localStorage.setItem('fip1.certs', JSON.stringify(S.certs));
  renderStore();
}
function renderStore() {
  const el = $('cert-list');
  if (!S.certs.length) { el.innerHTML = `<p class="hint">${t('cert.listEmpty')}</p>`; return; }
  el.innerHTML = S.certs.map((c, i) => `
    <div class="cert-item">
      <span class="label">${c.label} · ${c.b32.slice(0, 18)}…</span>
      <span><button data-load="${i}">${t('cert.load')}</button>
      <button data-del="${i}" class="danger">${t('cert.del')}</button></span>
    </div>`).join('');
  el.querySelectorAll('[data-load]').forEach((b) => {
    b.onclick = () => {
      try {
        const raw = b32decode(S.certs[+b.dataset.load].b32);
        setCert(FIP1.certImport(raw), raw);
      } catch (e) { show('cert-out', e.message, 'bad'); }
    };
  });
  el.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = () => { S.certs.splice(+b.dataset.del, 1); saveStore(); };
  });
}

/* ---------- metadata editor ---------- */
function addMetaRow(prefix = '', value = '') {
  const row = document.createElement('div');
  row.className = 'meta-row';
  row.innerHTML = `<input class="prefix" maxlength="2" placeholder="${t('cert.prefixPh')}" value="${prefix}">
                   <input class="value" placeholder="${t('cert.valuePh')}" value="${value}">
                   <button class="danger">×</button>`;
  row.querySelector('button').onclick = () => row.remove();
  $('meta-rows').append(row);
}
function readMetaRows() {
  return [...$('meta-rows').querySelectorAll('.meta-row')].map((r) => {
    const prefix = r.querySelector('.prefix').value.trim().toUpperCase();
    const value = r.querySelector('.value').value;
    if (!/^[A-Z]{2}$/.test(prefix)) throw new Error(t('err.badPrefix', prefix));
    if (!value.length) throw new Error(t('err.emptyValue', prefix));
    return { prefix, value };
  });
}

/* ---------- data source (text / file) ---------- */
function renderDataSource() {
  $('data-source').textContent = S.dataFile
    ? t('sign.sourceFile', S.dataName, fmtBytes(S.dataFile.length))
    : t('sign.sourceText');
}
function currentData() {
  return S.dataFile || enc($('inp-data').value);
}

/* ---------- icons ---------- */
function renderIcons() {
  if (!S.cert) throw new Error(t('err.needCert'));
  const H = FIP1.certInfo(S.cert).H;
  const grid = (bytes) => '<div class="icons-grid">' +
    Array.from(bytes, (b) => `<img loading="lazy" alt="byte ${b}" src="${ICON_CDN}byte_${b}.svg">`).join('') +
    '</div>';
  $('icons-out').className = 'icons-wrap';
  $('icons-out').innerHTML = grid(H.slice(0, 64)) + grid(H.slice(64, 128));
}

/* ---------- boot ---------- */
async function boot() {
  banner(t('boot.loading'));
  try {
    await FIP1.init();
  } catch (e) {
    S.boot = 'fail';
    return banner(t('boot.fail', e.message), 'bad');
  }
  S.boot = 'ok';
  banner(t('boot.ok'), 'ok');

  const saved = sessionStorage.getItem('fip1.identity');
  if (saved) {
    try { setIdentity(FIP1.identityFromEntropy(unhex(saved))); }
    catch { sessionStorage.removeItem('fip1.identity'); renderIdentity(); }
  }
  loadStore();
  addMetaRow('NM', 'Alice');
  addMetaRow('UR', 'https://example.com/final-identity-plan');

  const y = new Date().getFullYear();
  $('inp-nb').value = `${y}-01-01`;
  $('inp-na').value = `${y + 1}-01-01`;
  renderDataSource();
}

/* ---------- wiring: language ---------- */
$('lang-zh').onclick = () => setLang('zh');
$('lang-en').onclick = () => setLang('en');

/* ---------- wiring: identity ---------- */
$('btn-create').onclick = () => busy($('btn-create'), '…', async () => setIdentity(FIP1.identityCreate()));
$('btn-show-phrase').onclick = () => {
  if (!S.identity) return show('identity-out', t('err.needIdentity'), 'bad');
  show('identity-out', t('id.phraseOut', FIP1.exportPhrase(S.identity).join(' ')));
};
$('btn-show-entropy').onclick = () => {
  if (!S.identity) return show('identity-out', t('err.needIdentity'), 'bad');
  show('identity-out', t('id.kOut', hex(FIP1.exportEntropy(S.identity))));
};
$('btn-forget').onclick = () => {
  if (S.identity) FIP1.destroyIdentity(S.identity);
  S.identity = 0;
  sessionStorage.removeItem('fip1.identity');
  renderIdentity();
};
$('btn-import-phrase').onclick = () => {
  try { setIdentity(FIP1.identityFromPhrase($('inp-phrase').value.trim().split(/\s+/).filter(Boolean))); }
  catch (e) { show('identity-out', e.message, 'bad'); }
};
$('btn-import-entropy').onclick = () => {
  try { setIdentity(FIP1.identityFromEntropy(unhex($('inp-entropy').value))); }
  catch (e) { show('identity-out', e.message, 'bad'); }
};

/* ---------- wiring: certificate ---------- */
$('btn-add-meta').onclick = () => addMetaRow();
$('btn-create-cert').onclick = () => busy($('btn-create-cert'), '…', async () => {
  try {
    if (!S.identity) throw new Error(t('err.needIdentity'));
    const nb = Math.floor(new Date($('inp-nb').value + 'T00:00:00Z').getTime() / 1000);
    const na = Math.floor(new Date($('inp-na').value + 'T00:00:00Z').getTime() / 1000);
    if (!Number.isFinite(nb) || !Number.isFinite(na)) throw new Error(t('err.badDates'));
    if (nb > na) throw new Error(t('err.dateOrder'));
    setCert(FIP1.certCreate(S.identity, nb, na, readMetaRows()));
  } catch (e) { show('cert-out', e.message, 'bad'); }
});
$('btn-import-cert').onclick = () => {
  try {
    const raw = $('inp-import-cert').value.trim();
    const bytes = /^[0-9a-fA-F\s:]+$/.test(raw) && raw.replace(/[\s:]/g, '').length % 2 === 0
      ? unhex(raw) : b32decode(raw);
    setCert(FIP1.certImport(bytes), bytes);
  } catch (e) { show('cert-out', e.message, 'bad'); }
};
$('btn-export-b32').onclick = () => {
  if (!S.certRaw) return show('cert-out', t('err.needCert'), 'bad');
  const b32 = b32encode(S.certRaw);
  show('cert-out', t('cert.b32Out', b32.length, b32));
};
$('btn-download-cert').onclick = () => { if (S.certRaw) download('certificate.bin', S.certRaw); };
$('btn-save-cert').onclick = () => {
  if (!S.certRaw) return show('cert-out', t('err.needCert'), 'bad');
  const info = FIP1.certInfo(S.cert);
  S.certs.push({
    label: new Date(info.notBefore * 1000).toISOString().slice(0, 10),
    b32: b32encode(S.certRaw),
    created: Date.now(),
  });
  saveStore();
};

/* ---------- wiring: signature ---------- */
$('inp-data-file').onchange = async () => {
  const f = $('inp-data-file').files && $('inp-data-file').files[0];
  if (!f) { S.dataFile = null; S.dataName = ''; return renderDataSource(); }
  S.dataFile = new Uint8Array(await f.arrayBuffer());
  S.dataName = f.name;
  renderDataSource();
};
$('btn-clear-file').onclick = () => {
  S.dataFile = null; S.dataName = '';
  $('inp-data-file').value = '';
  renderDataSource();
};
$('btn-sign').onclick = () => busy($('btn-sign'), t('sign.signing'), async () => {
  try {
    if (!S.identity || !S.cert) throw new Error(t('err.needBoth'));
    const pkg = FIP1.signActive(S.identity, S.cert, currentData());
    S.sig = pkg;
    show('sign-out', t('sign.ok', pkg.length, dec(pkg.slice(0, 8)), hex(pkg.slice(8, 24))));
  } catch (e) { show('sign-out', e.message, 'bad'); }
});
$('btn-download-sig').onclick = () => { if (S.sig) download('active-package.bin', S.sig); };
$('btn-verify').onclick = () => busy($('btn-verify'), t('sign.verifying'), async () => {
  try {
    if (!S.cert) throw new Error(t('err.needCert'));
    const r = FIP1.verifyActive(S.cert, currentData(), await readFileInput($('inp-verify-pkg')));
    if (r.status !== 0) throw new Error(t('err.rejected', FIP1.statusName(r.status)));
    show('verify-out', r.valid ? t('sign.valid') : t('sign.invalid'), r.valid ? 'ok' : 'bad');
  } catch (e) { show('verify-out', e.message, 'bad'); }
});

/* ---------- wiring: challenge ---------- */
$('btn-gen-nonce').onclick = () => {
  $('inp-chal-nonce').value = hex(crypto.getRandomValues(new Uint8Array(32)));
};
$('btn-respond').onclick = () => busy($('btn-respond'), t('cha.responding'), async () => {
  try {
    if (!S.identity || !S.cert) throw new Error(t('err.needBoth'));
    const pkg = FIP1.respondChallenge(S.identity, S.cert, unhex($('inp-chal-nonce').value));
    S.chal = pkg;
    show('chal-out', t('cha.ok', pkg.length, dec(pkg.slice(0, 8))));
  } catch (e) { show('chal-out', e.message, 'bad'); }
});
$('btn-download-chal').onclick = () => { if (S.chal) download('challenge-package.bin', S.chal); };
$('btn-verify-chal').onclick = () => busy($('btn-verify-chal'), t('sign.verifying'), async () => {
  try {
    if (!S.cert) throw new Error(t('err.needCert'));
    const r = FIP1.verifyChallenge(S.cert, unhex($('inp-chal-nonce').value), await readFileInput($('inp-verify-chal')));
    if (r.status !== 0) throw new Error(t('err.rejectedNonce', FIP1.statusName(r.status)));
    show('chal-verify-out', r.valid ? t('cha.valid') : t('cha.invalid'), r.valid ? 'ok' : 'bad');
  } catch (e) { show('chal-verify-out', e.message, 'bad'); }
});

/* ---------- wiring: paper ---------- */
$('btn-paper').onclick = async () => {
  const btn = $('btn-paper');
  try {
    if (!S.certRaw) throw new Error(t('err.needCert'));
    if (!FIP1.paperReady()) {
      await busy(btn, t('paper.downloading'), () => FIP1.loadPaper());
    }
    await busy(btn, t('paper.rendering'), async () => {
      const png = await FIP1.renderPaper(S.certRaw, Number($('sel-lang').value));
      const url = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
      $('paper-out').innerHTML = `<img alt="distribution letter" src="${url}">`;
      const a = $('link-paper');
      a.href = url;
      a.classList.remove('hidden');
    });
  } catch (e) { show('paper-out', e.message, 'bad'); }
};

/* ---------- wiring: icons ---------- */
$('btn-icons').onclick = () => {
  try { renderIcons(); } catch (e) { show('icons-out', e.message, 'bad'); }
};

/* ---------- start ---------- */
applyLang();
boot();
