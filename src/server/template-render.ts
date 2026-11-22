/**
 * A small subset of Anki's template syntax for previews (MAPPED_NOTE_TYPES.md):
 * {{Field}}, {{#Field}}…{{/Field}}, {{^Field}}…{{/Field}}, {{FrontSide}}, and
 * the text: filter. Everything else renders as a visible placeholder.
 * Field values are Anki field HTML, as they would be written to the note.
 */

export type RenderResult = {
  html: string;
  /** Features the preview could not show, for the list beside it. */
  notShown: string[];
};

type Section = { field: string; inverted: boolean; children: Node[] };
type Node = string | { tag: string } | Section;

const tagPattern = /\{\{([\s\S]*?)\}\}/g;

/** Builds a tree of text, tags, and sections. Unmatched closing tags are dropped. */
function parse(template: string): Node[] {
  const root: Section = { field: '', inverted: false, children: [] };
  const stack: Section[] = [root];
  let last = 0;
  for (const match of template.matchAll(tagPattern)) {
    const current = stack.at(-1)!;
    current.children.push(template.slice(last, match.index));
    last = match.index + match[0].length;
    const tag = match[1]!.trim();
    if (tag.startsWith('#') || tag.startsWith('^')) {
      const section: Section = {
        field: tag.slice(1).trim(),
        inverted: tag.startsWith('^'),
        children: [],
      };
      current.children.push(section);
      stack.push(section);
    } else if (tag.startsWith('/')) {
      const name = tag.slice(1).trim();
      if (stack.length > 1 && current.field === name) stack.pop();
    } else if (!tag.startsWith('!')) {
      current.children.push({ tag });
    }
  }
  stack.at(-1)!.children.push(template.slice(last));
  return root.children;
}

const placeholderStyle =
  'display:inline-block;padding:0 4px;border:1px dashed #888;border-radius:4px;color:#555;background:#f4f4f4;font:13px sans-serif';

export function placeholder(text: string): string {
  const safe = text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  return `<span style="${placeholderStyle}">[${safe}]</span>`;
}

const stripHtml = (html: string) => html.replace(/<[^>]*>/g, '');
const isEmpty = (value: string | undefined) =>
  !value || stripHtml(value).trim() === '';

type Context = {
  fields: Readonly<Record<string, string>>;
  frontSide: string | null;
  notShown: Set<string>;
};

function replacement(tag: string, context: Context): string {
  const parts = tag.split(':');
  const field = parts.at(-1)!.trim();
  const filters = parts.slice(0, -1).map((filter) => filter.trim());
  if (!filters.length && field === 'FrontSide' && context.frontSide !== null)
    return context.frontSide;
  if (filters.length === 1 && filters[0] === 'text') {
    if (field in context.fields) return stripHtml(context.fields[field]!);
  } else if (filters.length) {
    const name = filters[0]!;
    context.notShown.add(`{{${name}:}} filters`);
    return placeholder(`${name}: not shown in preview`);
  }
  if (field in context.fields) return context.fields[field]!;
  context.notShown.add('special or unknown fields');
  return placeholder(`${field}: not shown in preview`);
}

function renderNodes(nodes: readonly Node[], context: Context): string {
  return nodes
    .map((node) => {
      if (typeof node === 'string') return node;
      if ('tag' in node) return replacement(node.tag, context);
      const empty = isEmpty(context.fields[node.field]);
      return empty === node.inverted ? renderNodes(node.children, context) : '';
    })
    .join('');
}

const soundPattern = /\[sound:[^\]]*\]/g;

/** Renders one side. Pass the rendered front as frontSide for the back. */
export function renderTemplate(
  template: string,
  fields: Readonly<Record<string, string>>,
  frontSide: string | null = null,
): RenderResult {
  const notShown = new Set<string>();
  let html = renderNodes(parse(template), { fields, frontSide, notShown });
  if (html.includes('[sound:')) {
    notShown.add('audio');
    html = html.replace(soundPattern, placeholder('audio'));
  }
  return { html, notShown: [...notShown] };
}

/** True when the side shows something besides markup and whitespace. */
export function rendersContent(html: string): boolean {
  return !isEmpty(html.replace(/<(img|audio|video)\b/gi, 'x<$1'));
}
