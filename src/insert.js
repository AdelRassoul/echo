/* Puts a suggestion into the text. Everything else keeps its exact line breaks: a poem stays a poem.
 * how: 'replace' the selection, 'continue' right where it ends, or a paragraph of its own 'after' it.
 * null when the text has changed since it was selected. */
export const insertText = (text, { text: selected, start, end }, added, how) => {
  const known = end !== null && text.slice(start, end) === selected;

  if (how === 'replace') {
    if (!known) return null;
    const before = selected.match(/^\s*/)[0];
    const after = selected.match(/\s*$/)[0];
    return text.slice(0, start) + before + added + after + text.slice(end);
  }
  if (how === 'continue') {
    const at = known ? end : text.length;
    const head = text.slice(0, at).trimEnd();
    const rest = text.slice(head.length);
    return head + (head ? ' ' : '') + added + (/^\s*$/.test(rest) || /^\s/.test(rest) ? rest : ` ${rest}`);
  }
  const lineEnd = known ? text.indexOf('\n', end) : -1;
  const at = lineEnd < 0 ? text.length : lineEnd;
  const head = text.slice(0, at).trimEnd();
  const rest = text.slice(at).replace(/^\n+/, '');
  return head + (head ? '\n\n' : '') + added + (rest.trim() ? `\n\n${rest}` : '');
};
