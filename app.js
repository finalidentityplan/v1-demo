'use strict';

/* UI layer for the Final Identity Plan demo. All protocol work happens in
 * fip1.js (wasm-backed); this file only touches the DOM. */

const { C, hex, unhex, b32encode, b32decode, enc, dec } = FIP1;
const ICON_CDN = 'https://cdn.jsdelivr.net/gh/finalidentityplan/v1-shell-icons-spec@6420c9f/icons/';

const S = {
  identity: 0, cert: 0, certRaw: null,
  sig: null, chal: null, certs: [],
};

const $ = (id) => document.getElementById(id);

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
  if (!f) throw new Error('请选择文件');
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
  if (!S.identity) return show('identity-out', '尚未加载身份。');
  const phrase = FIP1.exportPhrase(S.identity);
  show('identity-out',
    `<b>身份就绪</b>  K = <code>${hex(FIP1.exportEntropy(S.identity))}</code>\n` +
    `短语：<code>${phrase[0]}</code> … <code>${phrase[43]}</code>（44 词）`);
}

/* ---------- certificate ---------- */
function setCert(h, raw) {
  if (S.cert) FIP1.destroyCert(S.cert);
  S.cert = h;
  S.certRaw = raw || FIP1.certExport(h);
  renderCert();
}
function renderCert() {
  if (!S.cert) return show('cert-out', '尚未加载证书。');
  const info = FIP1.certInfo(S.cert);
  const meta = FIP1.metadataList(S.cert);
  const fmt = (t) => new Date(t * 1000).toISOString().replace('.000Z', 'Z');
  const rows = meta.map((m) => `${m.prefix}: ${m.value}`).join('\n');
  show('cert-out',
    `<b>证书就绪</b>（${info.rawLen} 字节，metadata ${info.metadataLen} 字节）\n` +
    `H = <code>${hex(info.H).slice(0, 64)}…</code>\n` +
    `有效期 ${fmt(info.notBefore)} → ${fmt(info.notAfter)}\n` +
    `元数据 ${meta.length} 条：\n${rows || '（无）'}\n` +
    `Base32 前 40 字符：<code>${b32encode(S.certRaw).slice(0, 40)}…</code>`);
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
  if (!S.certs.length) { el.innerHTML = '<p class="hint">证书库为空。</p>'; return; }
  el.innerHTML = S.certs.map((c, i) => `
    <div class="cert-item">
      <span class="label">${c.label} · ${c.b32.slice(0, 18)}…</span>
      <span><button data-load="${i}">载入</button>
      <button data-del="${i}" class="danger">删除</button></span>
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
  row.innerHTML = `<input class="prefix" maxlength="2" placeholder="NM" value="${prefix}">
                   <input class="value" placeholder="值" value="${value}">
                   <button class="danger">×</button>`;
  row.querySelector('button').onclick = () => row.remove();
  $('meta-rows').append(row);
}
function readMetaRows() {
  return [...$('meta-rows').querySelectorAll('.meta-row')].map((r) => {
    const prefix = r.querySelector('.prefix').value.trim().toUpperCase();
    const value = r.querySelector('.value').value;
    if (!/^[A-Z]{2}$/.test(prefix)) throw new Error('元数据前缀必须是两个大写字母：' + prefix);
    if (!value.length) throw new Error('元数据 ' + prefix + ' 的值为空');
    return { prefix, value };
  });
}

/* ---------- icons ---------- */
function renderIcons() {
  if (!S.cert) throw new Error('先加载证书');
  const H = FIP1.certInfo(S.cert).H;
  const grid = (bytes) => '<div class="icons-grid">' +
    Array.from(bytes, (b) => `<img loading="lazy" alt="byte ${b}" src="${ICON_CDN}byte_${b}.svg">`).join('') +
    '</div>';
  $('icons-out').className = 'icons-wrap';
  $('icons-out').innerHTML = grid(H.slice(0, 64)) + grid(H.slice(64, 128));
}

/* ---------- boot ---------- */
async function boot() {
  banner('正在加载核心 wasm…');
  try {
    await FIP1.init();
  } catch (e) {
    return banner('核心 wasm 加载失败：' + e.message, 'bad');
  }
  banner('核心协议已加载（16 KB wasm）。纸张模块首次生成时按需下载（约 6 MB）。', 'ok');

  const saved = sessionStorage.getItem('fip1.identity');
  if (saved) {
    try { setIdentity(FIP1.identityFromEntropy(unhex(saved))); }
    catch { sessionStorage.removeItem('fip1.identity'); renderIdentity(); }
  } else {
    renderIdentity();
  }
  loadStore();
  addMetaRow('NM', 'Alice');
  addMetaRow('UR', 'https://example.com/final-identity-plan');

  const y = new Date().getFullYear();
  $('inp-nb').value = `${y}-01-01`;
  $('inp-na').value = `${y + 1}-01-01`;
}

/* ---------- wiring ---------- */
$('btn-create').onclick = () => busy($('btn-create'), '创建中…', async () => setIdentity(FIP1.identityCreate()));
$('btn-show-phrase').onclick = () => {
  if (!S.identity) return show('identity-out', '先创建或导入身份。');
  show('identity-out', `<b>44 词助记词</b>（泄露即等于泄露全部私钥）\n<code>${FIP1.exportPhrase(S.identity).join(' ')}</code>`);
};
$('btn-show-entropy').onclick = () => {
  if (!S.identity) return show('identity-out', '先创建或导入身份。');
  show('identity-out', `<b>根秘密 K</b>（35 字节）\n<code>${hex(FIP1.exportEntropy(S.identity))}</code>`);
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

$('btn-add-meta').onclick = () => addMetaRow();
$('btn-create-cert').onclick = () => busy($('btn-create-cert'), '派生密钥中…', async () => {
  try {
    if (!S.identity) throw new Error('先创建或导入身份');
    const nb = Math.floor(new Date($('inp-nb').value + 'T00:00:00Z').getTime() / 1000);
    const na = Math.floor(new Date($('inp-na').value + 'T00:00:00Z').getTime() / 1000);
    if (!Number.isFinite(nb) || !Number.isFinite(na)) throw new Error('有效期不合法');
    if (nb > na) throw new Error('生效时间晚于过期时间');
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
  if (!S.certRaw) return show('cert-out', '先加载证书。');
  show('cert-out', `<b>证书 Base32</b>（${b32encode(S.certRaw).length} 字符）\n<code>${b32encode(S.certRaw)}</code>`);
};
$('btn-download-cert').onclick = () => { if (S.certRaw) download('certificate.bin', S.certRaw); };
$('btn-save-cert').onclick = () => {
  if (!S.certRaw) return show('cert-out', '先加载证书。');
  const info = FIP1.certInfo(S.cert);
  S.certs.push({
    label: new Date(info.notBefore * 1000).toISOString().slice(0, 10),
    b32: b32encode(S.certRaw),
    created: Date.now(),
  });
  saveStore();
};

$('btn-sign').onclick = () => busy($('btn-sign'), '签名中（十几秒）…', async () => {
  try {
    if (!S.identity || !S.cert) throw new Error('需要身份和证书');
    const pkg = FIP1.signActive(S.identity, S.cert, enc($('inp-data').value));
    S.sig = pkg;
    show('sign-out', `<b>签名成功</b>（${pkg.length} 字节）\n前缀 <code>${dec(pkg.slice(0, 8))}</code>\nH <code>${hex(pkg.slice(8, 24))}…</code>`);
  } catch (e) { show('sign-out', e.message, 'bad'); }
});
$('btn-download-sig').onclick = () => { if (S.sig) download('active-package.bin', S.sig); };
$('btn-verify').onclick = () => busy($('btn-verify'), '验证中…', async () => {
  try {
    if (!S.cert) throw new Error('需要先加载证书');
    const r = FIP1.verifyActive(S.cert, enc($('inp-data').value), await readFileInput($('inp-verify-pkg')));
    if (r.status !== 0) throw new Error('已拒绝：' + FIP1.statusName(r.status) + '（数据与包内的 m 不一致，或证书不匹配）');
    show('verify-out', r.valid ? '签名有效 ✅' : '签名无效 ❌（签名被篡改）', r.valid ? 'ok' : 'bad');
  } catch (e) { show('verify-out', e.message, 'bad'); }
});

$('btn-gen-nonce').onclick = () => {
  $('inp-chal-nonce').value = hex(crypto.getRandomValues(new Uint8Array(32)));
};
$('btn-respond').onclick = () => busy($('btn-respond'), '签名中（十几秒）…', async () => {
  try {
    if (!S.identity || !S.cert) throw new Error('需要身份和证书');
    const pkg = FIP1.respondChallenge(S.identity, S.cert, unhex($('inp-chal-nonce').value));
    S.chal = pkg;
    show('chal-out', `<b>响应已生成</b>（${pkg.length} 字节）\n前缀 <code>${dec(pkg.slice(0, 8))}</code>`);
  } catch (e) { show('chal-out', e.message, 'bad'); }
});
$('btn-download-chal').onclick = () => { if (S.chal) download('challenge-package.bin', S.chal); };
$('btn-verify-chal').onclick = () => busy($('btn-verify-chal'), '验证中…', async () => {
  try {
    if (!S.cert) throw new Error('需要先加载证书');
    const r = FIP1.verifyChallenge(S.cert, unhex($('inp-chal-nonce').value), await readFileInput($('inp-verify-chal')));
    if (r.status !== 0) throw new Error('已拒绝：' + FIP1.statusName(r.status) + '（nonce 与包内不一致，或证书不匹配）');
    show('chal-verify-out', r.valid ? '响应有效 ✅' : '响应无效 ❌（签名被篡改）', r.valid ? 'ok' : 'bad');
  } catch (e) { show('chal-verify-out', e.message, 'bad'); }
});

$('btn-paper').onclick = () => busy($('btn-paper'), '渲染中（约 10 秒）…', async () => {
  try {
    if (!S.certRaw) throw new Error('先创建或载入证书');
    const png = await FIP1.renderPaper(S.certRaw, Number($('sel-lang').value));
    const url = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
    $('paper-out').innerHTML = `<img alt="公钥分发函" src="${url}">`;
    const a = $('link-paper');
    a.href = url; a.classList.remove('hidden');
  } catch (e) { show('paper-out', e.message, 'bad'); }
});

$('btn-icons').onclick = () => {
  try { renderIcons(); } catch (e) { show('icons-out', e.message, 'bad'); }
};

boot();
