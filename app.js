import { RULES, defaultOptions, normalize } from './src/normalize.js';
import { GROUPS, detectVariants, applyUnify } from './src/variants.js';
import { lint } from './src/lint.js';
import { toHtml, escapeHtml, HTML_DEFAULTS } from './src/to-html.js';
import { diffLines } from './src/diff.js';
import { hasStructure, htmlToText } from './src/from-html.js';

const STORE_KEY = 'nagashikomi:v1';
const $ = (id) => document.getElementById(id);

const SAMPLE = `　■会社案内

　株式会社サンプル工務店は、１９８８年の創業以来、
地域の住まいづくりに携わってきました．
新築からﾘﾌｫｰﾑまで、お客様一人一人のご要望に合わせてご提案致します。
完成後の点検やメンテナンスも、お気軽にご相談ください。

□対応エリア
・東京都（２３区、多摩地域）
・神奈川県(川崎市・横浜市)
・埼玉県南部

□営業時間
9:00～18:00（水曜定休）
※年末年始は休業させて頂きます。

■施工事例
延床面積　120㎡の二世帯住宅（第Ⅱ期工事）を、約６か月で施工しました。
詳細はhttps://example.com/works をご覧下さい。

■会社概要
項目	内容
所在地	東京都〇〇区〇〇1-2-3
電話番号	03ー1234ー5678
設立	1988年4月



■お問合せ
お見積もりのご相談は、お問い合わせフォームまたはお電話でお気軽にどうぞ!
ご来社の際は、事前にご連絡いただけますと幸いです。
info@example.com
`;

const HTML_KEYS = ['h2Markers', 'h3Markers', 'ulMarkers', 'bracketHeading', 'olDetect', 'br', 'table', 'tableHeader', 'linkify', 'blank', 'tel', 'noteClass'];

function defaults() {
  return { rules: defaultOptions(), html: { ...HTML_DEFAULTS }, noteOn: true, unify: {}, tab: 'text' };
}

function load() {
  const d = defaults();
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (!s) return d;
    return {
      rules: { ...d.rules, ...s.rules },
      html: { ...d.html, ...s.html },
      noteOn: s.noteOn ?? true,
      unify: s.unify || {},
      tab: ['text', 'html', 'preview'].includes(s.tab) ? s.tab : 'text',
    };
  } catch { return d; }
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* 保存できない環境では何もしない */ }
}

let state = load();
let result = { text: '', html: '' };

// ---------- 設定フォーム ----------
function buildRules() {
  $('rules').innerHTML = RULES.map((r) => {
    if (r.choices) {
      return `<div class="rule rule-select"><label>${r.label}<select name="rule:${r.id}">${r.choices.map((c) => `<option value="${escapeHtml(c.value)}">${c.label}</option>`).join('')}</select></label><p class="hint">${r.note}</p></div>`;
    }
    return `<div class="rule"><label class="check"><input type="checkbox" name="rule:${r.id}">${r.label}</label><p class="hint">${r.note}</p></div>`;
  }).join('');
}

function fillForm() {
  const f = $('settings');
  for (const r of RULES) {
    const el = f.elements[`rule:${r.id}`];
    if (el.type === 'checkbox') el.checked = !!state.rules[r.id];
    else el.value = state.rules[r.id] ?? '';
  }
  for (const k of HTML_KEYS) {
    const el = f.elements[k];
    if (el.type === 'checkbox') el.checked = !!state.html[k];
    else el.value = state.html[k];
  }
  f.elements.noteOn.checked = state.noteOn;
  syncDependents();
}

function syncDependents() {
  const f = $('settings');
  f.elements.tableHeader.disabled = !f.elements.table.checked;
  f.elements.blank.disabled = !f.elements.linkify.checked;
  f.elements.noteClass.disabled = !f.elements.noteOn.checked;
}

function readForm() {
  const f = $('settings');
  for (const r of RULES) {
    const el = f.elements[`rule:${r.id}`];
    state.rules[r.id] = el.type === 'checkbox' ? el.checked : el.value;
  }
  for (const k of HTML_KEYS) {
    const el = f.elements[k];
    state.html[k] = el.type === 'checkbox' ? el.checked : el.value.trim();
  }
  state.noteOn = f.elements.noteOn.checked;
  syncDependents();
}

// ---------- 変換 ----------
function run() {
  const src = $('src').value;
  $('srcMeta').textContent = `${[...src.replace(/\s/g, '')].length.toLocaleString()}字`;

  const norm = normalize(src, state.rules);
  const variants = detectVariants(norm.text);
  const unified = applyUnify(norm.text, state.unify);
  const text = unified.text;
  const htmlOpts = { ...state.html, noteClass: state.noteOn ? (state.html.noteClass || 'note') : '' };
  const html = toHtml(text, htmlOpts);
  result = { text, html };

  renderText(src, text);
  $('outHtml').innerHTML = highlightHtml(html);
  renderPreview(html);
  renderChecks(lint(text), !!src.trim());
  renderVariants(variants);
  renderChanges(norm.stats, unified.count, !!src.trim());
}

function markSpaces(s) {
  return escapeHtml(s).replace(/　/g, '<span class="zs">　</span>').replace(/\t/g, '<span class="tab">\t</span>');
}

function renderText(src, text) {
  const out = $('outText');
  if (!text) { out.innerHTML = '<span class="empty">左に原稿を貼り付けると、ここに整形後のテキストが表示されます。</span>'; return; }
  const rows = src.length + text.length < 400000 ? diffLines(src, text) : text.split('\n').map((s) => [{ t: 'eq', s }]);
  out.innerHTML = rows.map((segs, i) => {
    const body = segs.map((g) => {
      if (g.t === 'eq') return markSpaces(g.s);
      if (g.t === 'del') return `<del title="削除: ${escapeHtml(visible(g.from))}"></del>`;
      return `<mark title="${g.from ? `元: ${escapeHtml(visible(g.from))}` : '追加'}">${markSpaces(g.s)}</mark>`;
    }).join('');
    return `<span class="ln" data-line="${i + 1}">${body}</span>`;
  }).join('\n');
}

const visible = (s) => s.replace(/　/g, '［全角スペース］').replace(/ /g, '［半角スペース］').replace(/\t/g, '［タブ］');

function highlightHtml(html) {
  if (!html) return '<span class="empty">変換結果の HTML がここに表示されます。</span>';
  return escapeHtml(html).replace(/&lt;(\/?)([a-z0-9]+)(.*?)&gt;/g, (m, slash, tag, attrs) =>
    `<span class="tg">&lt;${slash}${tag}</span>${attrs.replace(/([a-z-]+)=(&quot;.*?&quot;)/g, '<span class="at">$1</span>=<span class="av">$2</span>')}<span class="tg">&gt;</span>`);
}

const PREVIEW_CSS = `
body{margin:0;padding:24px 28px 48px;font:16px/1.85 "Noto Sans JP","Hiragino Sans","Yu Gothic",sans-serif;color:#222;background:#fff;max-width:42em}
h2{font-size:1.45em;line-height:1.4;margin:2em 0 .6em;padding-bottom:.3em;border-bottom:2px solid #222}
h2:first-child{margin-top:0}
h3{font-size:1.15em;line-height:1.5;margin:1.6em 0 .4em}
p,ul,ol,table{margin:0 0 1em}
ul,ol{padding-left:1.4em}
.note{font-size:.875em;color:#555}
table{border-collapse:collapse;width:100%}
th,td{border:1px solid #ccc;padding:.5em .75em;text-align:left;vertical-align:top}
th{background:#f4f4f2;font-weight:700}
a{color:#1f4f8f}`;

function renderPreview(html) {
  const cls = state.noteOn ? (state.html.noteClass || 'note') : 'note';
  const css = PREVIEW_CSS.replace('.note{', `.${CSS.escape(cls)}{`);
  $('outPreview').srcdoc = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>${css}</style></head><body>${html || '<p style="color:#888">表示する内容がありません。</p>'}</body></html>`;
}

function renderChecks(checks, hasInput) {
  const el = $('checks');
  if (!hasInput) { el.innerHTML = '<p class="hint">原稿を貼り付けると、仮の文言や括弧の閉じ忘れなど、人の目で確かめたい箇所を挙げます。</p>'; return; }
  if (!checks.length) { el.innerHTML = '<p class="ok">気になる箇所は見つかりませんでした。</p>'; return; }
  el.innerHTML = checks.map((c) => `
    <div class="check-item${c.id === 'placeholder' || c.id === 'brackets' ? ' is-strong' : ''}">
      <p class="check-head"><strong>${c.label}</strong><span class="count">${c.hits.length}件</span></p>
      ${c.note ? `<p class="hint">${c.note}</p>` : ''}
      <ul class="hits">${c.hits.slice(0, 30).map((h) => `<li><button type="button" class="hit" data-line="${h.line}">${h.line}行目</button><span>${escapeHtml(h.text)}</span></li>`).join('')}${c.hits.length > 30 ? `<li class="more">ほか${c.hits.length - 30}件</li>` : ''}</ul>
    </div>`).join('');
}

function renderVariants(variants) {
  const el = $('variants');
  // 統一済みで原文からゆれが消えたグループも、選択を解除できるよう表示し続ける
  const shown = new Map(variants.map((v) => [v.id, v]));
  for (const id of Object.keys(state.unify)) {
    if (!shown.has(id)) {
      const g = GROUPS.find((x) => x.id === id);
      if (g) shown.set(id, { id, name: g.name, recommend: g.recommend, forms: g.forms.map((fm) => ({ label: fm.label, count: null })) });
    }
  }
  const list = [...shown.values()];
  $('variantsTitle').hidden = $('variantsHint').hidden = false;
  if (!list.length) { el.innerHTML = '<p class="hint quiet">見つかりませんでした。</p>'; $('variantsHint').hidden = true; return; }
  const canRecommend = list.some((v) => v.recommend != null && state.unify[v.id] == null);
  el.innerHTML = list.map((v) => {
    const chosen = state.unify[v.id];
    return `<div class="variant" data-group="${v.id}">
      <div class="variant-forms" role="group" aria-label="${v.name}の表記">
        ${v.forms.map((fm, i) => (fm.count === 0 && chosen !== i ? '' : `<button type="button" class="form-btn" data-form="${i}" aria-pressed="${chosen === i}">${escapeHtml(fm.label)}${fm.count ? `<span class="count">${fm.count}</span>` : ''}${v.recommend === i ? '<span class="rec">推奨</span>' : ''}</button>`)).join('')}
        ${chosen != null ? '<button type="button" class="btn-text undo" data-form="">戻す</button>' : ''}
      </div>
    </div>`;
  }).join('') + (canRecommend ? '<p><button type="button" class="btn" id="unifyRec">推奨の表記でそろえる</button><span class="hint inline">推奨は記者ハンドブックと「公用文作成の考え方」に沿ったもの。社内の表記ルールがあれば、そちらを優先してください。</span></p>' : '');
}

function renderChanges(stats, unifyCount, hasInput) {
  const el = $('changes');
  const rows = stats.map((s) => [s.label, s.count]);
  if (unifyCount) rows.push(['表記ゆれの統一', unifyCount]);
  if (!hasInput || !rows.length) { el.innerHTML = `<p class="hint quiet">${hasInput ? 'ありません。' : '—'}</p>`; return; }
  el.innerHTML = `<table class="changes"><tbody>${rows.map(([l, c]) => `<tr><th scope="row">${l}</th><td>${c.toLocaleString()}</td></tr>`).join('')}</tbody></table>`;
}

// ---------- タブとコピー ----------
const TABS = ['text', 'html', 'preview'];
function setTab(name, focus = false) {
  state.tab = name;
  for (const t of TABS) {
    const on = t === name;
    const btn = $(`tab-${t}`);
    btn.setAttribute('aria-selected', on);
    btn.tabIndex = on ? 0 : -1;
    $(`view-${t}`).hidden = !on;
    if (on && focus) btn.focus();
  }
  $('legend').hidden = name !== 'text';
  $('copy').innerHTML = `<span class="copy-what">${name === 'text' ? 'テキスト' : 'HTML'}を</span>コピー`;
  save();
}

async function copy() {
  const value = state.tab === 'text' ? result.text : result.html;
  if (!value) return;
  let ok = false;
  try { await navigator.clipboard.writeText(value); ok = true; } catch {
    const ta = document.createElement('textarea');
    ta.value = value; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
  }
  const c = $('copied');
  c.textContent = ok ? 'コピーしました' : 'コピーできませんでした';
  clearTimeout(copy.t);
  copy.t = setTimeout(() => { c.textContent = ''; }, 1800);
}

function jumpToLine(n) {
  setTab('text');
  const line = $('outText').querySelector(`[data-line="${n}"]`);
  if (!line) return;
  line.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  line.classList.remove('flash');
  void line.offsetWidth;
  line.classList.add('flash');
}

// ---------- イベント ----------
let timer;
function schedule() { clearTimeout(timer); timer = setTimeout(run, 120); }

buildRules();
fillForm();
setTab(state.tab);

$('src').addEventListener('input', schedule);
// Word・Googleドキュメントからの貼り付けは、見出し・リスト・表を記号とタブに置き換えて取り込む
$('src').addEventListener('paste', (e) => {
  const html = e.clipboardData && e.clipboardData.getData('text/html');
  if (!html || !hasStructure(html)) return;
  let text;
  try { text = htmlToText(html, state.html); } catch { return; }
  if (!text) return;
  e.preventDefault();
  const ta = $('src');
  ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
  ta.dispatchEvent(new Event('input'));
});
$('settings').addEventListener('input', () => { readForm(); save(); schedule(); });
$('settings').addEventListener('submit', (e) => e.preventDefault());
$('sample').addEventListener('click', () => { $('src').value = SAMPLE; run(); $('src').focus(); $('src').setSelectionRange(0, 0); $('src').scrollTop = 0; });
$('clear').addEventListener('click', () => { $('src').value = ''; run(); $('src').focus(); });
$('reset').addEventListener('click', () => { const tab = state.tab; state = defaults(); state.tab = tab; fillForm(); save(); run(); });
$('copy').addEventListener('click', copy);

document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[role=tab]');
  if (b) setTab(b.id.slice(4));
});
document.querySelector('.tabs').addEventListener('keydown', (e) => {
  const i = TABS.indexOf(state.tab);
  const map = { ArrowRight: 1, ArrowLeft: -1 };
  if (e.key in map) { e.preventDefault(); setTab(TABS[(i + map[e.key] + TABS.length) % TABS.length], true); }
  else if (e.key === 'Home') { e.preventDefault(); setTab(TABS[0], true); }
  else if (e.key === 'End') { e.preventDefault(); setTab(TABS[TABS.length - 1], true); }
});

$('variants').addEventListener('click', (e) => {
  if (e.target.id === 'unifyRec') {
    for (const g of GROUPS) {
      if (g.recommend != null && state.unify[g.id] == null && $('variants').querySelector(`[data-group="${g.id}"]`)) state.unify[g.id] = g.recommend;
    }
  } else {
    const b = e.target.closest('[data-form]');
    if (!b) return;
    const id = b.closest('[data-group]').dataset.group;
    if (b.dataset.form === '' || state.unify[id] === +b.dataset.form) delete state.unify[id];
    else state.unify[id] = +b.dataset.form;
  }
  save();
  run();
});

$('checks').addEventListener('click', (e) => {
  const b = e.target.closest('.hit');
  if (b) jumpToLine(+b.dataset.line);
});

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'c') { e.preventDefault(); copy(); }
});

run();
