/**
 * Video URL parsing (CNT-02). Pure, no `@wix/*` import.
 * The server stores only the parsed `VideoRef`; the player builds the embed URL itself.
 * Sources: YouTube, Vimeo, Wix Media video files (`video.wixstatic.com`, picked with the
 * Media Manager; file descriptors carry a static `url`:
 * https://dev.wix.com/docs/api-reference/assets/media/media-manager/files/file-descriptor-object),
 * and any other https `.mp4` / `.webm` file.
 */
import type { VideoRef } from './types.ts';
import { sanitizeHttpsUrl, sanitizeText } from './sanitize.ts';

export type VideoParseResult =
  | { ok: true; ref: VideoRef }
  | { ok: false; code: 'empty' | 'not_https' | 'invalid_url' | 'unknown_host' | 'bad_id'; message: string };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{1,12}$/;
const VIMEO_HASH = /^[A-Za-z0-9]{6,32}$/;

const YOUTUBE_HOSTS = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com',
  'youtube-nocookie.com', 'www.youtube-nocookie.com',
]);
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);
const WIX_VIDEO_HOSTS = new Set(['video.wixstatic.com']);
const FILE_EXT = /\.(mp4|webm)$/i;

export const VIDEO_MESSAGES = {
  empty: 'Add a video link',
  not_https: 'Use a secure link that starts with https://',
  invalid_url: 'This is not a valid link',
  unknown_host: 'Use a YouTube, Vimeo or Wix video link, or a link to an .mp4 or .webm file',
  bad_id: 'This video link is not complete',
} as const;

function fail(code: keyof typeof VIDEO_MESSAGES): VideoParseResult {
  return { ok: false, code, message: VIDEO_MESSAGES[code] };
}

function youtubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);
  if (host === 'youtu.be') return parts[0] ?? null;
  if (!YOUTUBE_HOSTS.has(host)) return null;
  if (parts[0] === 'watch') return url.searchParams.get('v');
  if (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v') return parts[1] ?? null;
  return null;
}

function vimeoRef(url: URL): { id: string; hash?: string } | null {
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);
  const h = url.searchParams.get('h') ?? undefined;
  if (host === 'player.vimeo.com') {
    if (parts[0] !== 'video' || !parts[1]) return null;
    return { id: parts[1], hash: h };
  }
  // vimeo.com/123, vimeo.com/123/hash, vimeo.com/channels/x/123, vimeo.com/groups/x/videos/123
  const idx = parts.findIndex((p) => VIMEO_ID.test(p));
  if (idx === -1) return null;
  const next = parts[idx + 1];
  return { id: parts[idx], hash: h ?? (next && VIMEO_HASH.test(next) ? next : undefined) };
}

/** Parses an owner-entered URL into a `VideoRef`, or refuses it. */
export function parseVideoUrl(input: unknown, title?: string): VideoParseResult {
  if (typeof input !== 'string' || !input.trim()) return fail('empty');
  const raw = input.trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return fail('invalid_url');
  }
  if (url.protocol !== 'https:') return fail('not_https');
  if (url.username || url.password) return fail('invalid_url');
  const host = url.hostname.toLowerCase();
  const name = title === undefined ? undefined : sanitizeText(title, 120) || undefined;
  const withTitle = (ref: VideoRef): VideoParseResult => ({ ok: true, ref: name ? { ...ref, title: name } : ref });

  if (host === 'youtu.be' || YOUTUBE_HOSTS.has(host)) {
    const id = youtubeId(url);
    if (!id || !YOUTUBE_ID.test(id)) return fail('bad_id');
    return withTitle({ provider: 'youtube', id });
  }
  if (VIMEO_HOSTS.has(host)) {
    const ref = vimeoRef(url);
    if (!ref || !VIMEO_ID.test(ref.id)) return fail('bad_id');
    if (ref.hash !== undefined && !VIMEO_HASH.test(ref.hash)) return fail('bad_id');
    return withTitle(ref.hash ? { provider: 'vimeo', id: ref.id, hash: ref.hash } : { provider: 'vimeo', id: ref.id });
  }
  const href = sanitizeHttpsUrl(raw);
  if (!href) return fail('invalid_url');
  if (WIX_VIDEO_HOSTS.has(host)) return withTitle({ provider: 'wix', url: href });
  if (FILE_EXT.test(url.pathname)) return withTitle({ provider: 'url', url: href });
  return fail('unknown_host');
}

/**
 * Player source for a stored ref: an iframe URL for YouTube (privacy-enhanced host) and Vimeo,
 * the https file URL for Wix / other files (used in a `<video>` tag). '' when the ref is invalid.
 */
export function embedUrl(ref: VideoRef | null | undefined): string {
  if (!ref || typeof ref !== 'object') return '';
  switch (ref.provider) {
    case 'youtube':
      return typeof ref.id === 'string' && YOUTUBE_ID.test(ref.id) ? `https://www.youtube-nocookie.com/embed/${ref.id}` : '';
    case 'vimeo': {
      if (typeof ref.id !== 'string' || !VIMEO_ID.test(ref.id)) return '';
      const base = `https://player.vimeo.com/video/${ref.id}`;
      return typeof ref.hash === 'string' && VIMEO_HASH.test(ref.hash) ? `${base}?h=${ref.hash}` : base;
    }
    case 'wix':
    case 'url': {
      const href = sanitizeHttpsUrl(ref.url);
      if (!href) return '';
      const host = new URL(href).hostname.toLowerCase();
      if (ref.provider === 'wix') return WIX_VIDEO_HOSTS.has(host) ? href : '';
      return FILE_EXT.test(new URL(href).pathname) ? href : '';
    }
    default:
      return '';
  }
}

/** 'iframe' for YouTube/Vimeo, 'video' for files. */
export function playerKind(ref: VideoRef): 'iframe' | 'video' {
  return ref.provider === 'youtube' || ref.provider === 'vimeo' ? 'iframe' : 'video';
}

/** Re-validates a stored or client-sent ref; returns a clean copy or null. */
export function normalizeVideoRef(value: unknown): VideoRef | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const ref: VideoRef = { provider: v.provider as VideoRef['provider'] };
  if (typeof v.id === 'string') ref.id = v.id;
  if (typeof v.hash === 'string') ref.hash = v.hash;
  if (typeof v.url === 'string') ref.url = v.url;
  if (!embedUrl(ref)) return null;
  const clean: VideoRef =
    ref.provider === 'youtube' ? { provider: 'youtube', id: ref.id }
    : ref.provider === 'vimeo' ? (ref.hash && VIMEO_HASH.test(ref.hash) ? { provider: 'vimeo', id: ref.id, hash: ref.hash } : { provider: 'vimeo', id: ref.id })
    : { provider: ref.provider, url: sanitizeHttpsUrl(ref.url) };
  const title = sanitizeText(v.title, 120);
  if (title) clean.title = title;
  return clean;
}
