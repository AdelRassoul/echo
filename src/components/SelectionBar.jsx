import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { caretPosition } from './WordSuggestions';

const GAP = 8;

/* The assistant's bar, on the text itself. It comes with a selection; with only a cursor it
   waits for the small button beside the line, or Ctrl+Space. What is inside it is drawn by
   the assistant, into `onHost`'s element. */
export default function useSelectionBar(textarea, content, fileId, onHost, handle) {
  const [open, setOpen] = useState(null);      // { start, end, first, last, line }: measured once per place
  const [beside, setBeside] = useState(null);  // where the small button is
  const box = useRef(null);
  const closedAt = useRef('');                 // Escape is respected until the selection changes
  const timer = useRef(null);

  const range = () => ({ start: textarea.current.selectionStart, end: textarea.current.selectionEnd });
  const measure = ({ start, end }) => {
    const el = textarea.current;
    return { start, end, first: caretPosition(el, start), last: caretPosition(el, end), line: parseFloat(getComputedStyle(el).lineHeight) || 40 };
  };
  const show = useCallback(() => { closedAt.current = ''; setBeside(null); setOpen(measure(range())); }, []);
  const close = useCallback(() => {
    if (textarea.current) { const r = range(); closedAt.current = `${r.start}-${r.end}`; }
    setOpen(null);
  }, []);
  const ask = useCallback(() => {
    show();
    setTimeout(() => box.current?.querySelector('textarea')?.focus({ preventScroll: true }), 60);
  }, [show]);
  if (handle) handle.current = { open: () => { if (textarea.current) show(); }, close: () => setOpen(null) };

  const follow = useCallback(() => {
    const el = textarea.current;
    if (!el) return;
    const { start, end } = range();
    clearTimeout(timer.current);
    if (start !== end && el.value.slice(start, end).trim()) {
      setBeside(null);
      if (closedAt.current !== `${start}-${end}`) setOpen(o => (o && o.start === start && o.end === end ? o : measure({ start, end })));
      return;
    }
    closedAt.current = '';
    setOpen(o => (o && o.start === start && o.end === end ? o : null));
    /* The button moves only when the writer rests, so it never runs beside the typing. */
    timer.current = setTimeout(() => {
      const el = textarea.current;
      if (!el || document.activeElement !== el) return;
      /* In the margin, never over the words. Without a margin there is Ctrl+Space. */
      const room = el.getBoundingClientRect().left - el.closest('.doc').getBoundingClientRect().left;
      setBeside(room >= 84 ? caretPosition(el, range().start) : null);
    }, 500);
  }, []);

  useEffect(() => { setOpen(null); setBeside(null); closedAt.current = ''; }, [fileId]);
  useEffect(() => { setBeside(null); setOpen(null); }, [content]);
  useEffect(() => () => clearTimeout(timer.current), []);

  /* Above the first line, or under the last one when there is no room; always inside the view. */
  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return undefined;
    const view = el.closest('.doc');
    const place = () => {
      const wrap = el.parentNode;
      const w = wrap.getBoundingClientRect(), v = view.getBoundingClientRect();
      const top = v.top - w.top + GAP, bottom = v.bottom - w.top - el.offsetHeight - GAP;
      const over = open.first.top - open.line - el.offsetHeight - GAP, under = open.last.top + GAP;
      /* Never over the title or the Markdown buttons above the text. */
      const touch = window.matchMedia('(pointer: coarse)').matches;   // the phone's own menu stands above a selection
      const y = touch && under <= bottom && under >= top ? under + 26 : over >= Math.max(top, 0) && over <= bottom ? over : under <= bottom && under >= top ? under : Math.max(top, 0, Math.min(bottom, over));
      el.style.top = `${y}px`;
      el.style.left = `${Math.max(0, Math.min(open.first.left - el.offsetWidth + 24, wrap.clientWidth - el.offsetWidth))}px`;
    };
    place();
    const size = new ResizeObserver(place);
    size.observe(el);
    view.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    return () => { size.disconnect(); view.removeEventListener('scroll', place); window.removeEventListener('resize', place); };
  }, [open]);

  const host = useCallback((el) => { box.current = el; onHost?.(el); }, [onHost]);
  /* Heard on the element itself: what is inside belongs to another part of the page's tree. */
  useEffect(() => {
    const el = box.current;
    if (!open || !el) return undefined;
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); textarea.current?.focus({ preventScroll: true }); } };
    const press = (e) => { if (!e.target.closest('textarea, label')) e.preventDefault(); };   // the selection stays in the text
    el.addEventListener('keydown', key);
    el.addEventListener('mousedown', press);
    return () => { el.removeEventListener('keydown', key); el.removeEventListener('mousedown', press); };
  }, [open, close]);
  const popup = (
    <>
      {open && (
        <div
          className="as-bar" ref={host} role="group" aria-label="المساعد"
        />
      )}
      {beside && !open && (
        <button type="button" className="as-beside" style={{ top: beside.top }} title="المساعد عند المؤشر (Ctrl+Space)" onMouseDown={(e) => e.preventDefault()} onClick={ask}>ساعدني</button>
      )}
    </>
  );
  return { popup, follow, close, ask, isOpen: !!open };
}
