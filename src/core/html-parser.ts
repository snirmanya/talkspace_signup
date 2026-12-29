import { parse, type DefaultTreeAdapterTypes } from 'parse5';

type HtmlNode = DefaultTreeAdapterTypes.Node;
type Element = DefaultTreeAdapterTypes.Element;

const ignored = new Set(['head', 'script', 'style', 'template', 'noscript']);
const boundaries = new Set([
  'a', 'address', 'article', 'aside', 'blockquote', 'br', 'div', 'footer', 'header',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'li', 'main', 'p', 'pre', 'section',
  'table', 'td', 'th', 'tr',
]);

function attribute(element: Element, name: string): string | undefined {
  return element.attrs.find(attr => attr.name === name)?.value.trim();
}

type Link = {
  label: string;
  href?: string;
  alt?: string;
  src?: string;
};

function normalize(parts: string[]): string {
  return parts.join('').replace(/[\u00ad\u200b-\u200d]/g, '').replace(/\s+/g, ' ').trim();
}

// Parse inert markup without executing scripts or fetching linked resources.
export class HtmlParser {
  readonly #text: string;
  readonly #links: Link[] = [];

  constructor(html: string) {
    const parts: string[] = [];
    // An explicit stack handles deeply nested layouts and both ends of block elements.
    const stack: { node: HtmlNode; closing: boolean }[] = [{ node: parse(html), closing: false }];
    let anchor: { link: Link; start: number } | undefined;
    while (stack.length) {
      const { node, closing } = stack.pop()!;
      if ('value' in node) {
        parts.push(node.value);
        continue;
      }
      if (!('childNodes' in node)) continue;
      if ('tagName' in node) {
        const tag = node.tagName;
        if (ignored.has(tag)) continue;
        if (boundaries.has(tag)) parts.push(' ');
        if (tag === 'a') {
          if (closing && anchor) {
            anchor.link.label = normalize(parts.slice(anchor.start));
            anchor = undefined;
          } else if (!closing) {
            const link = { label: '', href: attribute(node, 'href') };
            this.#links.push(link);
            anchor = { link, start: parts.length };
          }
        }
        if (tag === 'img' && anchor && !('src' in anchor.link)) {
          anchor.link.alt = attribute(node, 'alt');
          anchor.link.src = attribute(node, 'src');
        }
      }
      if (closing) continue;
      if ('tagName' in node && boundaries.has(node.tagName)) stack.push({ node, closing: true });
      for (let i = node.childNodes.length - 1; i >= 0; i--) {
        stack.push({ node: node.childNodes[i], closing: false });
      }
    }
    this.#text = normalize(parts);
  }

  getText(): string {
    return this.#text;
  }

  getLinks(): readonly Readonly<Link>[] {
    return this.#links;
  }
}
