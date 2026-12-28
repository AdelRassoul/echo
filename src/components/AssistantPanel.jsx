import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { searchLibrary } from '../api/library';
import SnippetCard from './SnippetCard';

const ACTIONS = [
  { id: 'library_inspiration', label: 'استلهم من مكتبتي', icon: '📖' },
  { id: 'alternative_phrasing', label: 'ولّد صيغة بديلة', icon: '✨' },
  { id: 'complete_text', label: 'أكمل النص', icon: '✍️' },
  { id: 'recommend_book', label: 'اقترح كتابًا للإلهام', icon: '📚' }
];

export default function AssistantPanel({ nodeId, currentText, paragraphIndex, onAccepted, onClose }) {
  const { user } = useApp();
  const [snippets, setSnippets] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async (action) => {
    setError('');
    if (action.id !== 'library_inspiration') { setError('هذه الميزة قيد الإعداد وستتوفر قريبًا.'); return; }
    if (!currentText?.trim()) { setError('اكتب نصًا في المحرر أولًا، أو حدّد فقرة.'); return; }
    setLoading(true);
    try {
      const { list: found } = await searchLibrary(user.id, currentText, { limit: 6, excludeNodeId: nodeId });
      setChosen(null);
      setSnippets(found.map(r => ({
        id: r.key, text: r.text, title: r.title, author: r.author, source: r.label, fromLibrary: !r.own
      })));
    } catch (err) { setError(err?.message || 'تعذّر البحث في المكتبة'); }
    finally { setLoading(false); }
  };

  /* A book's passage goes in word for word, always with its source; the
     writer's own paragraph goes in as it is. The document
     belongs to Workspace, which takes a snapshot before applying it. */
  const insertQuote = () => {
    if (!chosen.fromLibrary) { onAccepted(chosen.text, { paragraphIndex }); onClose(); return; }
    const source = [chosen.title, chosen.author].filter(Boolean).join('، ');
    onAccepted(`«${chosen.text.replace(/\n+/g, ' ')}» (${source})`, { paragraphIndex });
    onClose();
  };

  return (
    <div style={overlay}>
      <div className="card" style={{ maxWidth: '720px', width: '92%', maxHeight: '86vh', overflowY: 'auto', padding: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px' }}>
          <h2 style={{ fontSize: '23px', margin: 0 }}>المساعد</h2>
          <button type="button" onClick={onClose} style={closeBtn} aria-label="إغلاق">×</button>
        </div>

        {error && <div style={errorBox} role="alert">{error}</div>}

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}><div className="loading-spinner" /></div>
        ) : snippets === null ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
            {ACTIONS.map(a => (
              <button type="button" key={a.id} className="card" onClick={() => run(a)} style={{ padding: '18px', cursor: 'pointer', textAlign: 'center' }}>
                <div style={{ fontSize: '28px', marginBottom: '6px' }}>{a.icon}</div>
                <div style={{ fontWeight: 'bold', fontSize: '15px' }}>{a.label}</div>
              </button>
            ))}
          </div>
        ) : (
          <>
            <h3 style={{ fontSize: '18px', marginBottom: '14px' }}>{snippets.length ? 'مقاطع قريبة من نصك في كتبك وكتاباتك' : 'لم نجد مقاطع قريبة في كتبك وكتاباتك.'}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '14px' }}>
              {snippets.map(s => <SnippetCard key={s.id} snippet={s} selected={chosen?.id === s.id} onSelect={() => setChosen(s)} />)}
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              {snippets.length > 0 && <button type="button" className="btn-primary" style={{ flex: 1, padding: '12px' }} disabled={!chosen} onClick={insertQuote}>{chosen && !chosen.fromLibrary ? 'أدرج من كتابتك' : 'أدرج كاقتباس مع المصدر'}</button>}
              <button type="button" className="btn-secondary" style={{ flex: 1, padding: '12px' }} onClick={() => setSnippets(null)}>رجوع</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const overlay = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 };
const closeBtn = { background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: 'inherit' };
const errorBox = { background: 'var(--soft)', border: '1px solid var(--fb)', borderRadius: '10px', padding: '10px 14px', marginBottom: '14px', fontSize: '14px' };
