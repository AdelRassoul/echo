import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { listAssistantActions, generateText, recommendBooks, findWebSnippet, dismissSuggestion, markSuggestionRegenerated } from '../api';
import { searchLibrary } from '../api/library';
import SnippetCard from './SnippetCard';
import BookRecommendation from './BookRecommendation';

const AssistantPanel = ({ nodeId, currentText, paragraphIndex, onAccepted, onClose }) => {
  const { user } = useApp();
  const navigate = useNavigate();

  const [actions, setActions] = useState([]);
  const [action, setAction] = useState(null);
  const [withSnippet, setWithSnippet] = useState(true);
  const [snippets, setSnippets] = useState([]);
  const [chosen, setChosen] = useState(null);
  const [books, setBooks] = useState([]);
  const [web, setWeb] = useState(null);
  const [suggestion, setSuggestion] = useState(null);
  const [editedText, setEditedText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    listAssistantActions().then(setActions).catch(() => setError('تعذّر تحميل الإجراءات'));
  }, []);

  const reset = () => { setAction(null); setSnippets([]); setChosen(null); setBooks([]); setWeb(null); setSuggestion(null); setError(''); };

  const run = async (a) => {
    setAction(a); setError(''); setLoading(true);
    try {
      if (!currentText?.trim()) { setError('اكتب نصاً في المحرر أولاً، أو حدّد فقرة'); setLoading(false); return; }

      if (a.id === 'recommend_book') {
        const [b, w] = await Promise.all([recommendBooks(currentText), findWebSnippet(currentText)]);
        setBooks(b); setWeb(w);
      } else if (a.id === 'library_inspiration' || (a.id === 'complete_text' && withSnippet)) {
        const found = await searchLibrary(user.id, currentText, 6);
        setSnippets(found.map(r => ({
          id: r.passage_id, text: r.text, title: r.title, author: r.author,
          source: [r.title, r.author, r.chapter].filter(Boolean).join(' · '), source_type: 'library', is_generated: 0
        })));
      } else {
        const g = await generateText(a.id, currentText);
        setSuggestion(g); setEditedText(g.text);
      }
    } catch (err) { setAction(null); setError(err?.message || 'حدث خطأ في تنفيذ الإجراء'); }
    finally { setLoading(false); }
  };

  const generateFromSnippet = async () => {
    if (!chosen) return;
    setLoading(true);
    try {
      const g = await generateText(action.id, currentText, chosen);
      setSuggestion(g); setEditedText(g.text);
    } catch { setError('حدث خطأ في التوليد'); }
    finally { setLoading(false); }
  };

  const regenerate = async () => {
    setLoading(true);
    try {
      if (suggestion?.id) await markSuggestionRegenerated(suggestion.id);
      const g = await generateText(action.id, currentText, chosen);
      setSuggestion(g); setEditedText(g.text);
    } catch { setError('حدث خطأ في إعادة التوليد'); }
    finally { setLoading(false); }
  };

  /* The document belongs to Workspace: hand the accepted text up so the
     auto_before_ai snapshot is taken before anything is applied. */
  const accept = async () => {
    setLoading(true);
    try {
      onAccepted(editedText, {
        paragraphIndex,
        source: suggestion?.source ?? null,
        isGenerated: suggestion?.is_generated ?? 1,
        edited: editedText !== suggestion?.text
      });
      onClose();
    } catch (err) { setError(err.message || 'حدث خطأ في القبول'); }
    finally { setLoading(false); }
  };

  /* The passage goes in word for word, always with its source. */
  const insertQuote = () => {
    const source = [chosen.title, chosen.author].filter(Boolean).join('، ');
    onAccepted(`«${chosen.text.replace(/\n+/g, ' ')}» (${source})`, { paragraphIndex, source: chosen.source, isGenerated: 0 });
    onClose();
  };

  const dismiss = async () => {
    if (suggestion?.id) await dismissSuggestion(suggestion.id);
    reset();
  };

  const addedBook = (title) => {
    navigate('/projects', { state: { banner: `تمت إضافة «${title}» إلى مكتبتك`, highlight: title } });
  };

  return (
    <div style={overlay}>
      <div className="card" style={{ maxWidth: '720px', width: '92%', maxHeight: '86vh', overflowY: 'auto', padding: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px' }}>
          <h2 style={{ fontSize: '23px', margin: 0 }}>المساعد</h2>
          <button onClick={onClose} style={closeBtn}>×</button>
        </div>

        {error && <div style={errorBox}>{error}</div>}

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}><div className="loading-spinner" /></div>
        ) : !action ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
              {actions.map(a => (
                <button key={a.id} className="card" onClick={() => run(a)} style={{ padding: '18px', cursor: 'pointer', textAlign: 'center' }}>
                  <div style={{ fontSize: '28px', marginBottom: '6px' }}>{a.icon}</div>
                  <div style={{ fontWeight: 'bold', fontSize: '15px' }}>{a.label}</div>
                </button>
              ))}
            </div>
            <div className="card" style={{ marginTop: '14px', padding: '12px', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '14px' }}>أكمل النص:</span>
              <button className={withSnippet ? 'btn-primary' : 'btn-secondary'} style={{ fontSize: '13px', padding: '6px 12px' }} onClick={() => setWithSnippet(true)}>مع مقتطف من المكتبة</button>
              <button className={!withSnippet ? 'btn-primary' : 'btn-secondary'} style={{ fontSize: '13px', padding: '6px 12px' }} onClick={() => setWithSnippet(false)}>بدون مقتطف</button>
            </div>
          </>
        ) : suggestion ? (
          <div>
            <h3 style={{ fontSize: '18px', marginBottom: '8px' }}>اقتراح المساعد</h3>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '10px' }}>
              من «{suggestion.source}» · <span className="badge badge-amber">نص مولّد بالذكاء الاصطناعي</span>
            </div>
            <textarea value={editedText} onChange={(e) => setEditedText(e.target.value)}
              style={{ width: '100%', minHeight: '160px', lineHeight: '1.9', fontSize: '17px', background: 'var(--bg-cream)' }} />
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '6px 0 14px' }}>
              يمكنك تعديل النص قبل القبول · بحدود ١٥٠ كلمة
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="btn-primary" style={{ flex: 1, padding: '12px' }} onClick={accept}>قبول</button>
              <button className="btn-secondary" style={{ flex: 1, padding: '12px' }} onClick={regenerate}>إعادة التوليد</button>
              <button className="btn-secondary" style={{ flex: 1, padding: '12px' }} onClick={dismiss}>تجاهل</button>
            </div>
          </div>
        ) : snippets.length > 0 ? (
          <div>
            <h3 style={{ fontSize: '18px', marginBottom: '14px' }}>
              مقتطفات تشبه نصك <span className="badge badge-teal">مع مقتطف</span>
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '14px' }}>
              {snippets.map(s => (
                <SnippetCard key={s.id} snippet={s} selected={chosen?.id === s.id} onSelect={() => setChosen(s)} />
              ))}
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              {action.id === 'library_inspiration'
                ? <button className="btn-primary" style={{ flex: 1, padding: '12px' }} disabled={!chosen} onClick={insertQuote}>أدرج كاقتباس مع المصدر</button>
                : <button className="btn-primary" style={{ flex: 1, padding: '12px' }} disabled={!chosen} onClick={generateFromSnippet}>استخدم</button>}
              <button className="btn-secondary" style={{ flex: 1, padding: '12px' }} onClick={reset}>رجوع</button>
            </div>
          </div>
        ) : books.length > 0 ? (
          <div>
            <h3 style={{ fontSize: '18px', marginBottom: '14px' }}>كتب تشبه نصك <span className="badge badge-amber">للإلهام</span></h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              {books.map(b => <BookRecommendation key={b.id} book={b} onAdded={addedBook} />)}
            </div>
            {web && (
              <>
                <h4 style={{ fontSize: '16px', marginBottom: '10px' }}>وجده المساعد</h4>
                <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px' }}>من الويب · {web.source}</div>
                <SnippetCard snippet={web} />
              </>
            )}
            <button className="btn-secondary" style={{ width: '100%', marginTop: '16px', padding: '12px' }} onClick={reset}>رجوع</button>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '20px' }}>
            <p style={{ color: 'var(--text-muted)', marginBottom: '12px' }}>لا توجد نتائج</p>
            <button className="btn-secondary" onClick={reset}>رجوع</button>
          </div>
        )}
      </div>
    </div>
  );
};

const overlay = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 };
const closeBtn = { background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer' };
const errorBox = { background: 'rgba(187,62,3,0.1)', color: 'var(--danger)', padding: '10px', borderRadius: '8px', marginBottom: '14px', fontSize: '14px' };

export default AssistantPanel;