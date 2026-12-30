import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkSpelling, getOwnWords, removeOwnWord } from '../api/writing';
import { toArabicDigits } from '../utils';

const WORD = /[\u0621-\u063a\u0640-\u065f\u0670-\u06d3]+/g;
const KEY = 'echo_spelling';
const CHANGED = 'echo-spelling';
const readOn = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };

/* Answers already given, so typing asks only about new words. */
let answers = new Map();
let answersFor = '';
const ignored = new Map();   // file -> words left alone until the page is reloaded
export const spellingChanged = () => { answers = new Map(); window.dispatchEvent(new Event(CHANGED)); };

export function useSpellingSwitch() {
  const [on, setOn] = useState(readOn);
  useEffect(() => {
    const read = () => setOn(readOn());
    window.addEventListener(CHANGED, read);
    return () => window.removeEventListener(CHANGED, read);
  }, []);
  const toggle = () => { try { localStorage.setItem(KEY, on ? 'off' : 'on'); } catch { /* stays for this page only */ } window.dispatchEvent(new Event(CHANGED)); };
  return [on, toggle];
}

/* Where the misspelled words are. The word still being typed is left alone. */
export function useSpelling(projectId, fileId, text, active) {
  const [turn, setTurn] = useState(0);
  const typedAt = useRef(null);

  useEffect(() => {
    const again = () => setTurn(n => n + 1);
    window.addEventListener(CHANGED, again);
    return () => window.removeEventListener(CHANGED, again);
  }, []);

  useEffect(() => {
    if (!active || !fileId) return undefined;
    if (answersFor !== String(projectId)) { answersFor = String(projectId); answers = new Map(); }
    let alive = true;
    const timer = setTimeout(async () => {
      const typing = typedAt.current;
      const fresh = new Set();
      for (const m of text.matchAll(WORD)) if (!answers.has(m[0]) && m.index + m[0].length !== typing) fresh.add(m[0]);
      const list = [...fresh].filter(w => w.length <= 40);
      const book = answers;
      try {
        for (let i = 0; i < list.length && alive; i += 1500) {
          const part = list.slice(i, i + 1500);
          const wrong = new Set(await checkSpelling(projectId, part));
          part.forEach(w => book.set(w, wrong.has(w)));
          if (alive) setTurn(n => n + 1);
        }
      } catch { /* an older helper has no dictionary; the gate offers its update */ }
    }, 350);
    return () => { alive = false; clearTimeout(timer); };
  }, [text, projectId, fileId, active, turn]);

  const marks = useMemo(() => {
    if (!active || !fileId) return [];
    const skip = ignored.get(fileId);
    return [...text.matchAll(WORD)].filter(m => answers.get(m[0]) && !skip?.has(m[0]) && m.index + m[0].length !== typedAt.current)
      .map(m => ({ start: m.index, end: m.index + m[0].length, word: m[0] }));
  }, [text, fileId, active, turn]);

  const typed = useCallback((caret) => { typedAt.current = caret; }, []);
  const rest = useCallback(() => { if (typedAt.current !== null) { typedAt.current = null; setTurn(n => n + 1); } }, []);
  const ignore = useCallback((word) => {
    if (!ignored.has(fileId)) ignored.set(fileId, new Set());
    ignored.get(fileId).add(word);
    setTurn(n => n + 1);
  }, [fileId]);
  return { marks, typed, rest, ignore };
}

/* A wavy line under each, on an invisible copy of the text behind it. */
export function SpellingMarks({ text, marks }) {
  if (!marks.length) return null;
  const parts = [];
  let at = 0;
  marks.forEach(m => { parts.push(text.slice(at, m.start), <i key={m.start} data-at={m.start}>{text.slice(m.start, m.end)}</i>); at = m.end; });
  return <div className="ed-back spell" aria-hidden="true">{parts}{text.slice(at)}{'\n'}</div>;
}

/* In the settings: on or off, and the writer's own words. */
export function SpellingSettings() {
  const [on, toggle] = useSpellingSwitch();
  const [words, setWords] = useState([]);
  useEffect(() => { getOwnWords().then(setWords).catch(() => {}); }, []);
  const remove = (w) => removeOwnWord(w).then(() => { setWords(list => list.filter(x => x !== w)); spellingChanged(); }).catch(() => {});
  return (
    <>
      <div className="bk-row">
        <div><b>التدقيق الإملائي</b><small>خط متموّج تحت الكلمات التي قد تكون خطأ. يعمل على هذا الجهاز دون إنترنت.</small></div>
        <button type="button" className="lb-btn" aria-pressed={on} onClick={toggle}>{on ? 'مفعّل' : 'متوقف'}</button>
      </div>
      {words.length > 0 && (
        <details className="sp-own">
          <summary>معجمي ({toArabicDigits(words.length)})</summary>
          <div>{words.map(w => <span key={w}>{w}<button type="button" onClick={() => remove(w)} aria-label={`إزالة ${w}`} title="إزالة">×</button></span>)}</div>
        </details>
      )}
    </>
  );
}
