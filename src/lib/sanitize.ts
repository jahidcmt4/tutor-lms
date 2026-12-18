/**
 * Input sanitizers (SEC-05, CNT-01). Pure, no DOM, no `@wix/*` import.
 * Runs on the server before every save. Widgets sanitize rich HTML again with `DOMParser`
 * (`src/site/render-html.ts`) before inserting it.
 *
 * Rich HTML allow-list (architecture §9.5):
 *   tags  p br strong b em i u s a ul ol li h2 h3 h4 blockquote img code pre
 *   attrs href (a: https, mailto), src (img: https), alt (img), title (any allowed tag)
 *   links get rel="noopener noreferrer"; everything else is dropped. Script-like elements
 *   (script, style, iframe, svg, ...) are dropped with their content.
 */

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_ALL = /[\u0000-\u001F\u007F]/g;
const DROP_WITH_CONTENT_RE = /<(script|style|iframe|object|embed|svg|math|template|noscript|textarea|title|xmp|noembed|noframes)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi;

// ---------- plain text ----------

/** Plain single-line text: drops tags (script/style with content), control chars and line breaks, trims, cuts. */
export function sanitizeText(value: unknown, maxLength = 250, fallback = ''): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string' && typeof value !== 'number') return fallback;
  return String(value)
    .replace(DROP_WITH_CONTENT_RE, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(CONTROL_CHARS, '')
    .trim()
    .slice(0, maxLength)
    .trim();
}

/** Plain multiline text (question text, summaries): like `sanitizeText` but keeps line breaks. */
export function sanitizeMultilineText(value: unknown, maxLength = 1000, fallback = ''): string {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string' && typeof value !== 'number') return fallback;
  return String(value)
    .replace(DROP_WITH_CONTENT_RE, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARS, '')
    .trim()
    .slice(0, maxLength)
    .trim();
}

/**
 * Line list (CRS-02 info lists, tags): accepts an array or a newline-separated string,
 * sanitizes each line, drops empty lines and duplicates, keeps at most `maxLines`.
 */
export function sanitizeLines(value: unknown, maxLines = 20, maxLength = 200): string[] {
  const raw: unknown[] = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/\r?\n/) : [];
  const out: string[] = [];
  for (const item of raw) {
    if (out.length >= maxLines) break;
    const line = sanitizeText(item, maxLength);
    if (line && !out.includes(line)) out.push(line);
  }
  return out;
}

// ---------- urls, colours, numbers ----------

export const URL_MAX = 2048;

function cleanUrlInput(value: string): string {
  return value.replace(CONTROL_CHARS_ALL, '').trim();
}

/** https URL only (no credentials). Returns the normalized href or '' when refused. */
export function sanitizeHttpsUrl(value: unknown, maxLength = URL_MAX): string {
  if (typeof value !== 'string') return '';
  const input = cleanUrlInput(value);
  if (!input || input.length > maxLength) return '';
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return '';
  }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return '';
  return url.href.length > maxLength ? '' : url.href;
}

/** `mailto:` link with one plausible address. Returns the href or ''. */
export function sanitizeMailto(value: unknown): string {
  if (typeof value !== 'string') return '';
  const input = cleanUrlInput(value);
  if (!/^mailto:[^\s<>"'@]+@[^\s<>"'@]+\.[^\s<>"'@]+$/i.test(input) || input.length > 320) return '';
  return input;
}

/** `#rgb` or `#rrggbb` → lower-case `#rrggbb`; anything else → fallback. */
export function sanitizeHexColor(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const v = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  if (/^#[0-9a-f]{3}$/.test(v)) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return fallback;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '' && /^-?\d+(\.\d+)?$/.test(value.trim())) return Number(value);
  return null;
}

/** Integer in [min, max] or null (refuse). Accepts numbers and numeric strings; fractions are refused. */
export function intInRange(value: unknown, min: number, max: number): number | null {
  const n = toNumber(value);
  if (n === null || !Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

/** Number in [min, max] or null (refuse). */
export function numberInRange(value: unknown, min: number, max: number): number | null {
  const n = toNumber(value);
  if (n === null || n < min || n > max) return null;
  return n;
}

/** Integer clamped to [min, max]; not a number → fallback. Fractions are rounded. */
export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = toNumber(value);
  if (n === null) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Number clamped to [min, max]; not a number → fallback. */
export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = toNumber(value);
  if (n === null) return fallback;
  return Math.min(max, Math.max(min, n));
}

// ---------- rich HTML ----------

/** Max size of stored rich HTML (LSN-01, architecture §3). */
export const RICH_HTML_MAX_BYTES = 100 * 1024;

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

const ALLOWED_TAGS = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'a', 'ul', 'ol', 'li',
  'h2', 'h3', 'h4', 'blockquote', 'img', 'code', 'pre',
]);
const VOID_TAGS = new Set(['br', 'img', 'hr', 'input', 'meta', 'link', 'source', 'wbr', 'area', 'base', 'col', 'embed', 'param', 'track']);
const DROP_CONTENT_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript',
  'textarea', 'title', 'xmp', 'noembed', 'noframes', 'select', 'frameset', 'frame', 'applet',
]);
const MAX_DEPTH = 40;
const MAX_TAG_CHARS = 3000;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', colon: ':', tab: '\t', newline: '\n',
};

/** Decodes entities in an attribute value (so `&#106;avascript:` is seen as `javascript:`). */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (match, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return '';
      try {
        return String.fromCodePoint(code);
      } catch {
        return '';
      }
    }
    const named = NAMED_ENTITIES[body.toLowerCase()];
    return named ?? match;
  });
}

function escapeAttr(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Escapes text but keeps well-formed entity references (`&amp;`, `&#39;`, `&eacute;`). */
function escapeText(text: string): string {
  return text
    .replace(CONTROL_CHARS, '')
    .replace(/&(?!(?:#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,31});)/gi, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Attributes are separated by whitespace or "/" (as browsers do), or follow a quoted value directly.
const TAG_RE =
  /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:(?:[\s/]+|(?<=["']))[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)[\s/]*>/;
const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function richUrl(raw: string, allowMailto: boolean): string {
  const decoded = decodeEntities(raw);
  if (allowMailto && /^\s*mailto:/i.test(decoded.replace(CONTROL_CHARS_ALL, ''))) return sanitizeMailto(decoded);
  return sanitizeHttpsUrl(decoded);
}

function buildAttrs(tag: string, rawAttrs: string): string | null {
  const attrs: Record<string, string> = {};
  ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR_RE.exec(rawAttrs))) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? '';
    if (name in attrs) continue;
    if (name === 'title') attrs.title = sanitizeText(decodeEntities(value), 300);
    else if (name === 'href' && tag === 'a') attrs.href = richUrl(value, true);
    else if (name === 'src' && tag === 'img') attrs.src = richUrl(value, false);
    else if (name === 'alt' && tag === 'img') attrs.alt = sanitizeText(decodeEntities(value), 300);
  }
  if (tag === 'img' && !attrs.src) return null; // an image without a safe source is dropped
  if (tag === 'a') {
    if (!attrs.href) delete attrs.href;
    else attrs.rel = 'noopener noreferrer';
  }
  let out = '';
  for (const [name, value] of Object.entries(attrs)) {
    if (name === 'title' && !value) continue;
    out += ` ${name}="${escapeAttr(value)}"`;
  }
  return out;
}

/** Index just after the closing tag `</name>` (case-insensitive), or the end of the input. */
function skipElement(html: string, from: number, name: string): number {
  const re = new RegExp(`</${name}\\s*>`, 'gi');
  re.lastIndex = from;
  const m = re.exec(html);
  return m ? m.index + m[0].length : html.length;
}

/**
 * Allow-list sanitizer for rich text. Always returns well-formed HTML: unknown tags are
 * removed (their text kept), dangerous elements are removed with their content, unclosed
 * tags are closed, stray closing tags are dropped, text is escaped.
 */
export function sanitizeRichHtml(input: unknown): string {
  if (typeof input !== 'string' || !input) return '';
  const html = input;
  let out = '';
  const stack: string[] = [];
  let i = 0;
  const lastGt = html.lastIndexOf('>');

  const closeTo = (index: number) => {
    while (stack.length > index) out += `</${stack.pop()}>`;
  };

  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      out += escapeText(html.slice(i));
      break;
    }
    if (lt > i) out += escapeText(html.slice(i, lt));
    i = lt;
    // Bounded window keeps the tag regex linear on hostile input.
    const rest = html.slice(i, i + MAX_TAG_CHARS);

    if (rest.startsWith('<!--')) {
      const end = html.indexOf('-->', i + 4);
      i = end === -1 ? html.length : end + 3;
      continue;
    }
    if (rest.startsWith('<!') || rest.startsWith('<?')) {
      const end = html.indexOf('>', i);
      i = end === -1 ? html.length : end + 1;
      continue;
    }

    const m = TAG_RE.exec(rest);
    if (!m) {
      // Not a tag we can parse: escape the "<" and go on as text.
      if (i > lastGt) {
        out += escapeText(html.slice(i));
        break;
      }
      out += '&lt;';
      i += 1;
      continue;
    }
    i += m[0].length;
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();

    if (DROP_CONTENT_TAGS.has(tag)) {
      if (!closing) i = skipElement(html, i, tag);
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) continue;

    if (closing) {
      const at = stack.lastIndexOf(tag);
      if (at !== -1) closeTo(at);
      continue;
    }
    const attrs = buildAttrs(tag, m[3] ?? '');
    if (attrs === null) continue;
    if (VOID_TAGS.has(tag)) {
      out += `<${tag}${attrs}>`;
      continue;
    }
    if (stack.length >= MAX_DEPTH) continue;
    out += `<${tag}${attrs}>`;
    stack.push(tag);
  }
  closeTo(0);
  return out;
}

export type RichHtmlResult = { ok: true; html: string } | { ok: false; code: 'too_large'; message: string };

/** Sanitizes rich HTML and refuses input or output over 100 KB (LSN-01). */
export function checkRichHtml(input: unknown, maxBytes = RICH_HTML_MAX_BYTES): RichHtmlResult {
  const tooLarge = { ok: false, code: 'too_large', message: `Text is too long. The limit is ${Math.round(maxBytes / 1024)} KB.` } as const;
  if (typeof input === 'string' && byteLength(input) > maxBytes) return tooLarge;
  const html = sanitizeRichHtml(input);
  if (byteLength(html) > maxBytes) return tooLarge;
  return { ok: true, html };
}
