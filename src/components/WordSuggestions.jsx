import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addOwnWord, getCorrections, rememberChoice, suggestWords } from '../api/writing';
import { spellingChanged } from './Spelling';

const LETTER = /[\u0621-\u063a\u0641-\u065f\u0670-\u06d3]/;
const TAIL = /([\u0621-\u063a\u0640-\u065f\u0670-\u06d3]*)$/;

/* Where the caret is, measured on an invisible copy of the text. */
export function caretPosition(el, index) {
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

const fold = (w) => w.replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const FROM = { language: '', picked: 'اخترتها من قبل', project: 'من كتابتك', library: 'من مكتبتك', spelling: 'تصحيح' };
const isSentence = (i) => i.source === 'history' || i.source === 'echo';
const PAUSE = 450;   // a next word is offered only when the writer stops for a moment

/* The one or more words before a place, in the same sentence. */
const wordsBefore = (line) => line.split(/[^\u0621-\u063a\u0640-\u065f\u0670-\u06d3 ]/).pop().trim().split(/ +/).filter(Boolean).slice(-4);

/* The word list at the caret. Arrows move, Tab takes, Escape closes. Enter takes only after
   moving in the list, so it still starts a new line. Typing is never blocked or changed. */
export default function useWordSuggestions(textarea, projectId, enabled) {
  const [shown, setShown] = useState(null);
  const [at, setAt] = useState(0);
  const moved = useRef(false);
  const taken = useRef(false);
  const list = useRef(null);
  const timer = useRef(null);
  const seq = useRef(0);

  const hide = useCallback(() => { seq.current++; clearTimeout(timer.current); setShown(null); }, []);
  useEffect(() => hide, [hide]);
  useEffect(() => { if (!enabled) hide(); }, [enabled, hide]);

  /* Inside the page's width, and above the line when there is no room under it. */
  useLayoutEffect(() => {
    const box = list.current;
    if (!shown || !box) return;
    const left = Math.min(Math.max(0, shown.left - box.offsetWidth + 14), Math.max(0, box.parentNode.clientWidth - box.offsetWidth));
    box.style.left = `${left}px`;
    box.style.top = `${shown.top + 4}px`;
    const view = box.closest('.doc')?.getBoundingClientRect();
    const rect = box.getBoundingClientRect();
    if (view && rect.bottom > view.bottom - 8 && rect.top - shown.line - rect.height - 8 > view.top) box.style.top = `${shown.top - shown.line - box.offsetHeight - 4}px`;
  }, [shown]);

  const onTyped = useCallback((event) => {
    const el = textarea.current;
    seq.current++;
    clearTimeout(timer.current);
    /* Undoing a taken word leaves it selected, and the next letter would erase it. */
    if (event.nativeEvent?.inputType === 'historyUndo' && taken.current && el) el.setSelectionRange(el.selectionEnd, el.selectionEnd);
    taken.current = false;
    const typing = /^insert(Text|CompositionText)$/.test(event.nativeEvent?.inputType || '');
    const correcting = /^deleteContentBackward$/.test(event.nativeEvent?.inputType || '');
    if (!enabled || !el || !(typing || correcting)) { setShown(null); return; }
    const caret = el.selectionStart;
    if (caret !== el.selectionEnd || LETTER.test(el.value[caret] || '')) { setShown(null); return; }
    const line = el.value.slice(Math.max(0, caret - 200), caret).split('\n').pop();
    const prefix = line.match(TAIL)[1];
    /* Only words of the same sentence say what comes next. */
    const sentence = line.slice(0, line.length - prefix.length).split(/[^\u0621-\u063a\u0640-\u065f\u0670-\u06d3 ]/).pop();
    const before = sentence.trim().split(/ +/).filter(Boolean).slice(-4);
    if (prefix ? prefix.length < 2 : !typing || !before.length || !/ $/.test(sentence)) { setShown(null); return; }
    /* The list on screen narrows at once with each letter; a fuller one replaces it when it arrives. */
    setShown(old => {
      if (!old || !prefix || !old.prefix || caret - prefix.length !== old.caret - old.prefix.length) return null;
      const typed = fold(prefix);
      const items = old.items.filter(i => fold(i.text).startsWith(typed) && fold(i.text) !== typed);
      return items.length ? { ...old, items, prefix, caret, ...caretPosition(el, caret) } : null;
    });
    setAt(0);
    moved.current = false;

    const mine = seq.current;
    timer.current = setTimeout(async () => {
      try {
        const items = await suggestWords(projectId, prefix, before, el.value.slice(caret, caret + 80).split('\n')[0].trim());
        if (mine !== seq.current) return;
        if (!items.length) { setShown(null); return; }
        moved.current = false;
        setAt(0);
        setShown({ items, prefix, caret, before: before.at(-1) || '', line: parseFloat(getComputedStyle(el).lineHeight) || 40, ...caretPosition(el, caret) });
      } catch { /* suggestions are a bonus: the helper gate reports a lost connection */ }
    }, prefix ? 60 : PAUSE);
  }, [enabled, projectId, textarea]);

  /* The same list for a misspelled word: its corrections, or leaving it as it is. */
  const openFix = useCallback(async (mark, onIgnore) => {
    const el = textarea.current;
    if (!el) return;
    seq.current++;
    clearTimeout(timer.current);
    const mine = seq.current;
    const line = el.value.slice(Math.max(0, mark.start - 200), mark.start).split('\n').pop();
    let found = [];
    try { found = await getCorrections(mark.word, wordsBefore(line)); } catch { /* the two choices below still help */ }
    if (mine !== seq.current || el.value.slice(mark.start, mark.end) !== mark.word) return;
    moved.current = true;   // the list was asked for, so Enter takes
    setAt(0);
    setShown({
      fix: mark, prefix: '', caret: mark.end, line: parseFloat(getComputedStyle(el).lineHeight) || 40, ...caretPosition(el, mark.end),
      items: [
        ...found.map(text => ({ text, source: 'language' })),
        { text: `أضف «${mark.word}» إلى معجمي`, run: () => addOwnWord(mark.word).then(spellingChanged).catch(() => {}) },
        { text: 'تجاهلها في هذا الملف', run: () => onIgnore(mark.word) }
      ]
    });
  }, [textarea]);

  const accept = (item) => {
    const word = item.text;
    const el = textarea.current;
    if (item.run) { hide(); el?.focus(); item.run(); return; }
    if (el && shown?.fix) {
      const { start, end, word: was } = shown.fix;
      hide();
      if (el.value.slice(start, end) !== was) return;
      el.focus();
      el.setSelectionRange(start, end);
      document.execCommand('insertText', false, word);
      taken.current = true;
      hide();
      return;
    }
    if (!el || !shown || el.selectionStart !== shown.caret) { hide(); return; }
    const { prefix, caret, before } = shown;
    hide();
    el.focus();
    el.setSelectionRange(caret - prefix.length, caret);
    const next = el.value[caret];
    /* execCommand keeps Ctrl+Z working, which setting the value would break. */
    document.execCommand('insertText', false, word + (next && /\s/.test(next) ? '' : ' '));
    taken.current = true;
    if (!isSentence(item) && item.source !== 'spelling') rememberChoice(before, word);
    hide();
  };

  const onKeyDown = (e) => {
    if (!shown || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && !e.shiftKey) {
      e.preventDefault();
      moved.current = true;
      setAt(i => (i + step + shown.items.length) % shown.items.length);
    } else if ((e.key === 'Tab' && !e.shiftKey) || (e.key === 'Enter' && !e.shiftKey && moved.current)) {
      e.preventDefault();
      accept(shown.items[at]);
    } else if (e.key === 'Escape') { e.preventDefault(); hide(); }
    else if (/^(Arrow|Home|End|Page|Enter|Tab)/.test(e.key)) hide();
  };

  const popup = shown && (
    <div className="ws-words" ref={list} role="listbox" aria-label={shown.fix ? 'تصحيحات' : 'كلمات مقترحة'}>
      {shown.fix && shown.items.length === 2 && <p className="none">لا تصحيح قريب لهذه الكلمة.</p>}
      {shown.items.map((item, i) => { const { text, source } = item; return (
        <button type="button" key={text} role="option" className={isSentence(item) ? `line${i && isSentence(shown.items[i - 1]) ? '' : ' first'}` : item.run ? `act${shown.items[i - 1]?.run ? '' : ' first'}` : undefined} aria-selected={i === at} tabIndex={-1} onMouseDown={(e) => { e.preventDefault(); accept(item); }}>
          <span>{shown.prefix && text.startsWith(shown.prefix) ? <><i>{shown.prefix}</i>{text.slice(shown.prefix.length)}</> : text}</span>
          {FROM[source] && <small>{FROM[source]}</small>}
          {isSentence(item) && <small>{source === 'history' ? 'كتبتها في' : 'من كتاب'} «{item.from}»</small>}
        </button>
      ); })}
      <div className="ws-keys" aria-hidden="true"><span><kbd>↑</kbd> <kbd>↓</kbd> تنقّل</span><span><kbd>Tab</kbd> اختر</span><span><kbd>Esc</kbd> أغلق</span></div>
    </div>
  );
  return { onTyped, onKeyDown, hide, popup, openFix };
}
