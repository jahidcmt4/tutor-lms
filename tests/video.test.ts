import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embedUrl, normalizeVideoRef, parseVideoUrl, playerKind } from '../src/lib/video.ts';
import type { VideoRef } from '../src/lib/types.ts';

function ref(url: string): VideoRef {
  const r = parseVideoUrl(url);
  assert.ok(r.ok, `refused ${url}`);
  return r.ref;
}

function refusedWith(url: unknown, code: string) {
  const r = parseVideoUrl(url);
  assert.equal(r.ok, false, `accepted ${String(url)}`);
  if (!r.ok) {
    assert.equal(r.code, code, String(url));
    assert.ok(r.message.length > 0);
  }
}

const YT = 'dQw4w9WgXcQ';

test('YouTube: watch, youtu.be, embed, shorts, live, nocookie', () => {
  for (const url of [
    `https://www.youtube.com/watch?v=${YT}`,
    `https://youtube.com/watch?v=${YT}&t=42s&list=PL1`,
    `https://m.youtube.com/watch?v=${YT}`,
    `https://youtu.be/${YT}`,
    `https://youtu.be/${YT}?si=abc`,
    `https://www.youtube.com/embed/${YT}`,
    `https://www.youtube-nocookie.com/embed/${YT}?rel=0`,
    `https://www.youtube.com/shorts/${YT}`,
    `https://www.youtube.com/live/${YT}`,
  ]) {
    assert.deepEqual(ref(url), { provider: 'youtube', id: YT }, url);
  }
  refusedWith('https://www.youtube.com/watch?v=short', 'bad_id');
  refusedWith('https://www.youtube.com/channel/UC123', 'bad_id');
  refusedWith('https://youtu.be/', 'bad_id');
});

test('Vimeo: plain, unlisted hash, player, channels', () => {
  assert.deepEqual(ref('https://vimeo.com/76979871'), { provider: 'vimeo', id: '76979871' });
  assert.deepEqual(ref('https://vimeo.com/76979871/abc123def4'), { provider: 'vimeo', id: '76979871', hash: 'abc123def4' });
  assert.deepEqual(ref('https://player.vimeo.com/video/76979871?h=abc123def4'), { provider: 'vimeo', id: '76979871', hash: 'abc123def4' });
  assert.deepEqual(ref('https://vimeo.com/76979871?h=abc123def4'), { provider: 'vimeo', id: '76979871', hash: 'abc123def4' });
  assert.deepEqual(ref('https://vimeo.com/channels/staffpicks/76979871'), { provider: 'vimeo', id: '76979871' });
  refusedWith('https://vimeo.com/about', 'bad_id');
  refusedWith('https://player.vimeo.com/video/76979871?h=<x>', 'bad_id');
});

test('Wix static video and other https .mp4/.webm files', () => {
  assert.deepEqual(ref('https://video.wixstatic.com/video/11062b_abc/1080p/mp4/file.mp4'), {
    provider: 'wix',
    url: 'https://video.wixstatic.com/video/11062b_abc/1080p/mp4/file.mp4',
  });
  assert.deepEqual(ref('https://cdn.example.com/media/intro.MP4?token=1'), { provider: 'url', url: 'https://cdn.example.com/media/intro.MP4?token=1' });
  assert.deepEqual(ref('https://cdn.example.com/a.webm'), { provider: 'url', url: 'https://cdn.example.com/a.webm' });
});

test('refuses non-https, unknown hosts and junk', () => {
  refusedWith('http://www.youtube.com/watch?v=' + YT, 'not_https');
  refusedWith('http://cdn.example.com/a.mp4', 'not_https');
  refusedWith('javascript:alert(1)', 'not_https');
  refusedWith('data:video/mp4;base64,AAAA', 'not_https');
  refusedWith('https://evil.com/watch?v=' + YT, 'unknown_host');
  refusedWith('https://youtube.com.evil.com/watch?v=' + YT, 'unknown_host');
  refusedWith('https://example.com/video.mov', 'unknown_host');
  refusedWith('https://example.com/page.html', 'unknown_host');
  refusedWith('https://user:pw@vimeo.com/1', 'invalid_url');
  refusedWith('not a url', 'invalid_url');
  refusedWith('', 'empty');
  refusedWith('   ', 'empty');
  refusedWith(null, 'empty');
  refusedWith(42, 'empty');
});

test('title is sanitized and kept', () => {
  const r = parseVideoUrl(`https://youtu.be/${YT}`, '<b>Intro</b>');
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.ref, { provider: 'youtube', id: YT, title: 'Intro' });
});

test('embedUrl builds privacy-friendly player URLs', () => {
  assert.equal(embedUrl({ provider: 'youtube', id: YT }), `https://www.youtube-nocookie.com/embed/${YT}`);
  assert.equal(embedUrl({ provider: 'vimeo', id: '76979871' }), 'https://player.vimeo.com/video/76979871');
  assert.equal(embedUrl({ provider: 'vimeo', id: '76979871', hash: 'abc123def4' }), 'https://player.vimeo.com/video/76979871?h=abc123def4');
  assert.equal(embedUrl({ provider: 'wix', url: 'https://video.wixstatic.com/video/x/file.mp4' }), 'https://video.wixstatic.com/video/x/file.mp4');
  assert.equal(embedUrl({ provider: 'url', url: 'https://cdn.example.com/a.mp4' }), 'https://cdn.example.com/a.mp4');
  for (const bad of [
    null,
    undefined,
    { provider: 'youtube', id: '"><script>' },
    { provider: 'vimeo', id: 'abc' },
    { provider: 'wix', url: 'https://evil.com/a.mp4' },
    { provider: 'url', url: 'javascript:alert(1)//a.mp4' },
    { provider: 'url', url: 'http://cdn.example.com/a.mp4' },
    { provider: 'other', url: 'https://x.com/a.mp4' },
  ] as unknown as VideoRef[]) {
    assert.equal(embedUrl(bad), '', JSON.stringify(bad));
  }
});

test('playerKind and normalizeVideoRef', () => {
  assert.equal(playerKind({ provider: 'youtube', id: YT }), 'iframe');
  assert.equal(playerKind({ provider: 'url', url: 'https://x.com/a.mp4' }), 'video');
  assert.deepEqual(normalizeVideoRef({ provider: 'youtube', id: YT, url: 'junk', extra: 1, title: 'T' }), { provider: 'youtube', id: YT, title: 'T' });
  assert.equal(normalizeVideoRef({ provider: 'youtube', id: 'bad' }), null);
  assert.equal(normalizeVideoRef('https://youtu.be/' + YT), null);
  assert.equal(normalizeVideoRef(null), null);
});
