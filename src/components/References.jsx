import { useEffect, useState } from 'react';
import { MAX_REFS, findReferences, listBooks } from '../api/library';
import { listProjects } from '../api/projects';
import { toArabicDigits } from '../utils';

/* What the assistant may lean on: passages the writer picks from their books and projects.
   The search runs on this computer; only what is picked goes with the request. */
export default function References({ userId, projectId, refs, onToggle, onClear, nearest, text, hide }) {
  const [books, setBooks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [scope, setScope] = useState('all');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const what = query.trim() || text;

  useEffect(() => {
    listBooks(userId).then(setBooks).catch(() => {});
    listProjects(userId).then(setProjects).catch(() => {});
  }, [userId]);

  const search = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { setFound(await findReferences(userId, what, { scope, hide })); }
    catch (err) { setError(err?.message || 'تعذّر البحث'); }
    setBusy(false);
  };

  return (
    <div className="as-refs">
      {refs.length === 0
        ? <p>إن لم تختر، نأخذ أقرب {toArabicDigits(nearest)} مقاطع إلى نصك من كتبك ومشاريعك.</p>
        : (
          <>
            <div className="as-refhead"><b>مراجعك ({toArabicDigits(refs.length)} من {toArabicDigits(MAX_REFS)})</b><button type="button" className="as-btn" onClick={onClear}>أفرغها</button></div>
            <ul>
              {refs.map(r => (
                <li key={r.key}>
                  <div><small>{r.own ? 'من كتابتك · ' : ''}{r.label}</small><p>{r.text}</p></div>
                  <button type="button" className="as-forget" onClick={() => onToggle(r)} aria-label="إزالة المرجع" title="إزالة">×</button>
                </li>
              ))}
            </ul>
          </>
        )}
      <details>
        <summary>اختر المراجع بنفسك</summary>
        <form onSubmit={search}>
          <select value={scope} onChange={(e) => { setScope(e.target.value); setFound(null); }} aria-label="أين نبحث">
            <option value="all">كل كتبي ومشاريعي</option>
            <option value={`p${projectId}`}>هذا المشروع</option>
            <option value="writing">كل مشاريعي</option>
            <option value="books">كل كتبي</option>
            {projects.length > 1 && <optgroup label="مشروع">{projects.filter(p => String(p.id) !== String(projectId)).map(p => <option key={p.id} value={`p${p.id}`}>{p.name}</option>)}</optgroup>}
            {books.length > 0 && <optgroup label="كتاب">{books.map(b => <option key={b.id} value={`b${b.id}`}>{b.title}</option>)}</optgroup>}
          </select>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="عمّ تبحث؟ أو اتركه لنبحث بنصك" aria-label="عمّ تبحث" />
          <button type="submit" className="as-btn" disabled={busy || !what}>{busy ? 'نبحث…' : 'ابحث'}</button>
        </form>
        {error && <div className="lb-error" role="alert">{error}</div>}
        {found?.length === 0 && <p>لم نجد مقاطع هنا.</p>}
        {found?.length > 0 && (
          <ul>
            {found.map(r => {
              const chosen = refs.some(x => x.key === r.key);
              return (
                <li key={r.key}>
                  <label>
                    <input type="checkbox" checked={chosen} disabled={!chosen && refs.length >= MAX_REFS} onChange={() => onToggle(r)} />
                    <span><small>{r.own ? 'من كتابتك · ' : ''}{r.label}</small><p>{r.text}</p></span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </details>
    </div>
  );
}
