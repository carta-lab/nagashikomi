// Word・Googleドキュメント・Webページからの貼り付け（text/html）を、
// 見出しやリストの情報を残したテキストに直す。ブラウザの DOMParser が必要。

const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'BLOCKQUOTE', 'PRE', 'ADDRESS', 'FIGURE', 'FIGCAPTION', 'DD', 'DT']);

export function hasStructure(html) {
  return /<(h[1-6]|li|table)[\s>]|MsoListParagraph/i.test(html);
}

export function htmlToText(html, markers = {}) {
  const h2 = (markers.h2Markers || '■')[0] || '■';
  const h3 = (markers.h3Markers || '□')[0] || '□';
  const ul = (markers.ulMarkers || '・')[0] || '・';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('style, script, meta, link, title, template').forEach((n) => n.remove());
  // Word の箇条書き記号（mso-list:Ignore）は自前の記号に置き換えるので消す
  doc.querySelectorAll('[style*="mso-list:Ignore"], [style*="mso-list: Ignore"]').forEach((n) => n.remove());

  const blocks = [];
  const inlineText = (node) => {
    let s = '';
    for (const c of node.childNodes) {
      if (c.nodeType === 3) s += c.nodeValue.replace(/[\r\n]+/g, ' ');
      else if (c.nodeType !== 1) continue;
      else if (c.tagName === 'BR') s += '\n';
      else if (c.tagName === 'A') {
        const t = inlineText(c);
        const href = c.getAttribute('href') || '';
        s += /^https?:/i.test(href) && !t.includes(href) && t.trim() ? `${t}（${href}）` : t;
      } else s += inlineText(c);
    }
    return s;
  };
  const clean = (s) => s.replace(/[ \t ]+/g, (m) => (m.includes('\t') ? '\t' : ' ')).replace(/ *\n */g, '\n').trim();

  const walk = (node) => {
    for (const el of node.children) {
      const tag = el.tagName;
      if (/^H[1-6]$/.test(tag)) {
        const t = clean(inlineText(el)).replace(/\n/g, ' ');
        if (t) blocks.push((+tag[1] <= 2 ? h2 : h3) + t);
      } else if (tag === 'UL' || tag === 'OL') {
        const items = [...el.children].filter((li) => li.tagName === 'LI');
        const start = +(el.getAttribute('start') || 1);
        blocks.push(items.map((li, i) => {
          const nested = [...li.querySelectorAll(':scope > ul, :scope > ol')];
          nested.forEach((n) => n.remove());
          const t = clean(inlineText(li)).replace(/\n/g, ' ');
          const head = tag === 'OL' ? `${start + i}. ` : ul;
          const sub = nested.map((n) => {
            const tmp = [];
            const save = blocks.length;
            walk({ children: [n] });
            tmp.push(...blocks.splice(save));
            return tmp.join('\n');
          }).join('\n');
          return head + t + (sub ? `\n${sub}` : '');
        }).join('\n'));
      } else if (tag === 'TABLE') {
        const rows = [...el.querySelectorAll('tr')].map((tr) => [...tr.children].filter((c) => /^T[HD]$/.test(c.tagName)).map((c) => clean(inlineText(c)).replace(/\s*\n\s*/g, ' ')).join('\t'));
        if (rows.length) blocks.push(rows.join('\n'));
      } else if (/MsoListParagraph/.test(el.className || '')) {
        const t = clean(inlineText(el)).replace(/\n/g, ' ');
        const prev = blocks.length && el.previousElementSibling && /MsoListParagraph/.test(el.previousElementSibling.className || '');
        if (prev) blocks[blocks.length - 1] += `\n${ul}${t}`;
        else blocks.push(ul + t);
      } else if (BLOCK.has(tag) || tag === 'BODY' || tag === 'MAIN' || tag === 'B' || tag === 'SPAN') {
        // ブロック要素を含むなら中へ、含まなければ段落として扱う
        if ([...el.children].some((c) => BLOCK.has(c.tagName) || /^(H[1-6]|UL|OL|TABLE)$/.test(c.tagName))) walk(el);
        else {
          const t = clean(inlineText(el));
          if (t) blocks.push(t);
        }
      } else if (tag === 'HR') {
        continue;
      } else {
        const t = clean(inlineText(el));
        if (t) blocks.push(t);
      }
    }
  };
  walk(doc.body);
  return blocks.join('\n\n');
}
