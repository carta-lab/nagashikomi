// 表記ゆれの検出と統一。
// recommend は記者ハンドブックや「公用文作成の考え方」（2022年 文化審議会建議）で
// 一般に推される形。社内ルールやブランドで決まることが多いものは null にしている。

const f = (label, re, rep = label) => ({ label, re, rep });

export const GROUPS = [
  { id: 'toiawase', name: 'お問い合わせ', recommend: 0, forms: [
    f('お問い合わせ', /お問い合わせ/g), f('お問合せ', /お問合せ/g), f('お問い合せ', /お問い合せ/g), f('お問合わせ', /お問合わせ/g)] },
  { id: 'kudasai', name: 'ください', recommend: 0, forms: [f('ください', /ください/g), f('下さい', /下さい/g)] },
  { id: 'itadaku', name: 'いただく', recommend: 0, forms: [
    f('いただく', /いただ(?=[かきくけこいっ])/g, 'いただ'), f('頂く', /頂(?=[かきくけこいっ])/g, '頂')] },
  { id: 'itasu', name: 'いたします', recommend: 0, forms: [
    f('いたします', /いたし(?=[まてた])/g, 'いたし'), f('致します', /致し(?=[まてた])/g, '致し')] },
  { id: 'dekiru', name: 'できる', recommend: 0, forms: [
    f('できる', /でき(?=[るまずなたれ])/g, 'でき'), f('出来る', /出来(?=[るまずなたれ])/g, '出来')] },
  { id: 'yoroshiku', name: 'よろしく', recommend: 0, forms: [
    f('よろしく', /よろし(?=[くいけ])/g, 'よろし'), f('宜しく', /宜し(?=[くいけ])/g, '宜し')] },
  { id: 'toiu', name: 'という', recommend: 0, forms: [f('という', /という/g), f('と言う', /と言う/g)] },
  { id: 'oyobi', name: 'および', recommend: 0, forms: [f('および', /および/g), f('及び', /及び/g)] },
  { id: 'matawa', name: 'または', recommend: 0, forms: [f('または', /または/g), f('又は', /又は/g)] },
  { id: 'tadashi', name: 'ただし', recommend: 0, forms: [f('ただし', /ただし(?![いく])/g), f('但し', /但し/g)] },
  { id: 'uchiawase', name: '打ち合わせ', recommend: 0, forms: [
    f('打ち合わせ', /打ち合わせ/g), f('打合せ', /打合せ/g), f('打ち合せ', /打ち合せ/g)] },
  { id: 'hikkoshi', name: '引っ越し', recommend: 0, forms: [
    f('引っ越し', /引っ越し/g), f('引越し', /引越し/g), f('引越', /引越(?!し)/g)] },
  { id: 'moushikomi', name: '申し込み', recommend: null, forms: [
    f('申し込み', /申し込み/g), f('申込み', /申込み/g), f('申込', /申込(?![みむま])/g)] },
  { id: 'minasama', name: '皆さま', recommend: null, forms: [f('皆さま', /皆さま/g), f('皆様', /皆様/g), f('みなさま', /みなさま/g)] },
  { id: 'okyakusama', name: 'お客さま', recommend: null, forms: [f('お客さま', /お客さま/g), f('お客様', /お客様/g)] },
  { id: 'web', name: 'Web', recommend: null, forms: [
    f('Web', /(?<![\w./@-])Web(?![\w.-])/g), f('WEB', /(?<![\w./@-])WEB(?![\w.-])/g),
    f('web', /(?<![\w./@-])web(?![\w.-])/g), f('ウェブ', /ウェブ/g), f('ウエブ', /ウエブ/g)] },
  { id: 'server', name: 'サーバー', recommend: null, forms: [f('サーバー', /サーバー/g), f('サーバ', /サーバ(?!ー)/g)] },
  { id: 'user', name: 'ユーザー', recommend: null, forms: [f('ユーザー', /ユーザー/g), f('ユーザ', /ユーザ(?!ー)/g)] },
  { id: 'browser', name: 'ブラウザー', recommend: null, forms: [f('ブラウザー', /ブラウザー/g), f('ブラウザ', /ブラウザ(?!ー)/g)] },
  { id: 'computer', name: 'コンピューター', recommend: null, forms: [f('コンピューター', /コンピューター/g), f('コンピュータ', /コンピュータ(?!ー)/g)] },
  { id: 'wakaru', name: 'わかる', recommend: null, forms: [
    f('わかる', /わか(?=[らりるれろっ])/g, 'わか'), f('分かる', /分か(?=[らりるれろっ])/g, '分か'), f('解る', /解(?=[らりるれろっ])/g, '解')] },
  { id: 'subete', name: 'すべて', recommend: null, forms: [f('すべて', /すべて/g), f('全て', /全て/g)] },
  { id: 'samazama', name: 'さまざま', recommend: null, forms: [f('さまざま', /さまざま/g), f('様々', /様々/g)] },
  { id: 'kodomo', name: '子ども', recommend: null, forms: [f('子ども', /子ども/g), f('子供', /子供/g), f('こども', /こども/g)] },
  { id: 'hitori', name: '一人ひとり', recommend: null, forms: [
    f('一人ひとり', /一人ひとり/g), f('一人一人', /一人一人/g), f('ひとりひとり', /ひとりひとり/g)] },
];

const count = (text, re) => (text.match(re) || []).length;

// 2つ以上の表記が混ざっているグループだけを返す
export function detectVariants(text) {
  const found = [];
  for (const g of GROUPS) {
    const counts = g.forms.map((fm) => count(text, fm.re));
    if (counts.filter((c) => c > 0).length >= 2) {
      found.push({ id: g.id, name: g.name, recommend: g.recommend, forms: g.forms.map((fm, i) => ({ label: fm.label, count: counts[i] })) });
    }
  }
  return found;
}

// unify: { groupId: formIndex }
export function applyUnify(text, unify = {}) {
  let out = text;
  let total = 0;
  for (const g of GROUPS) {
    const idx = unify[g.id];
    if (idx == null || !g.forms[idx]) continue;
    const target = g.forms[idx];
    g.forms.forEach((fm, i) => {
      if (i === idx) return;
      out = out.replace(fm.re, () => { total++; return target.rep; });
    });
  }
  return { text: out, count: total };
}
