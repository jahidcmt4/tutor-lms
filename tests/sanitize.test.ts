import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RICH_HTML_MAX_BYTES,
  checkRichHtml,
  clampInt,
  clampNumber,
  intInRange,
  numberInRange,
  sanitizeHexColor,
  sanitizeHttpsUrl,
  sanitizeLines,
  sanitizeMultilineText,
  sanitizeRichHtml,
  sanitizeText,
} from '../src/lib/sanitize.ts';

/** True when the output has no executable vector left. */
function assertSafe(html: string) {
  const lower = html.toLowerCase();
  for (const bad of ['<script', '<iframe', '<svg', '<style', '<object', '<embed', 'javascript:', 'onerror', 'onload', 'onclick', 'data:', 'vbscript:']) {
    assert.ok(!lower.includes(bad), `found ${bad} in ${html}`);
  }
}

// ---------- plain text ----------

test('sanitizeText strips tags, scripts, controls and cuts', () => {
  assert.equal(sanitizeText('  Hello <b>world</b>  '), 'Hello world');
  assert.equal(sanitizeText('Hi<script>alert(1)</script> there'), 'Hi there');
  assert.equal(sanitizeText('a\nb\tc'), 'a b c');
  assert.equal(sanitizeText('a\u0000b\u0007c'), 'abc');
  assert.equal(sanitizeText('x'.repeat(200), 120).length, 120);
  assert.equal(sanitizeText(42), '42');
  assert.equal(sanitizeText({ a: 1 }), '');
  assert.equal(sanitizeText(undefined, 10, 'fb'), 'fb');
});

test('sanitizeMultilineText keeps line breaks', () => {
  assert.equal(sanitizeMultilineText('Line 1\r\nLine 2<img src=x onerror=1>'), 'Line 1\nLine 2');
  assert.equal(sanitizeMultilineText('a'.repeat(2000), 1000).length, 1000);
});

test('sanitizeLines: max lines, max length, no empties or duplicates', () => {
  assert.deepEqual(sanitizeLines('one\n\n two \none\n<b>three</b>'), ['one', 'two', 'three']);
  assert.deepEqual(sanitizeLines(['a', 'b', 'c'], 2), ['a', 'b']);
  assert.deepEqual(sanitizeLines(['x'.repeat(300)], 20, 200), ['x'.repeat(200)]);
  assert.equal(sanitizeLines(Array.from({ length: 50 }, (_, n) => `line ${n}`)).length, 20);
  assert.deepEqual(sanitizeLines(null), []);
  assert.deepEqual(sanitizeLines([1, null, {}, 'ok']), ['1', 'ok']);
});

// ---------- urls, colours, numbers ----------

test('sanitizeHttpsUrl accepts https only', () => {
  assert.equal(sanitizeHttpsUrl('https://example.com/a b'), 'https://example.com/a%20b');
  assert.equal(sanitizeHttpsUrl('  https://static.wixstatic.com/media/x.png '), 'https://static.wixstatic.com/media/x.png');
  for (const bad of ['http://example.com', 'javascript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', '//example.com', 'example.com', 'https://user:pw@example.com', 'ftp://x.com', '', null, 5, 'https://' + 'a'.repeat(3000) + '.com']) {
    assert.equal(sanitizeHttpsUrl(bad), '', String(bad));
  }
});

test('sanitizeHexColor', () => {
  assert.equal(sanitizeHexColor('#AABBCC'), '#aabbcc');
  assert.equal(sanitizeHexColor('#abc'), '#aabbcc');
  assert.equal(sanitizeHexColor('red', '#000000'), '#000000');
  assert.equal(sanitizeHexColor('#abcd'), '');
  assert.equal(sanitizeHexColor('#123456;background:url(x)'), '');
});

test('number ranges', () => {
  assert.equal(intInRange(5, 0, 10), 5);
  assert.equal(intInRange('7', 0, 10), 7);
  assert.equal(intInRange(5.5, 0, 10), null);
  assert.equal(intInRange(11, 0, 10), null);
  assert.equal(intInRange(-1, 0, 10), null);
  assert.equal(intInRange('abc', 0, 10), null);
  assert.equal(intInRange(NaN, 0, 10), null);
  assert.equal(intInRange(Infinity, 0, 10), null);
  assert.equal(intInRange('1e3', 0, 5000), null);
  assert.equal(numberInRange(9.99, 0.01, 100), 9.99);
  assert.equal(numberInRange(0, 0.01, 100), null);
  assert.equal(clampInt(150, 0, 100, 80), 100);
  assert.equal(clampInt(-5, 0, 100, 80), 0);
  assert.equal(clampInt(2.6, 0, 100, 80), 3);
  assert.equal(clampInt('x', 0, 100, 80), 80);
  assert.equal(clampNumber(1.5, 0, 1, 0), 1);
});

// ---------- rich HTML ----------

test('rich HTML keeps the allow-list', () => {
  const input = '<h2>Title</h2><p>Some <strong>bold</strong>, <em>it</em>, <u>u</u>, <s>s</s>, <b>b</b>, <i>i</i><br>next</p>'
    + '<ul><li>one</li></ul><ol><li>two</li></ol><blockquote>q</blockquote><pre><code>x = 1</code></pre><h3>a</h3><h4>b</h4>';
  assert.equal(sanitizeRichHtml(input), input);
});

test('rich HTML links: https and mailto only, rel added', () => {
  assert.equal(
    sanitizeRichHtml('<a href="https://example.com/x?a=1&amp;b=2" title="T" target="_blank" onclick="x()">go</a>'),
    '<a href="https://example.com/x?a=1&amp;b=2" title="T" rel="noopener noreferrer">go</a>',
  );
  assert.equal(
    sanitizeRichHtml('<a href="mailto:me@example.com">mail</a>'),
    '<a href="mailto:me@example.com" rel="noopener noreferrer">mail</a>',
  );
  assert.equal(sanitizeRichHtml('<a href="http://example.com">x</a>'), '<a>x</a>');
});

test('XSS: <script>', () => {
  const out = sanitizeRichHtml('<p>a<script>alert(1)</script>b</p><SCRIPT SRC=//x.js></SCRIPT>');
  assert.equal(out, '<p>ab</p>');
  assertSafe(sanitizeRichHtml('<scr<script>ipt>alert(1)</script>'));
  assertSafe(sanitizeRichHtml('<script>never closed alert(1)'));
});

test('XSS: javascript: href in every disguise', () => {
  for (const href of [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'java&#x09;script:alert(1)',
    '&#106;avascript:alert(1)',
    '&#x6A;avascript:alert(1)',
    'javascript&colon;alert(1)',
    'data:text/html;base64,PHNjcmlwdD4=',
    'vbscript:x',
  ]) {
    const out = sanitizeRichHtml(`<a href="${href}">x</a>`);
    assert.equal(out, '<a>x</a>', href);
    assertSafe(out);
  }
  assertSafe(sanitizeRichHtml("<a href='javascript:alert(1)'>x</a><a href=javascript:alert(1)>y</a>"));
});

test('XSS: onerror and other handlers', () => {
  assert.equal(sanitizeRichHtml('<img src=x onerror=alert(1)>'), '');
  assert.equal(
    sanitizeRichHtml('<img src="https://example.com/a.png" onerror="alert(1)" alt="A">'),
    '<img src="https://example.com/a.png" alt="A">',
  );
  assert.equal(sanitizeRichHtml('<p onclick="x()" style="color:red" class="c">t</p>'), '<p>t</p>');
  assertSafe(sanitizeRichHtml('<img src="https://x.com/a.png"onerror=alert(1)>'));
  assertSafe(sanitizeRichHtml('<img/src="x"/onerror=alert(1)>'));
});

test('XSS: <iframe>, <svg onload>, <style>, <object>, <math>', () => {
  assert.equal(sanitizeRichHtml('<p>a</p><iframe src="https://evil.com"></iframe><p>b</p>'), '<p>a</p><p>b</p>');
  assert.equal(sanitizeRichHtml('<svg onload=alert(1)><circle/></svg>ok'), 'ok');
  assert.equal(sanitizeRichHtml('<svg/onload=alert(1)>'), '');
  assert.equal(sanitizeRichHtml('<style>body{display:none}</style>x'), 'x');
  assertSafe(sanitizeRichHtml('<object data="x"></object><embed src="x"><math><mi xlink:href="javascript:1">x</mi></math>'));
  assertSafe(sanitizeRichHtml('<details open ontoggle=alert(1)>x</details><body onload=alert(1)>'));
});

test('nested and unclosed tags give well-formed output', () => {
  assert.equal(sanitizeRichHtml('<p><strong>bold</p>after'), '<p><strong>bold</strong></p>after');
  assert.equal(sanitizeRichHtml('<ul><li>one<li>two</ul>'), '<ul><li>one<li>two</li></li></ul>');
  assert.equal(sanitizeRichHtml('</p></div>text</strong>'), 'text');
  assert.equal(sanitizeRichHtml('<div><span>keep</span></div>'), 'keep');
  assert.equal(sanitizeRichHtml('<em>open'), '<em>open</em>');
  assert.equal(sanitizeRichHtml('a < b and c > d'), 'a &lt; b and c &gt; d');
  assert.equal(sanitizeRichHtml('x <b unterminated'), 'x &lt;b unterminated');
  assert.equal(sanitizeRichHtml('<!-- <script>alert(1)</script> -->ok'), 'ok');
  assert.equal(sanitizeRichHtml('<!DOCTYPE html><p>x</p>'), '<p>x</p>');
  const deep = '<blockquote>'.repeat(100) + 'x';
  const out = sanitizeRichHtml(deep);
  assert.equal((out.match(/<blockquote>/g) ?? []).length, (out.match(/<\/blockquote>/g) ?? []).length);
});

test('entities are kept, bare ampersands escaped', () => {
  assert.equal(sanitizeRichHtml('<p>Tom &amp; Jerry &lt;3 &eacute; &#169;</p>'), '<p>Tom &amp; Jerry &lt;3 &eacute; &#169;</p>');
  assert.equal(sanitizeRichHtml('<p>A & B</p>'), '<p>A &amp; B</p>');
  assert.equal(sanitizeRichHtml('&lt;script&gt;alert(1)&lt;/script&gt;'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(
    sanitizeRichHtml('<img src="https://x.com/a.png" alt="&quot; onerror=&quot;alert(1)">'),
    '<img src="https://x.com/a.png" alt="&quot; onerror=&quot;alert(1)">',
  );
});

test('non-string input gives empty output', () => {
  assert.equal(sanitizeRichHtml(null), '');
  assert.equal(sanitizeRichHtml({ html: '<p>x</p>' }), '');
});

test('100 KB limit', () => {
  const ok = checkRichHtml('<p>' + 'a'.repeat(1000) + '</p>');
  assert.deepEqual(ok, { ok: true, html: '<p>' + 'a'.repeat(1000) + '</p>' });
  const big = checkRichHtml('<p>' + 'a'.repeat(RICH_HTML_MAX_BYTES) + '</p>');
  assert.equal(big.ok, false);
  if (!big.ok) {
    assert.equal(big.code, 'too_large');
    assert.match(big.message, /100 KB/);
  }
  // Multi-byte characters count as bytes, not characters.
  assert.equal(checkRichHtml('é'.repeat(RICH_HTML_MAX_BYTES / 2 + 1)).ok, false);
  // Output growth from escaping is checked too.
  assert.equal(checkRichHtml('&'.repeat(RICH_HTML_MAX_BYTES - 10)).ok, false);
});

test('hostile input stays fast', () => {
  const inputs = [
    '<a b="'.repeat(15000),
    '<'.repeat(100000),
    '<p '.repeat(30000),
    '<script>'.repeat(10000),
    '<b>'.repeat(30000),
  ];
  for (const input of inputs) {
    const start = performance.now();
    assertSafe(sanitizeRichHtml(input));
    assert.ok(performance.now() - start < 500, `slow on ${input.slice(0, 10)}`);
  }
});
