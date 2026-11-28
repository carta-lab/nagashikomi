import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from '../src/normalize.js';
import { detectVariants, applyUnify } from '../src/variants.js';
import { lint } from '../src/lint.js';
import { toHtml, inline, HTML_DEFAULTS } from '../src/to-html.js';
import { diffSeq, diffLines } from '../src/diff.js';

const n = (s, o) => normalize(s, o).text;

test('半角カナ（濁点・半濁点・句読点）', () => {
  assert.equal(n('ｶﾞｲﾄﾞﾌﾞｯｸ｡ﾊﾟﾝ･ｳﾞｧ'), 'ガイドブック。パン・ヴァ');
});
test('全角英数字と数字間の記号', () => {
  assert.equal(n('ＴＥＬ：０３－１２３４－５６７８'), 'TEL:03-1234-5678');
  assert.equal(n('価格は１，０００円、率は３．５％'), '価格は1,000円、率は3.5%');
  assert.equal(n('Ｈｅｌｌｏ　Ｗｏｒｌｄ'), 'Hello World');
});
test('長音で書かれた電話番号', () => {
  assert.equal(n('03ー1234ー5678／〒100−0001'), '03-1234-5678/〒100-0001');
  assert.equal(n('コーヒー'), 'コーヒー');
});
test('波ダッシュ', () => {
  assert.equal(n('10:00～18:00、月〜金'), '10:00〜18:00、月〜金');
  assert.equal(n('10:00〜18:00', { waveDash: '～' }), '10:00～18:00');
  assert.equal(n('a～b〜c', { waveDash: '' }), 'a～b〜c');
});
test('句読点', () => {
  assert.equal(n('本日は，晴天です．'), '本日は、晴天です。');
  assert.equal(n('version 1.2.3 と 1,000'), 'version 1.2.3 と 1,000');
});
test('括弧', () => {
  assert.equal(n('会場(東京都)と(2025)'), '会場（東京都）と(2025)');
});
test('機種依存文字', () => {
  assert.equal(n('㈱サンプル 50㎡ 第Ⅲ期 ㋿7年'), '（株）サンプル 50m² 第III期 令和7年');
  assert.equal(n('①準備'), '①準備');
  assert.equal(n('①準備', { circled: true }), '(1)準備');
});
test('空白と空行', () => {
  assert.equal(n('\n\n　字下げ  した  行　 \n\n\n\n次'), '字下げ した 行\n\n次');
  assert.equal(n('iPhone 17 を買う', { wabunSpace: true }), 'iPhone 17を買う');
  assert.equal(n('a\tb\tc'), 'a\tb\tc');
});
test('変更件数を返す', () => {
  const r = normalize('ＡＢ ｶﾅ');
  assert.deepEqual(r.stats.map((s) => [s.id, s.count]), [['hankakuKana', 1], ['zenkakuAlnum', 2]]);
});

test('表記ゆれの検出と統一', () => {
  const t = 'お問い合わせはこちら。お問合せフォーム。ご確認下さい。ご覧ください。頂きます。';
  const v = detectVariants(t);
  assert.deepEqual(v.map((g) => g.id), ['toiawase', 'kudasai']);
  const u = applyUnify(t, { toiawase: 0, kudasai: 0 });
  assert.equal(u.text, 'お問い合わせはこちら。お問い合わせフォーム。ご確認ください。ご覧ください。頂きます。');
  assert.equal(u.count, 2);
  assert.equal(applyUnify('出来ます。できない。出来事', { dekiru: 0 }).text, 'できます。できない。出来事');
  assert.equal(detectVariants('https://web.example.com のWebサイト').length, 0);
  assert.equal(detectVariants('ただしい ただし 但し')[0].forms[0].count, 1);
});

test('チェック', () => {
  const r = lint('〇〇様へ\n「閉じてない\n価格はXXX円、XXLサイズ\n①\n本当!');
  const by = Object.fromEntries(r.map((x) => [x.id, x.hits]));
  assert.deepEqual(by.placeholder.map((h) => h.text), ['〇〇', 'XXX']);
  assert.equal(by.brackets[0].line, 2);
  assert.equal(by.izon[0].text, '①');
  assert.equal(by.halfMark[0].line, 5);
});

test('HTML: 見出し・リスト・注記・段落', () => {
  const html = toHtml('■会社概要\n当社は\n2020年に設立。\n\n・設計\n・施工\n※税込み\n1. 準備\n2. 実施\n\n【採用情報】\n□募集要項\n○○様');
  assert.equal(html, [
    '<h2>会社概要</h2>',
    '<p>当社は<br>\n2020年に設立。</p>',
    '<ul>\n  <li>設計</li>\n  <li>施工</li>\n</ul>',
    '<p class="note">※税込み</p>',
    '<ol>\n  <li>準備</li>\n  <li>実施</li>\n</ol>',
    '<h2>採用情報</h2>',
    '<h3>募集要項</h3>',
    '<p>○○様</p>',
  ].join('\n\n') + '\n');
});
test('HTML: 段落内で改行を<br>にしない設定', () => {
  assert.equal(toHtml('一行目\n二行目', { br: false }), '<p>一行目二行目</p>\n');
});
test('HTML: 日付は番号付きリストにしない／開始番号', () => {
  assert.equal(toHtml('2025.4.1 開催'), '<p>2025.4.1 開催</p>\n');
  assert.match(toHtml('3. 三\n4. 四'), /<ol start="3">/);
});
test('HTML: タブ区切りは表に', () => {
  const html = toHtml('項目\t内容\n所在地\t東京都\n電話\t03-1234-5678');
  assert.match(html, /<thead>\n    <tr>\n      <th>項目<\/th>/);
  assert.match(html, /<td><a href="tel:0312345678">03-1234-5678<\/a><\/td>/);
});
test('HTML: エスケープとリンク', () => {
  const o = HTML_DEFAULTS;
  assert.equal(inline('<b>&', o), '&lt;b&gt;&amp;');
  assert.equal(inline('詳細はhttps://example.com/a?b=1&c=2。', o), '詳細は<a href="https://example.com/a?b=1&amp;c=2">https://example.com/a?b=1&amp;c=2</a>。');
  assert.equal(inline('info@example.co.jp まで', o), '<a href="mailto:info@example.co.jp">info@example.co.jp</a> まで');
  assert.equal(inline('(https://example.com).', o), '(<a href="https://example.com">https://example.com</a>).');
  assert.match(inline('https://a.jp', { ...o, blank: true }), /target="_blank" rel="noopener"/);
  assert.equal(inline('2025-04-01', o), '2025-04-01');
});

test('差分', () => {
  assert.deepEqual(diffSeq([...'abc'], [...'abd']).map((x) => x.join('')), ['=a', '=b', '-c', '+d']);
  const rows = diffLines('ＡＢ\n\n\n\nそのまま', 'AB\n\nそのまま');
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], [{ t: 'chg', s: 'AB', from: 'ＡＢ' }]);
  assert.deepEqual(rows[2], [{ t: 'eq', s: 'そのまま' }]);
  const r = diffLines('　字下げ', '字下げ');
  assert.deepEqual(r[0], [{ t: 'del', s: '', from: '　' }, { t: 'eq', s: '字下げ' }]);
});

test('HTML: Word の箇条書き（記号＋タブ）は表にしない', () => {
  assert.equal(toHtml('•\t設計\n•\t施工'), '<ul>\n  <li>設計</li>\n  <li>施工</li>\n</ul>\n');
  assert.equal(toHtml('1.\t準備\n2.\t実施'), '<ol>\n  <li>準備</li>\n  <li>実施</li>\n</ol>\n');
});
