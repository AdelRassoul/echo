import { useCallback, useEffect, useRef, useState } from 'react';
import Dialog from './Dialog';
import { getPassages, updateBook } from '../api/library';

const PAGE = 40;

/* Reads a book as text, page by page. `at` opens it at a search result. */
export default function LibraryReader({ book, at = 0, onClose, onChanged }) {
  const [first] = useState(Math.max(0, at - 2));
  const [passages, setPassages] = useState([]);
  const [total, setTotal] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [range, setRange] = useState({ from: first, to: first });
  const loading = useRef(false);
  const target = useRef(null);

  const load = useCallback(async (offset, limit, before) => {
    if (loading.current) return;
    loading.current = true;
    try {
      const r = await getPassages(book.id, offset, limit);
      setTotal(r.total);
      setPassages(prev => (before ? [...r.passages, ...prev] : [...prev, ...r.passages]));
      setRange(prev => (before ? { ...prev, from: offset } : { ...prev, to: offset + r.passages.length }));
    } catch (err) { setError(err?.message || 'تعذّر تحميل النص'); }
    finally { loading.current = false; }
  }, [book.id]);

  useEffect(() => { load(first, PAGE); }, [load, first]);
  useEffect(() => { if (at > 0 && passages.length > 0) target.current?.scrollIntoView({ block: 'center' }); }, [at, total]);

  const saveDetails = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    try { await updateBook(book.id, { title, author }); setEditing(false); onChanged(); }
    catch (err) { setError(err?.message || 'تعذّر الحفظ'); }
  };

  return (
    <Dialog
      wide
      title={title}
      note={editing ? null : <>{author && <span>{author} · </span>}<button type="button" className="lb-link" onClick={() => setEditing(true)}>تعديل العنوان والمؤلف</button></>}
      onClose={onClose}
    >
      {editing && (
        <form className="lb-edit" onSubmit={saveDetails}>
          <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} aria-label="العنوان" placeholder="العنوان" autoFocus />
          <input value={author} maxLength={200} onChange={(e) => setAuthor(e.target.value)} aria-label="المؤلف" placeholder="المؤلف" />
          <button type="submit" className="lb-btn main" disabled={!title.trim()}>حفظ</button>
        </form>
      )}
      {error && <div className="lb-error" role="alert">{error}</div>}
      {total === null && !error && <p className="lb-quiet">جارٍ التحميل…</p>}
      {total === 0 && <p className="lb-quiet">{book.problem || 'لم يُقرأ نص الكتاب بعد. أعد فتحه بعد قليل.'}</p>}
      {range.from > 0 && total > 0 && (
        <button type="button" className="lb-btn lb-more" onClick={() => { const from = Math.max(0, range.from - PAGE); load(from, range.from - from, true); }}>ما قبله</button>
      )}
      <div className="lb-text">
        {passages.map(p => (
          <div key={p.passage_id} ref={at > 0 && p.position === at ? target : null} className={at > 0 && p.position === at ? 'hit' : ''}>
            {p.text.split('\n').map((line, i) => (line === p.chapter ? <h3 key={i}>{line}</h3> : <p key={i}>{line}</p>))}
          </div>
        ))}
      </div>
      {total !== null && range.to < total && (
        <button type="button" className="lb-btn lb-more" onClick={() => load(range.to, PAGE)}>المزيد</button>
      )}
    </Dialog>
  );
}
