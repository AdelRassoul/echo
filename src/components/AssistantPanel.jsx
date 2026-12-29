import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { searchLibrary } from '../api/library';
import { getProjectAnalysis } from '../api/writing';
import { MAX_TEXT, canAskAi, continueText, inspire, rephrase, suggestBooks, webSnippets } from '../api/ai';
import { getSettings, updateSettings } from '../api/local';
import { toArabicDigits } from '../utils';
import Dialog from './Dialog';

/* `sends`: what leaves the device. Said on the button itself, before the click. */
const ACTIONS = [
  { id: 'library', label: 'من مكتبتي', about: 'مقاطع قريبة من فقرتك في كتبك وكتاباتك', sends: null },
  { id: 'rephrase', label: 'صياغة بديلة', about: 'ثلاث صيغ للنص المحدد', sends: 'النص المحدد' },
  { id: 'continue', label: 'أكمل', about: 'تتمتان مختلفتان من حيث توقفت', sends: 'نهاية نصك' },
  { id: 'inspire', label: 'إلهام', about: 'أسئلة وأفكار تخص نصك', sends: 'النص المحدد' },
  { id: 'web', label: 'من الويب', about: 'مقاطع حقيقية من ويكي مصدر وويكيبيديا', sends: 'النص المحدد' },
  { id: 'books', label: 'كتب للإلهام', about: 'كتب مؤكدة في فهارس الكتب', sends: 'ملخص مشروعك، لا نصه' }
];
const TITLES = {
  library: 'مقاطع قريبة من نصك في كتبك وكتاباتك', rephrase: 'ثلاث صيغ للنص المحدد', continue: 'تتمتان مقترحتان',
  inspire: 'أفكار لنصك', web: 'مقاطع من الويب', books: 'كتب قد تلهمك'
};

export default function AssistantPanel({ projectId, nodeId, content, selection, onApply, onBeforeAnalysis, onClose }) {
  const { user } = useApp();
  const [shown, setShown] = useState(null);   // { action, items, empty }
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [left, setLeft] = useState(null);
  const [copied, setCopied] = useState('');
  const [skip, setSkip] = useState(() => getSettings(user.id).skippedBooks || []);

  const chosen = selection.text.trim();
  /* What comes before the end of the current paragraph; with no cursor, the end of the file. */
  const before = (selection.end === null ? content : content.slice(0, selection.end)).trimEnd().slice(-2500);

  const fetchers = {
    library: async () => {
      const { list } = await searchLibrary(user.id, chosen, { limit: 6, excludeNodeId: nodeId });
      return { items: list.map(r => ({ ...r, id: r.key, source: `${r.own ? 'من كتابتك · ' : ''}${r.label}` })), empty: 'لم نجد مقاطع قريبة في كتبك وكتاباتك.' };
    },
    rephrase: async () => { const r = await rephrase(chosen); return { ...r, items: r.options.map(text => ({ id: text, text })) }; },
    continue: async () => { const r = await continueText(before); return { ...r, items: r.options.map(text => ({ id: text, text })) }; },
    inspire: async () => { const r = await inspire(chosen); return { ...r, items: r.ideas.map(text => ({ id: text, text })) }; },
    web: async () => {
      const r = await webSnippets(chosen);
      return { ...r, items: r.snippets.map(s => ({ ...s, id: s.url, source: `${s.site} · ${s.title}` })), empty: `لم نجد مقاطع مناسبة. بحثنا عن: ${r.queries.join('، ')}` };
    },
    books: async (hidden = skip) => {
      await onBeforeAnalysis();
      const analysis = await getProjectAnalysis(projectId);
      if (!analysis.topics.length && !analysis.types) throw new Error('المشروع قصير بعد. اكتب المزيد ثم عد إلى هنا.');
      const r = await suggestBooks(analysis, hidden);
      return { ...r, items: r.books.map(b => ({ ...b, id: b.url })), empty: 'لم يؤكد أي فهرس وجود الكتب المقترحة هذه المرة، فلم نعرضها. حاول مجددًا.' };
    }
  };

  const run = async (action) => {
    setError(''); setCopied('');
    if (action.id === 'continue' ? !before : action.id !== 'books' && !chosen) { setError('ضع المؤشر داخل فقرة، أو حدّد نصًا، ثم افتح المساعد.'); return; }
    if (action.sends && action.id !== 'continue' && action.id !== 'books' && chosen.length > MAX_TEXT) { setError(`النص المحدد أطول من ${toArabicDigits(MAX_TEXT)} حرف. حدّد جزءًا أقصر.`); return; }
    if (action.sends && !canAskAi()) { setError('هذه الميزة تحتاج إلى تسجيل الدخول عبر الإنترنت.'); return; }
    setBusy(action.sends ? 'جارٍ الطلب…' : 'جارٍ البحث…');
    try {
      const r = await fetchers[action.id]();
      if (r.left_today !== undefined) setLeft(r.left_today);
      setShown({ action, items: r.items, empty: r.empty });
    } catch (err) { setError(err?.message || 'تعذّر إتمام الطلب'); }
    finally { setBusy(''); }
  };

  /* Workspace takes a snapshot before applying anything. */
  const apply = (text, how) => { onApply(text, how); onClose(); };
  const quote = (s) => {
    const source = shown.action.id === 'web' ? `${s.title}، ${s.site}، ${s.url}` : [s.title, s.author].filter(Boolean).join('، ');
    apply(`«${s.text.replace(/\n+/g, ' ')}» (${source})`, 'after');
  };
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); setCopied(text); } catch { setError('تعذّر النسخ'); } };
  const dismiss = (book) => {
    const next = [...skip, book.title];
    setSkip(next);
    updateSettings(user.id, { skippedBooks: next.slice(-60) });
    setShown(s => ({ ...s, items: s.items.filter(i => i.id !== book.id) }));
  };

  const buttons = (item) => {
    switch (shown.action.id) {
      case 'library': return item.own
        ? <button type="button" className="lb-btn" onClick={() => apply(item.text, 'after')}>أدرج من كتابتك</button>
        : <button type="button" className="lb-btn" onClick={() => quote(item)}>أدرج كاقتباس مع المصدر</button>;
      case 'web': return (
        <>
          <button type="button" className="lb-btn" onClick={() => quote(item)}>أدرج كاقتباس مع المصدر</button>
          <a className="lb-btn" href={item.url} target="_blank" rel="noopener noreferrer">افتح الصفحة</a>
        </>
      );
      case 'rephrase': return (
        <>
          <button type="button" className="lb-btn" onClick={() => apply(item.text, 'replace')}>استبدل النص</button>
          <button type="button" className="lb-btn" onClick={() => apply(item.text, 'after')}>أدرج بعده</button>
        </>
      );
      case 'continue': return <button type="button" className="lb-btn" onClick={() => apply(item.text, 'continue')}>أكمل بهذا</button>;
      case 'inspire': return <button type="button" className="lb-btn" onClick={() => copy(item.text)}>{copied === item.text ? 'نُسخت' : 'انسخ'}</button>;
      default: return (
        <>
          <a className="lb-btn" href={item.url} target="_blank" rel="noopener noreferrer">افتح في {item.catalogue}</a>
          <button type="button" className="lb-btn" onClick={() => dismiss(item)}>قرأته أو لا يهمني</button>
        </>
      );
    }
  };

  return (
    <Dialog
      title={shown ? TITLES[shown.action.id] : 'المساعد'}
      note={shown
        ? (['rephrase', 'continue', 'inspire'].includes(shown.action.id) ? 'كتبها نموذج لغوي. راجعها قبل أن تعتمدها.' : null)
        : chosen ? `سيعمل على: «${chosen.length > 70 ? `${chosen.slice(0, 70)}…` : chosen}»` : 'ضع المؤشر داخل فقرة أو حدّد نصًا ليعمل عليه المساعد.'}
      wide="fit"
      locked={!!busy}
      onClose={onClose}
      footer={shown && (
        <>
          <button type="button" className="lb-btn" onClick={() => { setShown(null); setError(''); }} disabled={!!busy}>رجوع</button>
          {shown.action.sends && <button type="button" className="lb-btn main" onClick={() => run(shown.action)} disabled={!!busy}>{busy || 'اقتراحات أخرى'}</button>}
        </>
      )}
    >
      {error && <div className="lb-error" role="alert">{error}</div>}
      {!shown ? (
        busy ? <p className="lb-quiet" role="status">{busy}</p> : (
          <div className="ai-actions">
            {ACTIONS.map(a => (
              <button type="button" key={a.id} className="ai-action" onClick={() => run(a)}>
                <b>{a.label}</b>
                <span>{a.about}</span>
                <small>{a.sends ? `يُرسل: ${a.sends}` : 'يعمل على جهازك، ولا يُرسل شيء'}</small>
              </button>
            ))}
          </div>
        )
      ) : (
        <>
          {shown.items.length === 0 && <p className="lb-quiet">{shown.empty}</p>}
          {shown.items.map(item => (
            <article key={item.id} className="ai-card">
              {item.source && <small>{item.source}</small>}
              {shown.action.id === 'books'
                ? <><b>{item.title}</b><small>{[item.author, item.year && toArabicDigits(item.year), `مؤكد في ${item.catalogue}`].filter(Boolean).join(' · ')}</small><p>{item.why}</p></>
                : <p>{item.text}</p>}
              <div className="ai-buttons">{buttons(item)}</div>
            </article>
          ))}
        </>
      )}
      {left !== null && <p className="ai-left">بقي لك اليوم {toArabicDigits(left)} من الطلبات.</p>}
    </Dialog>
  );
}
