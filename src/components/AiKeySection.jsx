import { useState } from 'react';
import { SERVICES, canAskAi, listModels, readOwnKey, removeOwnKey, saveOwnKey } from '../api/ai';

/* The writer's own key for a language service. */
export default function AiKeySection() {
  const [own, setOwn] = useState(readOwnKey);
  const [service, setService] = useState(own?.service || 'gemini');
  const [key, setKey] = useState('');
  const [models, setModels] = useState(null);
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chosen = SERVICES.find(s => s.id === service);
  const label = (id) => SERVICES.find(s => s.id === id)?.label;

  const check = async (e, from = service, secret = key.trim()) => {
    e?.preventDefault();
    setBusy(true); setError('');
    try {
      const list = await listModels(from, secret);
      if (!list.length) throw new Error('لم نجد نماذج كتابة متاحة لهذا المفتاح.');
      setModels(list);
      setModel(list.includes(own?.model) && own.service === from ? own.model : list.filter(m => SERVICES.find(s => s.id === from).suggest.test(m)).at(-1) || list[0]);
    } catch (err) { setError(err?.message || 'تعذّر فحص المفتاح'); }
    setBusy(false);
  };

  const save = () => {
    const next = { service, key: key.trim() || own.key, model, daily: own?.service === service && own.model === model ? own.daily : undefined };
    try { saveOwnKey(next); } catch { setError('تعذّر الحفظ في هذا المتصفح'); return; }
    setOwn(next); setKey(''); setModels(null);
  };
  const remove = () => { removeOwnKey(); setOwn(null); setModels(null); setKey(''); };

  if (!canAskAi()) return <p className="lb-quiet">سجّل الدخول مرة واحدة على هذا الجهاز لإضافة مفتاحك. بعدها يكفي الاتصال بالإنترنت.</p>;
  return (
    <div className="key-box">
      {error && <div className="lb-error" role="alert">{error}</div>}
      {own && !models && (
        <div className="bk-row">
          <div><b>{label(own.service)}</b><small dir="ltr">{own.model} · ••••{own.key.slice(-4)}</small></div>
          <button type="button" className="lb-btn" disabled={busy} onClick={() => { setService(own.service); check(null, own.service, own.key); }}>{busy ? 'لحظة…' : 'غيّر النموذج'}</button>
          <button type="button" className="lb-btn" onClick={remove}>احذف المفتاح</button>
        </div>
      )}
      {own?.service === 'gemini' && !models && (
        <div className="bk-row">
          <div><b>حدّك اليومي</b><small>لا تخبرنا Google بما بقي. انسخ رقم RPD لنموذجك من <a href="https://aistudio.google.com/rate-limit" target="_blank" rel="noopener noreferrer">صفحة الحدود</a>، فنحسب الباقي.</small></div>
          <input
            className="key-daily" type="number" min="1" max="1000000" inputMode="numeric" dir="ltr" aria-label="حدّك اليومي" value={own.daily || ''}
            onChange={(e) => { const next = { ...own, daily: Math.min(1000000, Math.max(0, Math.floor(Number(e.target.value)))) || undefined }; try { saveOwnKey(next); setOwn(next); } catch { setError('تعذّر الحفظ في هذا المتصفح'); } }}
          />
        </div>
      )}
      {!own && !models && (
        <form onSubmit={check}>
          <label className="lb-field"><span>الخدمة</span>
            <select value={service} onChange={(e) => setService(e.target.value)}>{SERVICES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          </label>
          <label className="lb-field"><span>المفتاح</span>
            <input type="password" dir="ltr" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} />
          </label>
          <div className="key-acts">
            <a href={chosen.site} target="_blank" rel="noopener noreferrer">احصل على مفتاح من {chosen.label}</a>
            <button type="submit" className="lb-btn main" disabled={busy || key.trim().length < 10}>{busy ? 'نفحص المفتاح…' : 'تحقّق'}</button>
          </div>
        </form>
      )}
      {models && (
        <>
          <label className="lb-field"><span>النموذج</span>
            <select dir="ltr" value={model} onChange={(e) => setModel(e.target.value)}>{models.map(m => <option key={m} value={m}>{m}</option>)}</select>
          </label>
          <div className="key-acts">
            <button type="button" className="lb-btn" onClick={() => setModels(null)}>إلغاء</button>
            <button type="button" className="lb-btn main" onClick={save}>احفظ</button>
          </div>
        </>
      )}
      <p className="key-note">
        {own ? 'طلباتك تُحسب على مفتاحك، لا على حصة صدى.' : 'اختياري. من دونه تستعمل حصة صدى اليومية.'} يُحفظ المفتاح في هذا المتصفح فقط، ويمر عبر خادم صدى مع كل طلب دون أن يُخزَّن فيه. لا تضفه على جهاز يستعمله غيرك.
      </p>
    </div>
  );
}
