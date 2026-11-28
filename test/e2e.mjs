// ブラウザでの動作確認。python3 -m http.server などで配信してから実行する。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:8766/';
let failed = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE, { waitUntil: 'networkidle' });

await p.fill('#src', '　■見出し\nＡＢＣ　ｶﾅ\n・一\n・二');
await p.waitForTimeout(250);
ok((await p.textContent('#outText')).includes('■見出し\nABC\u3000カナ'), '整形後テキスト');
ok(await p.locator('#outText mark').count() >= 2, '変更箇所を強調');
await p.click('#tab-html');
const html = await p.textContent('#outHtml');
ok(html.includes('<h2>見出し</h2>') && html.includes('<li>一</li>'), 'HTML変換');
await p.click('#copy');
ok((await p.evaluate(() => navigator.clipboard.readText())).startsWith('<h2>見出し</h2>'), 'HTMLをコピー');
await p.click('#tab-preview');
await p.waitForTimeout(200);
ok(await p.frameLocator('#outPreview').locator('h2').textContent() === '見出し', '表示確認');

// 設定変更が反映され、再読み込み後も残る
await p.uncheck('input[name="rule:zenkakuAlnum"]');
await p.click('#tab-text');
await p.waitForTimeout(250);
ok((await p.textContent('#outText')).includes('ＡＢＣ'), 'ルールを無効化');
await p.reload({ waitUntil: 'networkidle' });
ok(!(await p.isChecked('input[name="rule:zenkakuAlnum"]')), '設定を保存');
ok((await p.inputValue('#src')) === '', '原稿は保存しない');
await p.click('#reset');
ok(await p.isChecked('input[name="rule:zenkakuAlnum"]'), '初期設定に戻す');

// 表記ゆれ・チェック
await p.fill('#src', 'お問い合わせ\nお問合せ\nご確認下さい\nご覧ください\n〇〇様');
await p.waitForTimeout(250);
ok(await p.locator('.variant').count() === 2, '表記ゆれを2件検出');
await p.click('#unifyRec');
await p.waitForTimeout(100);
const t = await p.textContent('#outText');
ok(!t.includes('お問合せ') && !t.includes('下さい'), '推奨表記で統一');
ok(await p.locator('.form-btn[aria-pressed=true]').count() === 2, '選んだ表記を表示');
await p.click('.variant .undo >> nth=0');
ok((await p.textContent('#outText')).includes('お問合せ'), '統一を戻す');
ok((await p.textContent('#checks')).includes('仮の文言'), '仮の文言を検出');
await p.click('.hit');
ok(await p.locator('#outText .ln.flash').count() === 1, '該当行へ移動');

// キーボード操作
await p.focus('#tab-text');
await p.keyboard.press('ArrowRight');
ok(await p.getAttribute('#tab-html', 'aria-selected') === 'true', '矢印キーでタブ切替');

// 大きな原稿
const big = Array.from({ length: 3000 }, (_, i) => `第${i}段落　ＡＢＣ　ｶﾅ（テスト）です．`).join('\n\n');
const t0 = Date.now();
await p.evaluate((v) => { const s = document.getElementById('src'); s.value = v; s.dispatchEvent(new Event('input')); }, big);
await p.waitForFunction(() => document.querySelectorAll('#outText .ln').length > 5000, null, { timeout: 10000 });
ok(Date.now() - t0 < 5000, `6000行の原稿を処理 (${Date.now() - t0}ms)`);

// Word・Googleドキュメントからの貼り付け
await p.fill('#src', '');
await p.evaluate(() => {
  const html = '<meta charset="utf-8"><b id="docs-internal-guid-x"><h2>会社概要</h2><p>本文です。<a href="https://example.com/">詳しく</a></p><ul><li>設計</li><li>施工</li></ul><table><tr><td>所在地</td><td>東京都</td></tr></table></b>'
    + '<p class=MsoListParagraph><span style="mso-list:Ignore">・<span>　</span></span>項目A</p><p class=MsoListParagraph><span style="mso-list:Ignore">・</span>項目B</p>';
  const dt = new DataTransfer();
  dt.setData('text/html', html);
  dt.setData('text/plain', 'plain');
  document.getElementById('src').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
});
const pasted = await p.inputValue('#src');
ok(pasted === '■会社概要\n\n本文です。詳しく（https://example.com/）\n\n・設計\n・施工\n\n所在地\t東京都\n\n・項目A\n・項目B', 'リッチテキストの貼り付けで構造を残す ' + JSON.stringify(pasted));

// スマートフォン幅
const m = await ctx.newPage();
await m.setViewportSize({ width: 375, height: 800 });
await m.goto(BASE, { waitUntil: 'networkidle' });
await m.click('#sample');
ok(await m.evaluate(() => document.documentElement.scrollWidth) <= 375, '375pxで横スクロールなし');
const tabH = await m.evaluate(() => document.getElementById('tab-preview').getBoundingClientRect().height);
ok(tabH < 50, 'タブが折り返さない');

ok(errs.length === 0, 'ページエラーなし ' + errs.join(' | '));
await b.close();
process.exit(failed ? 1 : 0);
