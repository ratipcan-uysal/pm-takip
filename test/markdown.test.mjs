// Markdown cizicisi. En kritik sinav HTML kacisi: kullanicinin yapistirdigi
// bir Jira aciklamasinda etiket gecebiliyor.
import test from 'node:test';
import assert from 'node:assert/strict';

import { markdownaHtml } from '../public/markdown.js';

test('basliklar h2den basliyor (h1 sayfaya ait)', () => {
  assert.match(markdownaHtml('# Katılımcılar'), /<h2>Katılımcılar<\/h2>/);
  assert.match(markdownaHtml('## Gündem'), /<h3>Gündem<\/h3>/);
});

test('kalin ve italik cozuluyor', () => {
  assert.match(markdownaHtml('**ODM-4** başlık'), /<strong>ODM-4<\/strong>/);
  assert.match(markdownaHtml('bu *önemli* bir şey'), /<em>önemli<\/em>/);
});

test('maddeler tek listede toplaniyor', () => {
  const c = markdownaHtml('- bir\n- iki');
  assert.equal((c.match(/<ul>/g) || []).length, 1);
  assert.equal((c.match(/<li>/g) || []).length, 2);
  assert.match(c, /<\/ul>/);
});

test('bos satir listeyi kapatiyor', () => {
  const c = markdownaHtml('- bir\n\ndüz metin');
  assert.match(c, /<\/ul>\s*<p>düz metin<\/p>/);
});

test('onay kutulari isaretli/isaretsiz cizilir', () => {
  const c = markdownaHtml('- [ ] yapılacak\n- [x] bitti');
  assert.match(c, /☐ yapılacak/);
  assert.match(c, /☑ bitti/);
  assert.match(c, /md__kutu--dolu/);
});

test('numarali liste ol uretir', () => {
  assert.match(markdownaHtml('1. ilk\n2. sonra'), /<ol>[\s\S]*<li>ilk<\/li>/);
});

test('HTML kacisi yapiliyor', () => {
  const c = markdownaHtml('<script>alert(1)</script>');
  assert.ok(!c.includes('<script>'), 'ham etiket gecmemeli');
  assert.match(c, /&lt;script&gt;/);
});

test('baglanti metni de kaciriliyor', () => {
  const c = markdownaHtml('[<b>tik</b>](https://ornek.test/a)');
  assert.ok(!c.includes('<b>'));
  assert.match(c, /href="https:\/\/ornek\.test\/a"/);
});

test('javascript: adresi baglantiya cevrilmez', () => {
  const c = markdownaHtml('[tık](javascript:alert(1))');
  assert.ok(!c.includes('<a '), 'yalnizca http(s) ve mailto baglanti olmali');
});

test('ciplak adres tiklanabilir olur', () => {
  assert.match(markdownaHtml('bak https://ornek.test/x'), /<a href="https:\/\/ornek\.test\/x"/);
});

test('kod icindeki yildizlar bicim sanilmaz', () => {
  const c = markdownaHtml('`a * b * c`');
  assert.match(c, /<code>a \* b \* c<\/code>/);
  assert.ok(!c.includes('<em>'));
});

test('kod blogu oldugu gibi korunur', () => {
  const c = markdownaHtml('```\n- liste degil\n**kalin degil**\n```');
  assert.match(c, /<pre class="md__kod"><code>- liste degil\n\*\*kalin degil\*\*<\/code><\/pre>/);
});

test('kapanmamis kod blogu da cizilir', () => {
  assert.match(markdownaHtml('```\nyarim'), /<pre class="md__kod"><code>yarim<\/code><\/pre>/);
});

test('bos girdi bos dize doner', () => {
  assert.equal(markdownaHtml(''), '');
  assert.equal(markdownaHtml(null), '');
});
