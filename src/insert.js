/* Where a suggestion goes, and keeping that place right while the text changes.
 * A place is { start, end }: a selection, or a cursor when both are equal. */

export const isCursor = (place) => !!place && place.start === place.end;

/* The same place after an edit elsewhere; null when the edit touched it. */
export const follow = (place, before, after) => {
  if (!place || before === after) return place;
  const most = Math.min(before.length, after.length);
  let head = 0;
  while (head < most && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < most - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const changedTo = before.length - tail;
  if (place.end <= head) return place;
  if (place.start >= changedTo) {
    const by = after.length - before.length;
    return { start: place.start + by, end: place.end + by };
  }
  return null;
};

/* Everything outside the place keeps its exact line breaks: a poem stays a poem.
 * how: 'replace' the selection, 'continue' its last words, or 'insert' there
 * (at the cursor, or as a paragraph of its own after the selection).
 * Returns the new text and where the added part is, so it can be shown. */
export const insertText = (text, { start, end }, added, how) => {
  const put = (head, body, tail) => ({ text: head + body + tail, start: head.length, end: head.length + body.length });

  if (how === 'replace') {
    const chosen = text.slice(start, end);
    const lead = chosen.match(/^\s*/)[0];
    const trail = chosen.trim() ? chosen.match(/\s*$/)[0] : '';
    return put(text.slice(0, start) + lead, added, trail + text.slice(end));
  }

  const lineStart = text.lastIndexOf('\n', end - 1) + 1;
  const nextBreak = text.indexOf('\n', end);
  const lineEnd = nextBreak < 0 ? text.length : nextBreak;
  const middle = text.slice(end, lineEnd).trim() !== '' && text.slice(lineStart, end).trim() !== '';

  if (how === 'continue' || (middle && start === end)) {
    const head = text.slice(0, end).replace(/[ \t]+$/, '');
    const rest = text.slice(end);
    return put(head + (head && !head.endsWith('\n') ? ' ' : ''), added, /^(\s|$|[،؛؟.!:…»)])/.test(rest) ? rest : ` ${rest}`);
  }

  /* An empty line takes the text as it is; a line with words is followed by a new paragraph. */
  if (!text.slice(lineStart, lineEnd).trim()) return put(text.slice(0, lineStart), added, text.slice(lineEnd));
  const before = start === end && !text.slice(lineStart, end).trim();   // the cursor stands before the first word
  if (before) return put(text.slice(0, lineStart), added, `\n\n${text.slice(lineStart)}`);
  const rest = text.slice(lineEnd).replace(/^\n+/, '');
  return put(`${text.slice(0, lineEnd).trimEnd()}\n\n`, added, rest.trim() ? `\n\n${rest}` : '');
};
