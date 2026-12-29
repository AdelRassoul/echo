import { toArabicDigits } from './utils';

/* The Markdown a writer needs, one line at a time so each line keeps its own label.
 * It builds elements, never HTML, so nothing written in a file can run.
 * A line that starts with "- " stays as it is: in Arabic prose that is dialogue. */
export const readLine = (line) => {
  let m;
  if ((m = line.match(/^\s*(#{1,4})\s+(.+?)\s*#*$/))) return { kind: `h${m[1].length}`, text: m[2] };
  if (/^\s*([*_-])(\s*\1){2,}\s*$/.test(line)) return { kind: 'rule', text: '' };
  if ((m = line.match(/^\s*>\s?(.*)$/))) return { kind: 'quote', text: m[1] };
  if ((m = line.match(/^\s*[*+•]\s+(.+)$/))) return { kind: 'item', mark: '•', text: m[1] };
  if ((m = line.match(/^\s*([0-9٠-٩]{1,3})[.)]\s+(.+)$/))) return { kind: 'item', mark: `${toArabicDigits(m[1])}.`, text: m[2] };
  return { kind: 'text', text: line };
};

/* What the line says without its marks, for the classifier. */
export const plainLine = (line) => readLine(line).text.replace(/\*\*|__|~~|`/g, '');

const INLINE = /(\*\*|__)(?=\S)(.+?)\1|~~(?=\S)(.+?)~~|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*(?=\S)([^*]+?)\*|(?<![\p{L}\p{N}_])_(?=\S)([^_]+?)_(?![\p{L}\p{N}_])/u;

export function Inline({ text }) {
  const m = text.match(INLINE);
  if (!m) return text;
  const inside = m[2] ?? m[3] ?? m[5] ?? m[7] ?? m[8];
  const part = m[4] !== undefined ? <code>{m[4]}</code>
    : m[6] ? <a href={m[6]} target="_blank" rel="noopener noreferrer"><Inline text={inside} /></a>
    : m[3] !== undefined ? <s><Inline text={inside} /></s>
    : m[1] ? <strong><Inline text={inside} /></strong>
    : <em><Inline text={inside} /></em>;
  return <>{text.slice(0, m.index)}{part}<Inline text={text.slice(m.index + m[0].length)} /></>;
}

export function Line({ line }) {
  const { kind, text, mark } = readLine(line);
  if (kind === 'rule') return <hr className="md-rule" />;
  if (kind[0] === 'h') {
    const Heading = `h${Number(kind[1]) + 2}`;   // the file name is the page's h2
    return <Heading className={`md-${kind}`}><Inline text={text} /></Heading>;
  }
  if (kind === 'quote') return <blockquote className="md-quote"><Inline text={text} /></blockquote>;
  if (kind === 'item') return <p className="ed-para md-item"><span aria-hidden="true">{mark}</span><span><Inline text={text} /></span></p>;
  return <p className="ed-para"><Inline text={text} /></p>;
}

/* ---- the buttons above the text ---- */

/* insertText keeps the browser's own undo working. */
const type = (el, start, end, text) => {
  el.focus();
  el.setSelectionRange(start, end);
  if (text === '' ? !document.execCommand('delete') : !document.execCommand('insertText', false, text)) el.setRangeText(text, start, end, 'end');
};

export const wrapSelection = (el, mark) => {
  let { selectionStart: a, selectionEnd: b, value } = el;
  while (a < b && /\s/.test(value[a])) a++;
  while (b > a && /\s/.test(value[b - 1])) b--;
  const n = mark.length;
  if (value.slice(a - n, a) === mark && value.slice(b, b + n) === mark && !(n === 1 && value[a - 2] === '*' && value[a - 3] !== '*')) {
    const inside = value.slice(a, b);
    type(el, a - n, b + n, inside);
    el.setSelectionRange(a - n, b - n);
    return;
  }
  type(el, a, b, mark + value.slice(a, b) + mark);
  el.setSelectionRange(a + n, b + n);
};

export const toggleLines = (el, mark) => {
  const { selectionStart, selectionEnd, value } = el;
  const from = value.lastIndexOf('\n', selectionStart - 1) + 1;
  const next = value.indexOf('\n', selectionEnd);
  const to = next < 0 ? value.length : next;
  const lines = value.slice(from, to).split('\n');
  const on = lines.filter(l => l.trim()).every(l => l.startsWith(mark)) && lines.some(l => l.trim());
  const changed = lines.map(l => (!l.trim() && lines.length > 1 ? l : on ? l.slice(mark.length) : mark + l.replace(/^(#{1,4}|>|[*+])\s+/, ''))).join('\n');
  type(el, from, to, changed);
  el.setSelectionRange(from + (lines.length > 1 ? 0 : changed.length), from + changed.length);
};
