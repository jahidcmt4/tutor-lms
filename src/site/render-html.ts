/**
 * Browser-side second pass over rich HTML the server already sanitized (SEC-05, architecture §9.5).
 * The HTML is parsed with `DOMParser` (an inert document: no scripts run, no images load), then rebuilt
 * node by node with `document.createElement`, keeping only the allow-list below. The result is a
 * DocumentFragment: callers append it, never `innerHTML` it.
 *
 * Allow-list = the server's (`src/lib/sanitize.ts`): tags p br strong b em i u s a ul ol li h2 h3 h4
 * blockquote img code pre; attributes href (https, mailto), src (https), alt, title. Everything else is
 * dropped; unknown elements keep their text.
 */

const ALLOWED_TAGS = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'a', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote', 'img', 'code', 'pre']);
/** Dropped with everything inside (their text is not content). */
const DROP_WITH_CONTENT = new Set(['script', 'style', 'template', 'iframe', 'object', 'embed', 'noscript', 'svg', 'math', 'head', 'title']);
const MAX_DEPTH = 40;

function safeUrl(value: string, allowMailto: boolean): string {
  const input = value.trim();
  try {
    const url = new URL(input);
    if (url.protocol === 'https:') return url.href;
    if (allowMailto && url.protocol === 'mailto:') return url.href;
  } catch {
    // not an absolute URL
  }
  return '';
}

function copyElement(source: Element, doc: Document): Element | null {
  const tag = source.tagName.toLowerCase();
  const target = doc.createElement(tag);
  const title = source.getAttribute('title');
  if (title) target.setAttribute('title', title.slice(0, 300));
  if (tag === 'a') {
    const href = safeUrl(source.getAttribute('href') ?? '', true);
    if (href) {
      target.setAttribute('href', href);
      if (href.startsWith('https:')) {
        target.setAttribute('target', '_blank');
        target.setAttribute('rel', 'noopener noreferrer nofollow');
      }
    }
  }
  if (tag === 'img') {
    const src = safeUrl(source.getAttribute('src') ?? '', false);
    if (!src) return null;
    target.setAttribute('src', src);
    target.setAttribute('alt', (source.getAttribute('alt') ?? '').slice(0, 300));
    target.setAttribute('loading', 'lazy');
    target.setAttribute('decoding', 'async');
  }
  return target;
}

function walk(from: Node, into: Node, doc: Document, depth: number): void {
  if (depth > MAX_DEPTH) return;
  for (const child of Array.from(from.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      into.appendChild(doc.createTextNode(child.textContent ?? ''));
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const element = child as Element;
    const tag = element.tagName.toLowerCase();
    if (DROP_WITH_CONTENT.has(tag)) continue;
    if (!ALLOWED_TAGS.has(tag)) {
      walk(element, into, doc, depth + 1);
      continue;
    }
    const copy = copyElement(element, doc);
    if (!copy) continue;
    into.appendChild(copy);
    if (tag !== 'br' && tag !== 'img') walk(element, copy, doc, depth + 1);
  }
}

/** Sanitized fragment of `html`, owned by `doc` (the page document by default). Empty when there is no DOM. */
export function sanitizedFragment(html: string, doc: Document = document): DocumentFragment {
  const fragment = doc.createDocumentFragment();
  if (!html || typeof DOMParser === 'undefined') return fragment;
  const parsed = new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html');
  walk(parsed.body, fragment, doc, 0);
  return fragment;
}

/** Replaces the children of `container` with the sanitized `html`. */
export function renderHtmlInto(container: Element, html: string): void {
  container.replaceChildren(sanitizedFragment(html, container.ownerDocument));
}
