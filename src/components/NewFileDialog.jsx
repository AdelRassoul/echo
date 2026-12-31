import { useState } from 'react';
import Dialog from './Dialog';

const TYPES = [
  { type: 'txt', label: 'ملف نصي', about: 'نص بسيط، للرواية والقصيدة وكل كتابة.' },
  { type: 'md', label: 'ماركداون', about: 'نص فيه عناوين وقوائم واقتباسات.' },
  { type: 'folder', label: 'مجلد', about: 'يجمع ملفات فصل أو قسم.' },
  { type: 'link', label: 'رابط', about: 'صفحة من الويب تعود إليها.' }
];

export default function NewFileDialog({ existingNames = [], onCreate, onClose }) {
  const [type, setType] = useState('txt');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) { setError('اكتب اسمًا.'); return; }
    if (existingNames.includes(clean)) { setError('يوجد ملف بهذا الاسم هنا.'); return; }
    if (type === 'link' && !url.trim()) { setError('اكتب الرابط.'); return; }
    setBusy(true);
    try { await onCreate({ type, name: clean, url: url.trim() }); onClose(); }
    catch (err) { setError(err.message || 'تعذّر الإنشاء'); setBusy(false); }
  };

  return (
    <Dialog
      title="جديد" note={TYPES.find(t => t.type === type).about} onClose={onClose}
      footer={(
        <>
          <button type="button" className="lb-btn" onClick={onClose}>إلغاء</button>
          <button type="submit" form="new-file" className="lb-btn main" disabled={busy || !name.trim()}>إنشاء</button>
        </>
      )}
    >
      <form id="new-file" className="nf-form" onSubmit={submit}>
        <div className="nf-types" role="group" aria-label="النوع">
          {TYPES.map(t => <button type="button" key={t.type} className="lb-btn" aria-pressed={type === t.type} onClick={() => { setType(t.type); setError(''); }}>{t.label}</button>)}
        </div>
        <label className="nf-field">الاسم<input type="text" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoFocus /></label>
        {type === 'link' && <label className="nf-field">الرابط<input type="url" value={url} onChange={(e) => setUrl(e.target.value)} dir="ltr" placeholder="https://" /></label>}
        {error && <div className="lb-error" role="alert">{error}</div>}
      </form>
    </Dialog>
  );
}
