// 公開前に人の目で確認したい箇所を拾う。自動では直さない。

import { JA } from './normalize.js';

const CHECKS = [
  {
    id: 'placeholder',
    label: '仮の文言',
    note: '原稿の差し替え漏れの可能性があります。',
    re: /〇〇|○○|●●|××|△△|□□|(?<![A-Za-z])X{2,}(?![A-Za-z])|(?<![A-Za-z])x{3,}(?![A-Za-z])|ダミー|[（(]仮[）)]|TBD|TODO|要確認|lorem ipsum/gi,
  },
  {
    id: 'izon',
    label: '環境依存文字',
    note: 'フォントで字形がそろわない、読み上げで意図どおりに読まれないことがあります。',
    re: /[Ⅰ-ⅿ①-⓿❶-➓㈀-㏿№℡]/g,
  },
  {
    id: 'halfKana',
    label: '半角カナ',
    note: '',
    re: /[｡-ﾟ]+/g,
  },
  {
    id: 'fullAlnum',
    label: '全角英数字',
    note: '',
    re: /[Ａ-Ｚａ-ｚ０-９]+/g,
  },
  {
    id: 'doublePunct',
    label: '句読点の重複',
    note: '',
    re: /([、。])\1+|、。|。、/g,
  },
  {
    id: 'halfMark',
    label: '和文中の半角！？',
    note: '和文の直後の半角「!」「?」は、全角にそろえることが多い記号です。',
    re: new RegExp(`(?<=[${JA}])[!?]`, 'g'),
  },
  {
    id: 'zenkakuSpace',
    label: '文中の全角スペース',
    note: '氏名の区切りなど意図したものなら問題ありません。レイアウト目的なら CSS で調整します。',
    re: /(?<=\S)　+(?=\S)/g,
  },
];

const PAIRS = [['「', '」'], ['『', '』'], ['（', '）'], ['【', '】'], ['(', ')']];

export function lint(text) {
  const lines = text.split('\n');
  const results = [];
  for (const c of CHECKS) {
    const hits = [];
    lines.forEach((line, i) => {
      for (const m of line.matchAll(c.re)) hits.push({ line: i + 1, text: m[0] });
    });
    if (hits.length) results.push({ id: c.id, label: c.label, note: c.note, hits });
  }
  // 括弧の対応（行単位で開きと閉じの数を比べる。複数行にまたがる括弧は全体でも見る）
  const unbalanced = [];
  for (const [o, cl] of PAIRS) {
    const total = [...text].reduce((n, ch) => n + (ch === o ? 1 : ch === cl ? -1 : 0), 0);
    if (total === 0) continue;
    lines.forEach((line, i) => {
      const d = [...line].reduce((n, ch) => n + (ch === o ? 1 : ch === cl ? -1 : 0), 0);
      if (d !== 0) unbalanced.push({ line: i + 1, text: d > 0 ? `${o} が閉じていない` : `${cl} に対応する ${o} がない` });
    });
  }
  if (unbalanced.length) results.push({ id: 'brackets', label: '括弧の対応', note: '', hits: unbalanced });
  return results;
}
