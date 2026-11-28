// 整形済みテキストを HTML に変換する。

export const HTML_DEFAULTS = {
  h2Markers: '■◆',
  h3Markers: '□◇▼',
  ulMarkers: '・•●○',
  bracketHeading: true,
  olDetect: true,
  table: true,
  tableHeader: true,
  br: true,
  linkify: true,
  tel: true,
  blank: false,
  noteClass: 'note',
};

export function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const esc = (s) => s.replace(/[\\^$.*+?()[\]{}|-]/g, '\\$&');

const URL_RE = String.raw`https?:\/\/[^\s<>"'（）「」『』【】、。]+`;
const MAIL_RE = String.raw`[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+`;
const TEL_RE = String.raw`(?<![\d-])0\d{1,4}-\d{1,4}-\d{3,4}(?![\d-])`;

export function inline(text, o) {
  if (!o.linkify && !o.tel) return escapeHtml(text);
  const parts = [];
  if (o.linkify) parts.push(`(${URL_RE})`, `(${MAIL_RE})`); else parts.push('(?!)', '(?!)');
  parts.push(o.tel ? `(${TEL_RE})` : '(?!)');
  const re = new RegExp(parts.join('|'), 'g');
  let out = '';
  let last = 0;
  for (const m of text.matchAll(re)) {
    let [all, url, mail, tel] = m;
    let tail = '';
    if (url) {
      const t = url.match(/[.,;:!?)\]]+$/);
      if (t) { tail = t[0]; url = url.slice(0, -tail.length); }
    }
    out += escapeHtml(text.slice(last, m.index));
    if (url) {
      const ext = o.blank ? ' target="_blank" rel="noopener"' : '';
      out += `<a href="${escapeHtml(url)}"${ext}>${escapeHtml(url)}</a>${escapeHtml(tail)}`;
    } else if (mail) {
      out += `<a href="mailto:${escapeHtml(mail)}">${escapeHtml(mail)}</a>`;
    } else if (tel) {
      out += `<a href="tel:${tel.replace(/-/g, '')}">${tel}</a>`;
    }
    last = m.index + all.length;
  }
  return out + escapeHtml(text.slice(last));
}

function classify(line, o) {
  let m;
  if ((m = line.match(/^(#{1,6})\s+(.+)$/))) return { type: 'h', level: m[1].length, text: m[2] };
  if (o.h2Markers && (m = line.match(new RegExp(`^[${esc(o.h2Markers)}]\\s*(.+)$`, 'u')))) return { type: 'h', level: 2, text: m[1] };
  if (o.h3Markers && (m = line.match(new RegExp(`^[${esc(o.h3Markers)}]\\s*(.+)$`, 'u')))) return { type: 'h', level: 3, text: m[1] };
  if (o.bracketHeading && (m = line.match(/^【([^【】]+)】$/))) return { type: 'h', level: 2, text: m[1] };
  if (o.ulMarkers && (m = line.match(new RegExp(`^(?:([${esc(o.ulMarkers)}])(?!\\1)\\s*|[-*+]\\s+)(.+)$`, 'u')))) return { type: 'ul', text: m[2] };
  if (o.olDetect) {
    if ((m = line.match(/^(\d{1,3})[.)．）](?![\d.])\s*(.+)$/))) return { type: 'ol', n: +m[1], text: m[2] };
    if ((m = line.match(/^[（(](\d{1,3})[)）]\s*(.+)$/))) return { type: 'ol', n: +m[1], text: m[2] };
    if ((m = line.match(/^([①-⑳])\s*(.+)$/))) return { type: 'ol', n: m[1].codePointAt(0) - 0x245F, text: m[2] };
  }
  if (o.noteClass && /^※/.test(line)) return { type: 'note', text: line };
  return { type: 'p', text: line };
}

// Word から貼り付けた箇条書きは「•<タブ>項目」になるので、表として扱わない
const LIST_TAB = /^(?:[・•●○◦▪■□◆◇\-*]|\d{1,3}[.)．）]|[（(]\d{1,3}[)）])\t/;
const isTableLine = (line) => line.includes('\t') && !LIST_TAB.test(line);

export function toHtml(text, options = {}) {
  const o = { ...HTML_DEFAULTS, ...options };
  const lines = text.split('\n');
  const out = [];
  let i = 0;
  const il = (s) => inline(s, o);

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    if (o.table && isTableLine(lines[i])) {
      const rows = [];
      while (i < lines.length && isTableLine(lines[i])) rows.push(lines[i++].split('\t').map((c) => c.trim()));
      const cols = Math.max(...rows.map((r) => r.length));
      const cell = (tag, c) => `      <${tag}>${il(c)}</${tag}>`;
      const row = (r, tag) => ['    <tr>', ...Array.from({ length: cols }, (_, k) => cell(tag, r[k] ?? '')), '    </tr>'].join('\n');
      const html = ['<table>'];
      let body = rows;
      if (o.tableHeader) {
        html.push('  <thead>', row(rows[0], 'th'), '  </thead>');
        body = rows.slice(1);
      }
      if (body.length) html.push('  <tbody>', ...body.map((r) => row(r, 'td')), '  </tbody>');
      html.push('</table>');
      out.push(html.join('\n'));
      continue;
    }

    const c = classify(line, o);
    if (c.type === 'h') {
      out.push(`<h${c.level}>${il(c.text)}</h${c.level}>`);
      i++;
    } else if (c.type === 'ul' || c.type === 'ol') {
      const items = [];
      const start = c.n;
      while (i < lines.length && lines[i].trim()) {
        const d = classify(lines[i], o);
        if (d.type !== c.type) break;
        items.push(d.text);
        i++;
      }
      const tag = c.type;
      const attr = tag === 'ol' && start && start !== 1 ? ` start="${start}"` : '';
      out.push([`<${tag}${attr}>`, ...items.map((t) => `  <li>${il(t)}</li>`), `</${tag}>`].join('\n'));
    } else if (c.type === 'note') {
      out.push(`<p class="${escapeHtml(o.noteClass)}">${il(c.text)}</p>`);
      i++;
    } else {
      const para = [];
      while (i < lines.length && lines[i].trim() && !(o.table && isTableLine(lines[i]))) {
        if (para.length && classify(lines[i], o).type !== 'p') break;
        para.push(lines[i]);
        i++;
      }
      const joined = o.br ? para.map(il).join('<br>\n') : il(para.join(''));
      out.push(`<p>${joined}</p>`);
    }
  }
  return out.join('\n\n') + (out.length ? '\n' : '');
}
