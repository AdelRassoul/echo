import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_REFS, findReferences, listBooks } from '../api/library';
import { listProjects } from '../api/projects';
import { toArabicDigits } from '../utils';
import Dialog from './Dialog';
import Match from './Match';

/* The passage, with the words already taken from it marked. */
function Passage({ text, taken }) {
  const spans = taken.map(t => [text.indexOf(t), t.length]).filter(([at]) => at >= 0).sort((a, b) => a[0] - b[0]);
  const out = [];
  let from = 0;
  spans.forEach(([at, length]) => {
    if (at < from) return;
    out.push(text.slice(from, at), <mark key={at}>{text.slice(at, at + length)}</mark>);
    from = at + length;
  });
  return <>{out}{text.slice(from)}</>;
}

/* The last step before a request goes out: the writer highlights what the assistant may lean on,
   in passages of their books and projects. The search runs on this computer; only what is chosen is sent. */
export default function References({ userId, projectId, action, refs, setRefs, text, hide, onSend, onClose }) {
  const [books, setBooks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [scope, setScope] = useState('all');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cut, setCut] = useState(null);   // { of, text }: highlighted now, inside one passage
  const list = useRef(null);
  const seq = useRef(0);
  const full = refs.length >= MAX_REFS;

  const search = async (where, words) => {
    const me = ++seq.current;
    setBusy(true); setError('');
    try {
      const r = await findReferences(userId, words.trim() || text, { scope: where, hide });
      if (me === seq.current) setFound(r);
    } catch (err) { if (me === seq.current) setError(err?.message || 'تعذّر البحث'); }
    if (me === seq.current) setBusy(false);
  };

  useEffect(() => {
    listBooks(userId).then(setBooks).catch(() => {});
    listProjects(userId).then(setProjects).catch(() => {});
    if (text.trim()) search('all', '');
    return () => { seq.current++; };
  }, []);

  const read = useCallback(() => {
    const s = document.getSelection();
    const home = (node) => (node?.nodeType === 1 ? node : node?.parentElement)?.closest('[data-passage]');
    const box = s && !s.isCollapsed ? home(s.anchorNode) : null;
    const words = box && box === home(s.focusNode) && list.current?.contains(box) ? s.toString().trim() : '';
    setCut(words ? { of: box.dataset.passage, text: words } : null);
  }, []);
  useEffect(() => {
    document.addEventListener('selectionchange', read);
    return () => document.removeEventListener('selectionchange', read);
  }, [read]);

  const drop = (key) => setRefs(refs.filter(x => x.key !== key));
  const ref = (r, words, key) => ({ key, of: r.key, text: words, label: r.label, own: r.own });
  /* The whole passage takes the place of its parts, and the other way round. */
  const whole = (r) => (refs.some(x => x.key === r.key) ? drop(r.key) : setRefs([...refs.filter(x => x.of !== r.key), ref(r, r.text, r.key)]));
  const part = (r) => {
    const rest = refs.filter(x => x.key !== r.key && !(x.of === r.key && (cut.text.includes(x.text) || x.text.includes(cut.text))));
    setRefs([...rest, ref(r, cut.text, `${r.key}:${cut.text}`)]);
    document.getSelection()?.removeAllRanges();
  };

  return (
    <Dialog
      wide title="اختر ما يُرسل مع طلبك" onClose={onClose}
      note={`ظلّل بالمؤشر الكلمات التي تريدها، ثم اضغط «أضف المظلل». حتى ${toArabicDigits(MAX_REFS)} اختيارات.`}
      footer={(
        <>
          <button type="button" className="lb-btn" onClick={onClose}>إلغاء</button>
          <button type="button" className="lb-btn main" onClick={onSend}>{refs.length ? `${action.label}: أرسل مع ${toArabicDigits(refs.length)}` : `${action.label}: أرسل دون مقاطع`}</button>
        </>
      )}
    >
      <div className="as-refs">
        {refs.length > 0 && (
          <section className="as-chosen" aria-label="ما اخترته">
            <div className="as-refhead"><b>اخترت {toArabicDigits(refs.length)} من {toArabicDigits(MAX_REFS)}</b><button type="button" className="as-btn" onClick={() => setRefs([])}>أفرغها</button></div>
            <ul>
              {refs.map(r => (
                <li key={r.key}>
                  <div><small>{r.own ? 'من كتابتك · ' : ''}{r.label}</small><p>{r.text}</p></div>
                  <button type="button" className="as-forget" onClick={() => drop(r.key)} aria-label="إزالة الاختيار" title="إزالة">×</button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <form onSubmit={(e) => { e.preventDefault(); search(scope, query); }}>
          <select value={scope} onChange={(e) => { setScope(e.target.value); if (query.trim() || text.trim()) search(e.target.value, query); }} aria-label="أين نبحث">
            <option value="all">كل كتبي ومشاريعي</option>
            <option value={`p${projectId}`}>هذا المشروع</option>
            <option value="writing">كل مشاريعي</option>
            <option value="books">كل كتبي</option>
            {projects.length > 1 && <optgroup label="مشروع">{projects.filter(p => String(p.id) !== String(projectId)).map(p => <option key={p.id} value={`p${p.id}`}>{p.name}</option>)}</optgroup>}
            {books.length > 0 && <optgroup label="كتاب">{books.map(b => <option key={b.id} value={`b${b.id}`}>{b.title}</option>)}</optgroup>}
          </select>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن شيء آخر" aria-label="عمّ تبحث" />
          <button type="submit" className="as-btn" disabled={busy || !(query.trim() || text.trim())}>ابحث</button>
        </form>
        {error && <div className="lb-error" role="alert">{error}</div>}
        <p className="as-state" role="status">{busy ? 'نبحث عن مقاطع شبيهة…' : found?.length === 0 ? 'لم نجد مقاطع هنا. ابحث بكلمات أخرى، أو أرسل دون مقاطع.' : ''}</p>
        {found?.length > 0 && (
          <ul ref={list} className="as-found">
            {found.map(r => {
              const all = refs.some(x => x.key === r.key);
              const taken = refs.filter(x => x.of === r.key).map(x => x.text);
              const mine = cut?.of === r.key;
              return (
                <li key={r.key}>
                  <small>{r.own ? 'من كتابتك · ' : ''}{r.label}<Match r={r} /></small>
                  <p data-passage={r.key}><Passage text={r.text} taken={taken} /></p>
                  <div className="as-take">
                    {/* Pressing must not clear the highlight it is about. */}
                    <button type="button" className="as-btn" disabled={!mine || (full && !taken.length)} onMouseDown={(e) => e.preventDefault()} onClick={() => part(r)}>أضف المظلل</button>
                    <button type="button" className="as-btn" aria-pressed={all} disabled={!all && full && !taken.length} onClick={() => whole(r)}>{all ? 'أزل المقطع' : 'أضف المقطع كله'}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
