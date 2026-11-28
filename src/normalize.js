// 原稿テキストの整形ルール。DOM に依存しない。

export const JA = '\\u3040-\\u30FF\\u3400-\\u9FFF\\uF900-\\uFAFF\\u3005\\u3006\\u303B';
const reJa = new RegExp(`[${JA}]`);

function replaceCount(text, re, fn) {
  let count = 0;
  const out = text.replace(re, (...args) => {
    const rep = typeof fn === 'function' ? fn(...args) : fn;
    if (rep !== args[0]) count++;
    return rep;
  });
  return { text: out, count };
}

// 半角カナ → 全角カナ
const HALF_KANA = 'ｦｧｨｩｪｫｬｭｮｯｰｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ';
const FULL_KANA = 'ヲァィゥェォャュョッーアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン';
const HALF_PUNCT = { '｡': '。', '｢': '「', '｣': '」', '､': '、', '･': '・', 'ﾞ': '゙', 'ﾟ': '゚' };

function halfKanaRun(run) {
  let s = '';
  for (const ch of run) {
    const i = HALF_KANA.indexOf(ch);
    s += i >= 0 ? FULL_KANA[i] : (HALF_PUNCT[ch] ?? ch);
  }
  return s.normalize('NFC').replace(/゙/g, '゛').replace(/゚/g, '゜');
}

// 機種依存文字（環境依存文字）の置き換え表
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const IZON_MAP = {
  '㈱': '（株）', '㈲': '（有）', '㈹': '（代）', '㍿': '株式会社', '℡': 'TEL', '№': 'No.',
  '㎡': 'm²', '㎥': 'm³', '㎏': 'kg', '㎎': 'mg', '㎝': 'cm', '㎜': 'mm', '㎞': 'km', '㏄': 'cc',
  '㍉': 'ミリ', '㌢': 'センチ', '㌔': 'キロ', '㍍': 'メートル', '㌘': 'グラム', '㌧': 'トン',
  '㌫': 'パーセント', '㍑': 'リットル', '㌦': 'ドル', '㌣': 'セント', '㌻': 'ページ',
  '㋿': '令和', '㍻': '平成', '㍼': '昭和', '㍽': '大正', '㍾': '明治',
};
ROMAN.forEach((r, i) => {
  IZON_MAP[String.fromCharCode(0x2160 + i)] = r;
  IZON_MAP[String.fromCharCode(0x2170 + i)] = r.toLowerCase();
});

function circledToParen(ch) {
  const c = ch.codePointAt(0);
  let n;
  if (c >= 0x2460 && c <= 0x2473) n = c - 0x2460 + 1;
  else if (c >= 0x3251 && c <= 0x325F) n = c - 0x3251 + 21;
  else if (c >= 0x32B1 && c <= 0x32BF) n = c - 0x32B1 + 36;
  return n ? `(${n})` : ch;
}

export const RULES = [
  {
    id: 'hankakuKana',
    label: '半角カナを全角に',
    note: 'ｶﾞｲﾄﾞ → ガイド。半角の「｡｢｣､」も全角にします。',
    default: true,
    run: (t) => replaceCount(t, /[｡-ﾟ]+/g, (m) => halfKanaRun(m)),
  },
  {
    id: 'zenkakuAlnum',
    label: '全角英数字を半角に',
    note: 'ＡＢＣ１２３ → ABC123。＠％＆／などの記号と、数字の間の．：－も半角にします。',
    default: true,
    run: (t) => {
      let n = 0;
      let r = replaceCount(t, /[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
      n += r.count;
      r = replaceCount(r.text, /[＠＃＄％＆＊＋＝＿／＾｜]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
      n += r.count;
      r = replaceCount(r.text, /(?<=[0-9A-Za-z])[．，：－](?=[0-9A-Za-z])/g, (c) => ({ '．': '.', '，': ',', '：': ':', '－': '-' })[c]);
      n += r.count;
      r = replaceCount(r.text, /(?<=[!-~])　(?=[!-~])/g, ' ');
      n += r.count;
      return { text: r.text, count: n };
    },
  },
  {
    id: 'dashes',
    label: '数字の間の横線をハイフンに',
    note: '03ー1234－5678 のように長音やダッシュで書かれた電話番号・郵便番号を直します。',
    default: true,
    run: (t) => replaceCount(t, /(?<=\d)[‐‑‒–—―−ーｰ－](?=\d)/g, '-'),
  },
  {
    id: 'waveDash',
    label: '波ダッシュを統一',
    note: '「〜」（U+301C）と「～」（U+FF5E）が混ざっていると、検索や置換で拾えません。',
    default: '〜',
    choices: [
      { value: '〜', label: '〜 に統一' },
      { value: '～', label: '～ に統一' },
      { value: '', label: 'しない' },
    ],
    run: (t, v) => {
      if (!v) return { text: t, count: 0 };
      return replaceCount(t, v === '〜' ? /～/g : /〜/g, v);
    },
  },
  {
    id: 'punctuation',
    label: '「，．」を「、。」に',
    note: '和文の後ろにあるものだけを置き換えます。1,000 や 3.14 はそのままです。',
    default: true,
    run: (t) => {
      const re = new RegExp(`(?<=[${JA}」』）\\)])[，．,.](?![0-9A-Za-z])`, 'g');
      return replaceCount(t, re, (c) => (c === '，' || c === ',' ? '、' : '。'));
    },
  },
  {
    id: 'brackets',
    label: '和文を囲む半角括弧を全角に',
    note: '(東京都) → （東京都）。中身が英数字だけの括弧はそのままです。',
    default: true,
    run: (t) => replaceCount(t, /\(([^()\n]*)\)/g, (m, inner) => (reJa.test(inner) ? `（${inner}）` : m)),
  },
  {
    id: 'izon',
    label: '機種依存文字を置き換え',
    note: '㈱ → （株）、㎡ → m²、Ⅲ → III、㋿ → 令和 など。読み上げや検索で困らない形にします。',
    default: true,
    run: (t) => replaceCount(t, new RegExp(`[${Object.keys(IZON_MAP).join('')}]`, 'g'), (c) => IZON_MAP[c]),
  },
  {
    id: 'circled',
    label: '丸数字を (1) の形に',
    note: '①〜㊿ を (1)〜(50) にします。行頭の丸数字は番号付きリストとして扱われます。',
    default: false,
    run: (t) => replaceCount(t, /[①-⑳㉑-㉟㊱-㊿]/g, circledToParen),
  },
  {
    id: 'spaces',
    label: '行頭・行末の空白を削除',
    note: '字下げの全角スペースと、行末に残ったスペースを消します。連続した半角スペースは1つにします。',
    default: true,
    run: (t) => {
      let n = 0;
      const lines = t.split('\n').map((line) => {
        let s = line.replace(/^[ 　]+/, '').replace(/[ 　]+$/, '');
        s = s.replace(/(?<=\S) {2,}(?=\S)/g, ' ');
        if (s !== line) n++;
        return s;
      });
      return { text: lines.join('\n'), count: n };
    },
  },
  {
    id: 'wabunSpace',
    label: '和文と英数字の間のスペースを削除',
    note: 'CSS の text-autospace や字詰めで間隔を取る場合に。「iPhone 17 を」→「iPhone 17を」',
    default: false,
    run: (t) => {
      const re = new RegExp(`(?<=[${JA}、。」』）])[ \\u3000]+(?=[0-9A-Za-z])|(?<=[0-9A-Za-z%])[ \\u3000]+(?=[${JA}「『（])`, 'g');
      return replaceCount(t, re, '');
    },
  },
  {
    id: 'blankLines',
    label: '空行を1行にまとめる',
    note: '2行以上続く空行を1行にし、先頭と末尾の空行を消します。',
    default: true,
    run: (t) => {
      let r = replaceCount(t, /\n{3,}/g, '\n\n');
      const trimmed = r.text.replace(/^\n+/, '').replace(/\n+$/, '');
      return { text: trimmed, count: r.count + (trimmed !== r.text ? 1 : 0) };
    },
  },
];

export function defaultOptions() {
  const o = {};
  for (const r of RULES) o[r.id] = r.default;
  return o;
}

export function normalize(input, options = {}) {
  const opts = { ...defaultOptions(), ...options };
  let text = input.replace(/\r\n?/g, '\n').replace(/ /g, ' ').replace(/[​﻿]/g, '');
  const stats = [];
  for (const rule of RULES) {
    const v = opts[rule.id];
    if (!v) continue;
    const r = rule.run(text, v);
    text = r.text;
    if (r.count) stats.push({ id: rule.id, label: rule.label, count: r.count });
  }
  return { text, stats };
}
