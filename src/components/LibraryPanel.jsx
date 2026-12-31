import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Dialog from './Dialog';
import LibraryReader from './LibraryReader';
import { ExportBooksDialog, ImportButton } from './Transfer';
import {
  listBooks, kindName, addBook, deleteBook, retryBook, searchLibrary, getModel, downloadModel, isWorking, BOOK_TYPES
} from '../api/library';
import { toArabicDigits } from '../utils';

const countLabel = (n) =>
  n === 0 ? 'لا كتب' : n === 1 ? 'كتاب واحد' : n === 2 ? 'كتابان' : n <= 10 ? `${toArabicDigits(n)} كتب` : `${toArabicDigits(n)} كتابًا`;

const megabytes = (n) => toArabicDigits(Math.round(n / 1e6));

const statusOf = (b) => ({
  queued: 'في الانتظار…',
  extracting: 'قراءة النص…',
  waiting_model: 'جاهز للقراءة',
  embedding: `تجهيز البحث ${toArabicDigits(b.progress)}٪`
}[b.status] || '');

const SCOPES = [
  { id: 'all', label: 'الكل', sources: ['books', 'writing'] },
  { id: 'books', label: 'الكتب', sources: ['books'] },
  { id: 'writing', label: 'كتاباتي', sources: ['writing'] }
];

/* The search model is downloaded only when the user asks for it. */
function ModelBanner({ model, onChange }) {
  const [error, setError] = useState('');
  if (!model || model.state === 'ready') return null;
  const percent = Math.floor((model.downloaded_bytes / model.total_bytes) * 100);
  const start = async () => {
    setError('');
    try { onChange(await downloadModel()); } catch (err) { setError(err?.message || 'تعذّر بدء التنزيل'); }
  };
  return (
    <div className="lb-model">
      {model.state === 'downloading' ? (
        <>
          <div>
            <b>جارٍ تنزيل نموذج البحث</b>
            <p>{megabytes(model.downloaded_bytes)} من {megabytes(model.total_bytes)} م.ب. يمكنك متابعة العمل، وستُجهَّز كتبك تلقائيًا بعده.</p>
          </div>
          <div className="lb-bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%` }} /></div>
        </>
      ) : (
        <>
          <div>
            <b>{model.state === 'failed' ? 'توقف تنزيل نموذج البحث' : 'ابحث في كتبك بالمعنى، لا بالكلمات فقط'}</b>
            <p>{error || (model.state === 'failed'
              ? 'تحقق من الاتصال ثم تابع من حيث توقف.'
              : `يحتاج البحث إلى نموذج يُنزَّل مرة واحدة (${megabytes(model.total_bytes)} م.ب)، ثم يعمل على جهازك دون اتصال ولا تغادره كتبك.`)}</p>
          </div>
          <button type="button" className="lb-btn main" onClick={start}>{model.state === 'failed' ? 'متابعة التنزيل' : 'تنزيل النموذج'}</button>
        </>
      )}
    </div>
  );
}

export default function LibraryPanel({ userId, onImport, reloadKey }) {
  const [books, setBooks] = useState(null);
  const [model, setModel] = useState(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);   // null: showing the shelf
  const [scope, setScope] = useState('all');
  const [searching, setSearching] = useState(false);
  const [uploading, setUploading] = useState('');
  const [problems, setProblems] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [exporting, setExporting] = useState(false);
  const navigate = useNavigate();
  const input = useRef(null);
  const searchSeq = useRef(0);

  const report = (text) => setProblems(prev => [...prev, text]);

  const load = useCallback(async () => {
    try {
      const [b, m] = await Promise.all([listBooks(userId), getModel()]);
      setBooks(b);
      setModel(m);
    } catch (err) {
      setBooks(prev => prev ?? []);
      setProblems([err?.status === 404 ? 'المساعد المحلي قديم. حدّثه ثم شغّله من جديد لاستخدام المكتبة.' : (err?.message || 'تعذّر تحميل المكتبة')]);
    }
  }, [userId]);

  useEffect(() => { load(); }, [load, reloadKey]);

  /* Follow the helper only while it has something to do. */
  const quick = model?.state === 'downloading' || (books || []).some(isWorking);
  const busy = quick || (books || []).some(b => b.classifying);
  useEffect(() => {
    if (!busy) return undefined;
    const timer = setTimeout(load, quick ? 1500 : 6000);
    return () => clearTimeout(timer);
  }, [busy, books, model, load]);

  const addFiles = async (files) => {
    const list = Array.from(files || []);
    if (list.length === 0 || uploading) return;
    setProblems([]);
    const archive = list.find(f => f.name.toLowerCase().endsWith('.echo'));
    if (archive) { onImport(archive); return; }
    for (const f of list) {
      if (!BOOK_TYPES.includes(f.name.split('.').pop().toLowerCase())) {
        report(`«${f.name}»: الأنواع المقبولة هي PDF وWord وEPUB وTXT وMD.`);
        continue;
      }
      setUploading(f.name);
      try { await addBook(userId, f); await load(); }
      catch (err) { report(`«${f.name}»: ${err?.message || 'تعذّرت الإضافة'}`); }
    }
    setUploading('');
  };

  const runSearch = async (e, inScope = scope) => {
    e?.preventDefault();
    const text = query.trim();
    if (!text) return;
    const seq = ++searchSeq.current;
    setSearching(true); setProblems([]);
    try {
      const r = await searchLibrary(userId, text, { sources: SCOPES.find(s => s.id === inScope).sources });
      if (seq === searchSeq.current) setResults({ text, ...r });
    } catch (err) { if (seq === searchSeq.current) setProblems([err?.message || 'تعذّر البحث']); }
    finally { if (seq === searchSeq.current) setSearching(false); }
  };

  const changeQuery = (value) => {
    setQuery(value);
    if (!value.trim()) { searchSeq.current++; setSearching(false); setResults(null); }
  };

  const confirmDelete = async () => {
    const book = deleting;
    setDeleting(null);
    try {
      await deleteBook(book.id);
      setResults(prev => prev && { ...prev, list: prev.list.filter(r => r.book_id !== book.id) });
      await load();
    } catch (err) { setProblems([err?.message || 'تعذّر الحذف']); }
  };

  const retry = async (book) => {
    try { await retryBook(book.id); await load(); } catch (err) { setProblems([err?.message || 'تعذّرت المحاولة']); }
  };

  const openAt = (r) => {
    if (r.own) { navigate(`/workspace/${r.project_id}`, { state: { nodeId: r.node_id, paragraph: r.text } }); return; }
    const book = books.find(b => b.id === r.book_id);
    if (book) setReading({ book, at: r.position });
  };

  const shown = (books || []).filter(b => !query.trim() || b.title.includes(query.trim()) || b.author.includes(query.trim()));

  return (
    <div className="pl-library-container">
      <div
        className={`pl-add-strip ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
      >
        <div className="pl-strip-content">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
          {uploading ? <span role="status">جارٍ إضافة «{uploading}»…</span> : (
            <span>اسحب كتبًا إلى الرف أو <button type="button" className="pl-browse-link" onClick={() => input.current?.click()}>تصفّح</button></span>
          )}
          <input type="file" multiple ref={input} className="pl-hidden-input" accept=".pdf,.docx,.epub,.txt,.md,.echo" onChange={(e) => { const f = Array.from(e.target.files); e.target.value = ''; addFiles(f); }} />
        </div>
        <span className="pl-strip-note">أضف فقط ملفات لديك الحق في استخدامها</span>
      </div>

      {problems.length > 0 && (
        <div className="lb-error" role="alert">
          <div>{problems.map((p, i) => <p key={i}>{p}</p>)}</div>
          <button type="button" className="lb-x" onClick={() => setProblems([])} aria-label="إخفاء">×</button>
        </div>
      )}

      <ModelBanner model={model} onChange={setModel} />

      <div className="pl-lib-toolbar">
        <form className="pl-search-box lb-search" onSubmit={runSearch} role="search">
          <svg className="pl-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
          <input type="search" placeholder="عنوان كتاب، أو فكرة في كتبك وكتاباتك ثم Enter" aria-label="البحث في المكتبة" value={query} onChange={(e) => changeQuery(e.target.value)} className="pl-search-input" />
        </form>
        <div className="lb-actions">
          <span className="pl-book-count">{books && countLabel(books.length)}</span>
          <ImportButton onFile={onImport} />
          <button type="button" className="lb-btn" onClick={() => setExporting(true)} disabled={!books?.length}>تصدير</button>
        </div>
      </div>

      {searching && <p className="lb-quiet" role="status">جارٍ البحث…</p>}

      {!searching && results && (
        <section className="lb-results" aria-label="نتائج البحث">
          <div className="lb-rhead">
            <span>{results.list.length === 0 ? 'لا نتائج.' : results.byMeaning ? `الأقرب إلى «${results.text}»` : `مقاطع فيها كلمات من «${results.text}»`}</span>
            <button type="button" className="lb-link" onClick={() => changeQuery('')}>العودة إلى الرف</button>
          </div>
          <div className="lb-scope" role="group" aria-label="أين نبحث">
            {SCOPES.map(s => (
              <button type="button" key={s.id} className="lb-btn" aria-pressed={scope === s.id} onClick={() => { setScope(s.id); runSearch(null, s.id); }}>{s.label}</button>
            ))}
          </div>
          {results.preparing > 0 && <p className="lb-quiet">ما زال جزء من كتاباتك يُجهَّز للبحث بالمعنى. أعد البحث بعد قليل لنتائج أكمل.</p>}
          {results.list.map(r => (
            <button type="button" key={r.key} className="lb-result-card" onClick={() => openAt(r)}>
              <span className="lb-source">{r.own ? 'من كتابتك · ' : ''}{r.label}</span>
              <span className="lb-passage">{r.text}</span>
              {r.kind && <span className="lb-source">{kindName(r.kind)}</span>}
            </button>
          ))}
        </section>
      )}

      {!searching && !results && books && (
        books.length === 0 ? <div className="pl-library-empty-msg">رفّك فارغ، ابدأ بإضافة كتاب</div>
          : shown.length === 0 ? <div className="pl-library-empty-msg">لا كتاب بهذا العنوان. اضغط Enter للبحث داخل كتبك وكتاباتك.</div>
          : (
            <div className="pl-books-grid">
              {shown.map(book => (
                <article key={book.id} className="pl-book-card">
                  <div className="pl-book-cover">
                    <button type="button" className="lb-cover" onClick={() => setReading({ book, at: 0 })} aria-label={`قراءة ${book.title}`}>
                      <span className="pl-cover-title">{book.title}</span>
                    </button>
                    {book.status === 'embedding' && <div className="lb-bar on-cover"><i style={{ width: `${book.progress}%` }} /></div>}
                    <button type="button" className="pl-book-del" onClick={() => setDeleting(book)} aria-label={`حذف ${book.title}`}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
                    </button>
                  </div>
                  <div className="pl-book-info">
                    <h3 className="pl-book-title">{book.title}</h3>
                    {book.author && <p className="pl-book-author">{book.author}</p>}
                    {(book.kinds || book.classifying) && <p className="lb-status" title="بحسب المصنّف، من مقاطع الكتاب كلها">{kindName(book.kinds)}{book.classifying ? `${book.kinds ? ' · ' : ''}يُصنَّف ${toArabicDigits(book.classified)}٪` : ''}</p>}
                    {statusOf(book) && <p className="lb-status">{statusOf(book)}</p>}
                    {book.problem && <p className="lb-status bad">{book.problem} <button type="button" className="lb-link" onClick={() => retry(book)}>أعد المحاولة</button></p>}
                  </div>
                </article>
              ))}
            </div>
          )
      )}

      {reading && (
        <LibraryReader key={`${reading.book.id}-${reading.at}`} book={reading.book} at={reading.at} onClose={() => setReading(null)} onChanged={load} />
      )}
      {exporting && <ExportBooksDialog books={books} userId={userId} onClose={() => setExporting(false)} />}
      {deleting && (
        <Dialog
          title="حذف الكتاب"
          onClose={() => setDeleting(null)}
          footer={<>
            <button type="button" className="lb-btn" onClick={() => setDeleting(null)}>إلغاء</button>
            <button type="button" className="lb-btn main" onClick={confirmDelete}>حذف</button>
          </>}
        >
          <p className="lb-result">سيُحذف «{deleting.title}» ونصه من مكتبتك على هذا الجهاز. لا يمكن التراجع.</p>
        </Dialog>
      )}
    </div>
  );
}
