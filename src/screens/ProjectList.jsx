import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import {
  listProjects, createProject, deleteProject,
  listLibrary, deleteLibraryBook,
  processBook, PROCESS_STEPS
} from '../api';
import { getRelativeTime, toArabicDigits } from '../utils';
import DeskBar from '../components/DeskBar';
import ProjectRow from '../components/ProjectRow';
import BookRow, { bookCountLabel } from '../components/BookRow';
import DropShelf from '../components/DropShelf';
import BookReader from '../components/BookReader';
import ConfirmDialog from '../components/ConfirmDialog';
import '../styles/desk.css';

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

const todayLine = () => {
  const d = new Date();
  return `${DAYS[d.getDay()]}، ${toArabicDigits(d.getDate())} ${MONTHS[d.getMonth()]} ${toArabicDigits(d.getFullYear())}`;
};

const projectCountLabel = (n) =>
  n === 0 ? 'لا مشاريع بعد'
  : n === 1 ? 'مشروع واحد'
  : n === 2 ? 'مشروعان'
  : `${toArabicDigits(n)} مشاريع`;

const Mark = () => (
  <span className="mark" aria-hidden="true">
    <svg width="26" height="26" viewBox="0 0 40 40" fill="none">
      <path d="M18 8.5 L24.6 22 L18 30.5 L11.4 22 Z" stroke="var(--on-indigo)" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M18 14.6 V23.4" stroke="var(--on-indigo)" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M27.4 13.6 A 8.6 8.6 0 0 1 27.4 26.4" stroke="var(--mark-arc)" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M31.8 10.2 A 13 13 0 0 1 31.8 29.8" stroke="var(--mark-arc)" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
    </svg>
  </span>
);

const readText = (file) => new Promise((resolve) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result || ''));
  r.onerror = () => resolve('');
  r.readAsText(file);
});

export default function ProjectList() {
  const { user } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [projects, setProjects] = useState([]);
  const [library, setLibrary] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newName, setNewName] = useState('');
  const [newErr, setNewErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState(location.state?.banner || '');
  const [readerBook, setReaderBook] = useState(null);
  const [confirmReq, setConfirmReq] = useState(null);

  const previewUrls = useRef({});

  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const [p, l] = await Promise.all([listProjects(user.id), listLibrary(user.id)]);
        if (!alive) return;
        setProjects(p); setLibrary(l); setError('');
      } catch {
        if (alive) setError('تعذّر تحميل بياناتك');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [user?.id]);

  const refresh = async () => {
    const [p, l] = await Promise.all([listProjects(user.id), listLibrary(user.id)]);
    setProjects(p); setLibrary(l);
  };

  const askConfirm = (req) => setConfirmReq(req);

  const patchJob = (key, patch) => {
    setJobs(prev => prev.map(j => (j.key === key ? { ...j, ...patch } : j)));
  };

  const runJob = async (job) => {
    patchJob(job.key, { status: 'working', step: 0, progress: 0, error: '' });
    try {
      const created = await processBook(
        { cloudUserId: user.id, book: job.payload },
        {
          onStep: (i) => patchJob(job.key, { step: i }),
          onProgress: (p) => patchJob(job.key, { progress: p })
        }
      );
      if (job.url) previewUrls.current[created.id] = job.url;
      setJobs(prev => prev.filter(j => j.key !== job.key));
      await refresh();
    } catch (err) {
      patchJob(job.key, { status: 'error', error: err?.message || 'تعذّرت معالجة الملف' });
    }
  };

  const submitProject = async (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) { setNewErr('اكتب اسمًا للمشروع أولًا'); return; }
    setBusy(true); setNewErr('');
    try {
      const created = await createProject(user.id, name);
      setNewName('');
      navigate(`/workspace/${created.id}`);
    } catch (err) {
      setNewErr(err?.message || 'تعذّر إنشاء المشروع');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProject = (project) => {
    askConfirm({
      title: 'حذف المشروع',
      body: `سيُحذف مشروع «${project.name}» بكل ملفاته ولقطاته. لا يمكن التراجع عن هذه الخطوة.`,
      confirmLabel: 'حذف المشروع',
      onConfirm: async () => {
        try {
          await deleteProject(user.id, project.id);
          await refresh();
        } catch { setError('تعذّر حذف المشروع'); }
      }
    });
  };

  const handleFiles = async (files) => {
    for (const f of files) {
      const ext = f.name.split('.').pop().toLowerCase();
      if (!['pdf', 'txt', 'epub'].includes(ext)) { setError('يُقبل PDF أو TXT أو EPUB فقط'); continue; }

      let content = null;
      let url = null;
      if (ext === 'txt') {
        let text = await readText(f);
        if (text.length > 300000) text = `${text.slice(0, 300000)}\n\n[… تم اقتطاع بقية النص في النسخة التجريبية]`;
        content = text;
      } else {
        url = URL.createObjectURL(f);
      }

      const job = {
        key: `${f.name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: f.name.replace(/\.[^.]+$/, ''),
        type: ext,
        step: 0,
        progress: 0,
        status: 'working',
        error: '',
        url,
        payload: {
          title: f.name.replace(/\.[^.]+$/, ''),
          author: 'غير محدد',
          era: 'معاصر',
          isCopyrighted: false,
          size: `${toArabicDigits((f.size / 1024 / 1024).toFixed(1))} م.ب`,
          type: ext,
          content
        }
      };

      setJobs(prev => [...prev, job]);
      runJob(job);
    }
  };

  const handleDeleteBook = (book) => {
    askConfirm({
      title: 'حذف الكتاب',
      body: `سيُحذف «${book.title}» من مكتبتك. لا يمكن التراجع عن هذه الخطوة.`,
      confirmLabel: 'حذف الكتاب',
      onConfirm: async () => {
        try {
          if (previewUrls.current[book.id]) { URL.revokeObjectURL(previewUrls.current[book.id]); delete previewUrls.current[book.id]; }
          await deleteLibraryBook(user.id, book.id);
          await refresh();
        } catch { setError('تعذّر حذف الكتاب'); }
      }
    });
  };

  return (
    <div className="room">
      <div className="room-grain" aria-hidden="true" />

      <DeskBar />

      <div className="dwrap" style={{ position: 'relative', zIndex: 2, paddingBottom: 110 }}>
        {banner && (
          <div className="page-banner" role="status">
            <span>{banner}</span>
            <button type="button" onClick={() => setBanner('')} aria-label="إغلاق">×</button>
          </div>
        )}

        {error && <div className="warning" role="alert" style={{ marginTop: 24 }}>{error}</div>}

        <header className="mast">
          <div className="lockup">
            <Mark />
            <span className="wordmark">صدى</span>
          </div>
          <p className="mast-sub">{todayLine()}</p>
        </header>

        <section className="sec" aria-label="المشاريع" style={{ marginTop: 36 }}>
          <div className="sec-head">
            <h2 className="sec-title">المشاريع</h2>
            <span className="sec-count">{projectCountLabel(projects.length)}</span>
          </div>
          <div className="sec-rule" aria-hidden="true" />

          <form className="compose" onSubmit={submitProject} noValidate>
            <div className="f-line-wrap" style={{ flex: 1, minHeight: 40 }}>
              <input
                className="f-line"
                type="text"
                value={newName}
                onChange={(e) => { setNewName(e.target.value); setNewErr(''); }}
                placeholder="ادخل اسم المشروع..."
                aria-label="اسم المشروع الجديد"
                style={{ minHeight: 40 }}
              />
            </div>
            <button type="submit" className="compose-link" disabled={busy}>
              {busy ? 'جارٍ الإنشاء' : 'إنشاء'}
            </button>
          </form>
          {newErr && <span className="compose-err">{newErr}</span>}

          <div className="entries">
            {loading ? (
              <div style={{ padding: '36px 6px', textAlign: 'center' }}><span className="loading-spinner" /></div>
            ) : projects.length === 0 ? (
              <p className="empty-q">لا توجد مشاريع بعد — اكتب اسم أول مشروع في السطر الأعلى.</p>
            ) : (
              projects.map(p => (
                <ProjectRow
                  key={p.id}
                  project={p}
                  onOpen={(proj) => navigate(`/workspace/${proj.id}`)}
                  onDelete={handleDeleteProject}
                />
              ))
            )}
          </div>
        </section>

        <section className="sec" aria-label="المكتبة">
          <div className="sec-head">
            <h2 className="sec-title">المكتبة</h2>
            <span className="sec-count">{bookCountLabel(library.length)}</span>
          </div>
          <div className="sec-rule" aria-hidden="true" />

          <DropShelf onFiles={handleFiles} />

          {jobs.length > 0 && (
            <div className="bench" aria-label="كتب قيد المعالجة">
              <div className="bench-head">على طاولة المعالجة</div>
              {jobs.map(j => (
                <div key={j.key} className={`job${j.status === 'error' ? ' err' : ''}`}>
                  <div className="job-top">
                    <span className="job-title">{j.title}</span>
                    {j.status === 'error' ? (
                      <button type="button" className="job-retry" onClick={() => runJob(j)}>إعادة المحاولة</button>
                    ) : (
                      <span className="job-step" role="status">
                        {PROCESS_STEPS[j.step]} · {toArabicDigits(j.progress)}٪
                      </span>
                    )}
                  </div>
                  <div className="job-meter" aria-hidden="true">
                    <i style={{ width: `${j.status === 'error' ? 100 : j.progress}%` }} />
                  </div>
                  {j.status === 'error' && <span className="job-err">{j.error}</span>}
                </div>
              ))}
            </div>
          )}

          {library.length > 0 && (
            <div className="shelf-grid">
              {library.map(b => (
                <BookRow
                  key={b.id}
                  book={b}
                  onDelete={handleDeleteBook}
                  onOpen={(book) => setReaderBook(book)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {readerBook && (
        <BookReader
          book={readerBook}
          previewUrl={previewUrls.current[readerBook.id] || null}
          onClose={() => setReaderBook(null)}
        />
      )}

      <ConfirmDialog
        open={!!confirmReq}
        title={confirmReq?.title}
        body={confirmReq?.body}
        confirmLabel={confirmReq?.confirmLabel}
        onConfirm={() => {
          const req = confirmReq;
          setConfirmReq(null);
          req?.onConfirm?.();
        }}
        onCancel={() => setConfirmReq(null)}
      />
    </div>
  );
}