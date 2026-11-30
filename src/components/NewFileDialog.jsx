import { useState } from 'react';

const TYPES = [
  { type: 'folder', icon: '📁', label: 'مجلد' },
  { type: 'txt', icon: '📄', label: 'ملف نصي' },
  { type: 'md', icon: '📝', label: 'ماركداون' },
  { type: 'link', icon: '🔗', label: 'رابط' }
];

const NewFileDialog = ({ existingNames = [], onCreate, onClose }) => {
  const [type, setType] = useState(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) { setError('يرجى إدخال اسم'); return; }
    if (existingNames.includes(clean)) { setError('يوجد ملف بنفس الاسم في هذا المجلد'); return; }
    if (type === 'link' && !url.trim()) { setError('يرجى إدخال الرابط'); return; }

    try {
      setBusy(true);
      await onCreate({ type, name: clean, url: url.trim() });
      onClose();
    } catch (err) {
      setError(err.message || 'حدث خطأ في الإنشاء');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={overlay}>
      <div className="card" style={{ maxWidth: '520px', width: '92%', padding: '24px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '18px' }}>ملف جديد</h2>
        {error && <div style={errorBox}>{error}</div>}

        {!type ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
            {TYPES.map(t => (
              <button key={t.type} className="card" onClick={() => { setType(t.type); setError(''); }} style={{ padding: '20px', cursor: 'pointer', textAlign: 'center' }}>
                <div style={{ fontSize: '30px', marginBottom: '6px' }}>{t.icon}</div>
                <div style={{ fontWeight: 'bold' }}>{t.label}</div>
              </button>
            ))}
          </div>
        ) : (
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold' }}>الاسم</label>
              <input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder={type === 'link' ? 'اسم الرابط' : 'اسم الملف'} />
            </div>
            {type === 'link' && (
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 'bold' }}>الرابط (URL)</label>
                <input value={url} onChange={(e) => setUrl(e.target.value)} dir="ltr" placeholder="https://example.com" />
              </div>
            )}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="submit" className="btn-primary" disabled={busy} style={{ flex: 1, padding: '10px' }}>تم</button>
              <button type="button" className="btn-secondary" onClick={() => setType(null)} style={{ flex: 1, padding: '10px' }}>رجوع</button>
            </div>
          </form>
        )}

        <button className="btn-secondary" onClick={onClose} style={{ width: '100%', marginTop: '14px', padding: '10px' }}>إلغاء</button>
      </div>
    </div>
  );
};

const overlay = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 };
const errorBox = { background: 'rgba(187,62,3,0.1)', color: 'var(--danger)', padding: '10px', borderRadius: '8px', marginBottom: '14px', fontSize: '14px' };

export default NewFileDialog;