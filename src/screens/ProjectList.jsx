import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useTheme, VISIONS } from '../theme';
import { listLibrary, deleteLibraryBook, processBook } from '../api/localApi';
import { listProjects, createProject, deleteProject, renameProject, updateProjectQuote, touchProject } from '../api/projects';
import { toArabicDigits } from '../utils';
import { ECHO_LINES } from '../data/echoLines';
import HelperGate, { HelperConnectButton } from '../components/HelperGate';
import '../styles/projectlist.css';
import '../styles/login.css';

const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const fmtDate = (ts) => {
  const d = new Date(ts);
  return `${toArabicDigits(d.getDate())} ${MONTHS[d.getMonth()]} ${toArabicDigits(d.getFullYear())}`;
};
const relTime = (ts) => {
  const diff = Date.now() - ts;
  if (diff < 60000) return 'قبل لحظات';
  if (diff < 3600000) return `قبل ${toArabicDigits(Math.floor(diff / 60000))} دقيقة`;
  if (diff < 86400000) return `قبل ${toArabicDigits(Math.floor(diff / 3600000))} ساعة`;
  return fmtDate(ts);
};

const getRandomLine = () => ECHO_LINES[Math.floor(Math.random() * ECHO_LINES.length)];

const getBookCountLabel = (count) => {
  if (count === 0) return 'لا كتب';
  if (count === 1) return 'كتاب واحد';
  if (count === 2) return 'كتابان';
  if (count >= 3 && count <= 10) return `${toArabicDigits(count)} كتب`;
  return `${toArabicDigits(count)} كتابًا`;
};

export default function ProjectList() {
  const navigate = useNavigate();
  const { user, logout, isOnline } = useApp();
  const { theme, vision, setTheme, setVision } = useTheme();

  const [projects, setProjects] = useState([]);
  const [counts, setCounts] = useState({});

  const [randomFallbackLine] = useState(() => getRandomLine());
  const [tempShuffleLine, setTempShuffleLine] = useState(null);

  const [isEditingQuote, setIsEditingQuote] = useState(false);
  const [quoteInput, setQuoteInput] = useState('');

  const [renamingId, setRenamingId] = useState(null);
  const [renameVal, setRenameVal] = useState('');

  const [library, setLibrary] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const [tab, setTab] = useState('projects');
  const [searchQuery, setSearchQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newQuote, setNewQuote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leafOpen, setLeafOpen] = useState(false);

  const visionRef = useRef(null);

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [p, l] = await Promise.all([
        listProjects(user.id),
        listLibrary(user.id)
      ]);

      const sorted = [...(p || [])].sort((a, b) => b.lastEdited - a.lastEdited);
      setProjects(sorted);
      setLibrary(l || []);

      const cMap = {};
      sorted.forEach(proj => { cMap[proj.id] = proj.fileCount ?? 0; });
      setCounts(cMap);
    } catch (err) {
      setError(err?.message || 'تعذّر تحميل البيانات');
    }
  }, [user?.id]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (!leafOpen) return;
    const down = (e) => { if (visionRef.current && !visionRef.current.contains(e.target)) setLeafOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setLeafOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [leafOpen]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true); setError('');
    try {
      await createProject(user.id, newName.trim(), newQuote);
      setNewName('');
      setNewQuote('');
      setCreating(false);
      await loadData();
    } catch (err) {
      setError(err?.message || 'تعذّر إنشاء المشروع');
    } finally { setBusy(false); }
  };

  const handleDelete = async (projectId, e) => {
    e.stopPropagation();
    if (!window.confirm('هل تريد حذف هذا المشروع؟')) return;
    setBusy(true); setError('');
    try {
      await deleteProject(user.id, projectId);
      await loadData();
    } catch (err) {
      setError(err?.message || 'تعذّر حذف المشروع');
    } finally { setBusy(false); }
  };

  const startRename = (p, e) => {
    e.stopPropagation();
    setRenamingId(p.id);
    setRenameVal(p.name);
  };

  const cancelRename = () => { setRenamingId(null); setRenameVal(''); };

  const commitRename = async (p) => {
    if (renamingId !== p.id) return;
    const name = renameVal.trim();
    setRenamingId(null);
    setRenameVal('');
    if (!name || name === p.name) return;
    setBusy(true); setError('');
    try {
      await renameProject(user.id, p.id, name);
      await loadData();
    } catch (err) {
      setError(err?.message || 'تعذّر تغيير الاسم');
    } finally { setBusy(false); }
  };

  const handleFileSelect = async (files) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setBusy(true); setError('');
    try {
      const bookData = {
        title: file.name.replace(/\.[^/.]+$/, ''),
        author: '',
        era: '',
        type: 'pdf',
        size: `${(file.size / 1024 / 1024).toFixed(1)} م.ب`,
        isCopyrighted: false,
        content: null
      };
      await processBook(
        { cloudUserId: user.id, book: bookData },
        { onStep: () => {}, onProgress: () => {} }
      );
      await loadData();
    } catch (err) {
      setError(err?.message || 'تعذّر معالجة الملف');
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteBook = async (bookId, e) => {
    e.stopPropagation();
    if (!window.confirm('هل تريد حذف هذا الكتاب من المكتبة؟')) return;
    setBusy(true);
    try {
      await deleteLibraryBook(user.id, bookId);
      await loadData();
    } catch (err) {
      setError(err?.message || 'تعذّر حذف الكتاب');
    } finally { setBusy(false); }
  };

  const handleDragOver = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (e) => { e.preventDefault(); setIsDragging(false); };
  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) handleFileSelect(e.dataTransfer.files);
  };

  const openProject = (projectId) => {
    touchProject(projectId).catch(() => {});
    navigate(`/workspace/${projectId}`);
  };

  const topProject = projects[0];
  const hasProjects = projects.length > 0;

  let displayedSentence = '';
  let currentProjectHasCustomQuote = false;

  if (hasProjects && topProject.quote && topProject.quote.trim() !== '') {
    displayedSentence = topProject.quote;
    currentProjectHasCustomQuote = true;
  } else if (tempShuffleLine) {
    displayedSentence = tempShuffleLine;
  } else {
    displayedSentence = randomFallbackLine;
  }

  const startEditQuote = () => {
    if (!topProject) return;
    setQuoteInput(topProject.quote || '');
    setIsEditingQuote(true);
  };
  const cancelEditQuote = () => { setIsEditingQuote(false); setQuoteInput(''); };
  const saveQuote = async () => {
    if (!topProject) return;
    setBusy(true);
    try {
      await updateProjectQuote(user.id, topProject.id, quoteInput);
      await loadData();
      setIsEditingQuote(false);
      setQuoteInput('');
      setTempShuffleLine(null);
    } catch (err) {
      setError(err?.message || 'تعذّر حفظ الاقتباس');
    } finally { setBusy(false); }
  };
  const shuffleHero = () => setTempShuffleLine(getRandomLine());

  const filteredProjects = projects.filter(p => p.name.includes(searchQuery) || searchQuery === '');
  const filteredLibrary = library.filter(b =>
    b.title.includes(searchQuery) || (b.author && b.author.includes(searchQuery)) || searchQuery === ''
  );

  const current = VISIONS.find(v => v.id === vision) || VISIONS[0];
  const avatarLetter = (user?.displayName || user?.username || '?')[0];

  return (
    <div className="pl-room echo-themed" data-theme={theme} data-vision={vision}>
      {/* shared topbar — identical to login */}
      <div className="bar">
        <span className="st"><i className="dot" />{isOnline ? 'متصل' : 'غير متصل'}</span>
        <div className="ctl">
          <HelperConnectButton className="st" />

          <span className="vwrap" ref={visionRef}>
            <button
              type="button"
              className={`st${vision !== 'none' ? ' on' : ''}`}
              onClick={() => setLeafOpen(v => !v)}
              aria-expanded={leafOpen}
              aria-haspopup="dialog"
            >
              {vision === 'none' ? 'ملاءمة الألوان' : current.label}
            </button>
            {leafOpen && (
              <div className="leaf" role="dialog" aria-label="ملاءمة الألوان">
                <h4>ملاءمة الألوان</h4>
                <p>يُطبَّق فوق المظهر الفاتح أو الداكن، ويُحفظ على هذا المتصفح.</p>
                {VISIONS.map(v => (
                  <label key={v.id}>
                    <input type="radio" name="pl-vision" checked={vision === v.id} onChange={() => setVision(v.id)} />
                    <span>{v.label}<small>{v.hint}</small></span>
                    <span className="sw" aria-hidden="true">{v.swatch.map(c => <i key={c} style={{ background: c }} />)}</span>
                  </label>
                ))}
              </div>
            )}
          </span>
          <div className="seg" role="group" aria-label="المظهر">
            <button type="button" className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>داكن</button>
            <button type="button" className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>فاتح</button>
          </div>
        </div>
      </div>

      <HelperGate>
        <div className="pl-layout">
          <aside className="pl-sidebar">
            <div className="pl-brand"><span className="pl-wordmark">صدى</span></div>

            <nav className="pl-nav">
              <button className={`pl-nav-item${tab === 'projects' ? ' active' : ''}`} onClick={() => setTab('projects')}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
                <span>المشاريع</span>
              </button>
              <button className={`pl-nav-item${tab === 'library' ? ' active' : ''}`} onClick={() => setTab('library')}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
                <span>المكتبة</span>
              </button>
            </nav>

            <div className="pl-footer">
              <div className="pl-user-info">
                <div className="pl-avatar">{avatarLetter}</div>
                <span className="pl-user-name">{user?.displayName || user?.username}</span>
              </div>
              <button className="pl-logout-btn" onClick={() => logout(false)} aria-label="تسجيل الخروج">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
              </button>
            </div>
          </aside>

          <main className="pl-main">
            <h1 className="pl-page-title">{tab === 'projects' ? 'المشاريع' : 'المكتبة'}</h1>

            {error && <div className="pl-alert">{error}</div>}

            {tab === 'projects' && (
              <>
                <section className="pl-hero-container">
                  <div className="pl-hero-bg">
                    <div className="pl-hero-icons">
                      {hasProjects && (
                        <button className="pl-icon-btn" title="تعديل اقتباس المشروع" onClick={startEditQuote}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                        </button>
                      )}
                      {hasProjects && !currentProjectHasCustomQuote && (
                        <button className="pl-icon-btn" title="جملة عشوائية مؤقتة" onClick={shuffleHero}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="16" y="16" width="4" height="4" rx="1"/><rect x="4" y="4" width="4" height="4" rx="1"/><line x1="14" y1="14" x2="20" y2="20"/><line x1="10" y1="10" x2="4" y2="4"/></svg>
                        </button>
                      )}
                    </div>

                    {isEditingQuote && (
                      <div className="pl-hero-edit-overlay">
                        <textarea
                          autoFocus
                          className="pl-hero-textarea"
                          value={quoteInput}
                          onChange={(e) => setQuoteInput(e.target.value.slice(0, 120))}
                          placeholder="اكتب اقتباسًا لهذا المشروع (اختياري)"
                          maxLength={120}
                        />
                        <div className="pl-hero-edit-actions">
                          <span className="pl-char-count">{quoteInput.length}/120</span>
                          <button className="pl-btn-cancel" onClick={cancelEditQuote}>إلغاء</button>
                          <button className="pl-btn-save" onClick={saveQuote} disabled={busy}>حفظ</button>
                        </div>
                      </div>
                    )}

                    <div className="pl-hero-lines">
                      <div className="pl-hero-line l1">{displayedSentence}</div>
                      <div className="pl-hero-line l2">{displayedSentence}</div>
                      <div className="pl-hero-line l3">{displayedSentence}</div>
                    </div>

                    {hasProjects ? (
                      <button className="pl-resume-float" onClick={() => openProject(topProject.id)}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                        تابع «{topProject.name}»
                      </button>
                    ) : (
                      <div className="pl-empty-hint">ابدأ بمشروعك الأول</div>
                    )}
                  </div>
                </section>

                <div className="pl-toolbar-row">
                  <div className="pl-search-box">
                    <svg className="pl-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    <input
                      type="text"
                      placeholder="ابحث…"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-search-input"
                    />
                  </div>

                  {!creating && (
                    <button className="pl-new-project-btn" onClick={() => setCreating(true)}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                      مشروع جديد
                    </button>
                  )}

                  {creating && (
                    <form onSubmit={handleCreate} className="pl-create-inline-full">
                      <div className="pl-create-fields">
                        <input autoFocus type="text" placeholder="اسم المشروع" value={newName} onChange={(e) => setNewName(e.target.value)} disabled={busy} required />
                        <input type="text" placeholder="اقتباس اختياري (Max 120)" value={newQuote} onChange={(e) => setNewQuote(e.target.value.slice(0, 120))} maxLength={120} disabled={busy} />
                      </div>
                      <div className="pl-create-buttons">
                        <button type="submit" disabled={busy || !newName.trim()}>إنشاء</button>
                        <button type="button" onClick={() => { setCreating(false); setNewName(''); setNewQuote(''); }}>إلغاء</button>
                      </div>
                    </form>
                  )}
                </div>

                {filteredProjects.length === 0 ? (
                  <div className="pl-grid-empty">لا توجد مشاريع مطابقة للبحث.</div>
                ) : (
                  <div className="pl-grid">
                    {filteredProjects.map(p => (
                      <article key={p.id} className="pl-card" onClick={() => openProject(p.id)}>
                        <div className="pl-card-content">
                          {renamingId === p.id ? (
                            <input
                              autoFocus
                              className="pl-card-ren-input"
                              value={renameVal}
                              maxLength={120}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setRenameVal(e.target.value)}
                              onBlur={() => commitRename(p)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename(p);
                                if (e.key === 'Escape') cancelRename();
                              }}
                            />
                          ) : (
                            <h3 className="pl-card-title">{p.name}</h3>
                          )}
                          <div className="pl-card-meta">
                            <span>{counts[p.id] === 0 ? 'لا ملفات بعد' : `${toArabicDigits(counts[p.id] || 0)} ملفات`}</span>
                            <span>·</span>
                            <span>{relTime(p.lastEdited)}</span>
                          </div>
                        </div>
                        <button className="pl-card-ren" onClick={(e) => startRename(p, e)} aria-label="إعادة تسمية">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                        </button>
                        <button className="pl-card-del" onClick={(e) => handleDelete(p.id, e)} aria-label="حذف">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}

            {tab === 'library' && (
              <div className="pl-library-container">
                <div
                  className={`pl-add-strip ${isDragging ? 'dragging' : ''}`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <div className="pl-strip-content">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
                    <span>
                      اسحب كتابًا إلى الرف أو{' '}
                      <button className="pl-browse-link" onClick={() => fileInputRef.current?.click()} disabled={busy}>تصفّح</button>
                    </span>
                    <input type="file" ref={fileInputRef} className="pl-hidden-input" accept=".pdf,.epub,.txt" onChange={(e) => handleFileSelect(e.target.files)} />
                  </div>
                  <span className="pl-strip-note">أضف فقط ملفات لديك الحق في استخدامها</span>
                </div>

                {library.length === 0 && !isDragging ? (
                  <div className="pl-library-empty-msg">رفّك فارغ، ابدأ بإضافة كتاب</div>
                ) : (
                  <>
                    <div className="pl-lib-toolbar">
                      <div className="pl-search-box">
                        <svg className="pl-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                        <input type="text" placeholder="ابحث في الكتب…" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-search-input" />
                      </div>
                      <span className="pl-book-count">{getBookCountLabel(filteredLibrary.length)}</span>
                    </div>

                    <div className="pl-books-grid">
                      {filteredLibrary.map(book => {
                        const chips = [];
                        if (book.type) chips.push({ label: book.type, type: 'type' });
                        if (book.genres && Array.isArray(book.genres)) {
                          book.genres.forEach(g => chips.push({ label: g.genre || g, type: 'genre' }));
                        }
                        return (
                          <article key={book.id} className="pl-book-card">
                            <div className="pl-book-cover">
                              <span className="pl-cover-title">{book.title}</span>
                              <button className="pl-book-del" onClick={(e) => handleDeleteBook(book.id, e)} aria-label="حذف الكتاب">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                              </button>
                            </div>
                            <div className="pl-book-info">
                              <h3 className="pl-book-title">{book.title}</h3>
                              {book.author && <p className="pl-book-author">{book.author}</p>}
                              {chips.length > 0 && (
                                <div className="pl-book-chips">
                                  {chips.map((chip, idx) => <span key={idx} className={`pl-chip ${chip.type}`}>{chip.label}</span>)}
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </main>
        </div>
      </HelperGate>
    </div>
  );
}