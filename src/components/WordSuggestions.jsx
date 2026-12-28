import { useCallback, useEffect, useRef, useState } from 'react';
import { suggestWords } from '../api/writing';

const LETTER = /[\u0621-\u063a\u0641-\u065f\u0670-\u06d3]/;
const TAIL = /([\u0621-\u063a\u0640-\u065f\u0670-\u06d3]*)$/;

/* Where the caret is, measured on an invisible copy of the text. */
function caretPosition(el, index) {
  const copy = document.createElement('div');
  const style = getComputedStyle(el);
  ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'padding', 'border', 'direction', 'textAlign', 'boxSizing', 'wordSpacing', 'overflowWrap']
    .forEach(p => { copy.style[p] = style[p]; });
  Object.assign(copy.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', width: `${el.offsetWidth}px`, top: 0, left: 0 });
  copy.textContent = el.value.slice(0, index);
  const mark = document.createElement('span');
  mark.textContent = '\u200b';
  copy.appendChild(mark);
  el.parentNode.appendChild(copy);
  const at = { left: mark.offsetLeft + el.offsetLeft, top: mark.offsetTop + mark.offsetHeight + el.offsetTop };
  copy.remove();
  return at;
}

/* Up to three words under the caret. Tab takes the first, a click takes any,
   Escape hides them. Typing is never blocked or changed. */
export default function useWordSuggestions(textarea, projectId, enabled) {
  const [shown, setShown] = useState(null);
  const timer = useRef(null);
  const seq = useRef(0);

  const hide = useCallback(() => { seq.current++; clearTimeout(timer.current); setShown(null); }, []);
  useEffect(() => hide, [hide]);
  useEffect(() => { if (!enabled) hide(); }, [enabled, hide]);

  const onTyped = useCallback((event) => {
    hide();
    const el = textarea.current;
    if (!enabled || !el || !/^insert(Text|CompositionText)$/.test(event.nativeEvent?.inputType || '')) return;
    const at = el.selectionStart;
    if (at !== el.selectionEnd || LETTER.test(el.value[at] || '')) return;
    const line = el.value.slice(Math.max(0, at - 150), at).split('\n').pop();
    const prefix = line.match(TAIL)[1];
    const before = line.slice(0, line.length - prefix.length);
    const previous = / $/.test(before) ? before.trimEnd().match(TAIL)[1] : '';
    if (prefix.length < 2 && (prefix || !previous)) return;

    const mine = seq.current;
    timer.current = setTimeout(async () => {
      try {
        const words = await suggestWords(projectId, prefix, previous);
        if (mine !== seq.current || words.length === 0) return;
        setShown({ words, prefix, at, ...caretPosition(el, at) });
      } catch { /* suggestions are a bonus: the helper gate reports a lost connection */ }
    }, 120);
  }, [enabled, hide, projectId, textarea]);

  const accept = (word) => {
    const el = textarea.current;
    if (!el || !shown || el.selectionStart !== shown.at) { hide(); return; }
    const { prefix, at } = shown;
    hide();
    el.focus();
    el.setSelectionRange(at - prefix.length, at);
    const next = el.value[at];
    /* execCommand keeps Ctrl+Z working, which setting the value would break. */
    document.execCommand('insertText', false, word + (next && /\s/.test(next) ? '' : ' '));
    hide();
  };

  const onKeyDown = (e) => {
    if (!shown || e.nativeEvent.isComposing) return;
    if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); accept(shown.words[0]); }
    else if (e.key === 'Escape') { e.preventDefault(); hide(); }
    else if (/^(Arrow|Home|End|Page)/.test(e.key)) hide();
  };

  const popup = shown && (
    <div className="ws-words" style={{ top: shown.top, left: shown.left }} role="listbox" aria-label="كلمات مقترحة">
      {shown.words.map((w, i) => (
        <button type="button" key={w} role="option" aria-selected={i === 0} tabIndex={-1} onMouseDown={(e) => { e.preventDefault(); accept(w); }}>
          {w}{i === 0 && <kbd>Tab</kbd>}
        </button>
      ))}
    </div>
  );
  return { onTyped, onKeyDown, hide, popup };
}
