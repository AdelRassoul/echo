import { useEffect, useState } from 'react';
import { RESULTS_CHANGED, RESULT_LABELS, forgetKept, listKept, markUsed } from '../api/ai';
import { isCursor } from '../insert';
import { getRelativeTime, toArabicDigits } from '../utils';
import { quote, short } from './AssistantPanel';
import { isPhone } from '../phone/client';

/* Every answer the assistant gave for this file, like its snapshots. Opening one costs nothing.
   The text may have changed since, so an old answer is put at the cursor and replaces nothing. */
export default function SavedResults({ nodeId, isText, place, onApply, onPreview, hidden = [] }) {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [copied, setCopied] = useState(null);
  const [asked, setAsked] = useState(null);   // waiting for a second press before deleting
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setList(null); setOpen(null); setError('');
    if (!isText) return undefined;
    const load = () => listKept(nodeId).then(l => { if (alive) { setList(l); setError(''); } }).catch(err => { if (alive) setError(err?.message || 'تعذّر عرض النتائج'); });
    load();
    window.addEventListener(RESULTS_CHANGED, load);
    return () => { alive = false; window.removeEventListener(RESULTS_CHANGED, load); };
  }, [nodeId, isText]);

  const used = (id) => setList(l => l.map(b => ({ ...b, items: b.items.map(i => (i.savedId === id ? { ...i, used: true } : i)) })));
  const insert = (item, action) => {
    onPreview(null);
    onApply(action === 'web' ? quote(item, action) : item.text, 'insert', place);
    used(item.savedId);
    markUsed(nodeId, item.savedId).catch(() => {});
  };
  const copy = async (item) => { try { await navigator.clipboard.writeText(item.text); setCopied(item.id); } catch { setError('تعذّر النسخ'); } };
  const forget = async (b) => {
    if (asked !== b.id) { setAsked(b.id); return; }
    try { await forgetKept(nodeId, b.id); setList(l => l.filter(x => x.id !== b.id)); }
    catch (err) { setError(err?.message || 'تعذّر الحذف'); }
  };

  /* What is shown above is not listed twice. */
  const others = (list || []).filter(b => !b.items.some(i => hidden.includes(i.savedId)));
  if (list?.length && !others.length) return null;
  return (
    <>
      <div className="side-head"><span className="side-title">آخر النتائج</span></div>
      {error && <div className="lb-error" role="alert">{error}</div>}
      {!isText ? <p className="snap-empty">افتح ملفًا نصيًا لعرض نتائجه</p>
        : !list ? !error && <div className="snap-loading"><span className="loading-spinner" /></div>
        : list.length === 0 ? <p className="snap-empty">{`لا نتائج بعد. حدّد نصًا في الصفحة ليظهر شريط المساعد، ${isPhone ? 'أو اضغط «ساعدني» في الأسفل' : 'أو اضغط Ctrl+Space عند المؤشر'}. كل ما يكتبه المساعد لهذا الملف يُحفظ هنا تلقائيًا، فلا يضيع طلب من حصتك.`}</p>
        : others.map(b => {
          const on = open === b.id;
          return (
            <div key={b.id} className="snap-card rs-card">
              <div className="snap-top">
                <span className="snap-name">{RESULT_LABELS[b.action]}</span>
                {b.items.some(i => i.used) && <span className="rs-used">استُعمل</span>}
              </div>
              <div className="snap-time">{getRelativeTime(b.at)}</div>
              {b.about && <p className="rs-about">{short(b.about, 90)}</p>}
              {!on && <p className="rs-first">{short(b.items[0]?.text || '', 110)}</p>}
              {on && b.items.map(item => (
                <article key={item.id} className="rs-item">
                  {item.source && <small>{item.source}</small>}
                  {b.action === 'books' && <b>{item.title}{item.author ? `، ${item.author}` : ''}</b>}
                  <p>{item.text}</p>
                  <div className="as-buttons">
                    {b.action !== 'books' && b.action !== 'inspire' && (
                      <button
                        type="button" className="as-btn" disabled={!place} title={place ? undefined : 'ضع المؤشر حيث تريد'}
                        onMouseEnter={() => onPreview(place)} onMouseLeave={() => onPreview(null)} onFocus={() => onPreview(place)} onBlur={() => onPreview(null)}
                        onClick={() => insert(item, b.action)}
                      >{!place || isCursor(place) ? 'أدرج عند المؤشر' : 'أدرج بعد المحدد'}</button>
                    )}
                    {item.url && <a className="as-btn" href={item.url} target="_blank" rel="noopener noreferrer">افتح المصدر</a>}
                    <button type="button" className="as-btn" onClick={() => copy(item)}>{copied === item.id ? 'نُسخ' : 'انسخ'}</button>
                  </div>
                </article>
              ))}
              <div className="snap-acts">
                <button type="button" aria-expanded={on} onClick={() => { setOpen(on ? null : b.id); setAsked(null); }}>{on ? 'اطوِ' : b.items.length > 1 ? `اعرض (${toArabicDigits(b.items.length)})` : 'اعرض'}</button>
                <button type="button" onClick={() => forget(b)} onBlur={() => setAsked(null)}>{asked === b.id ? 'اضغط مجددًا للحذف' : 'حذف'}</button>
              </div>
            </div>
          );
        })}
    </>
  );
}
