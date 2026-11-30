import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import {
  listDevices, revokeDevice, renameDevice,
  listBackups, createBackup, restoreBackup
} from '../api';
import { toArabicDigits, getRelativeTime } from '../utils';
import { DEFAULT_FONT_PREFS, saveFontPrefs } from '../fonts';
import ConfirmDialog from './ConfirmDialog';

const Seg = ({ label, value, options, onPick }) => (
  <div style={{ marginBottom: 18 }}>
    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)', marginBottom: 9 }}>{label}</div>
    <div className="modes" style={{ gap: 6 }}>
      {options.map(o => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onPick(o.value)}
          style={{ padding: '7px 15px', fontSize: 14 }}
        >
          {o.label}
        </button>
      ))}
    </div>
  </div>
);

export default function SettingsDialog({ onClose }) {
  const { user } = useApp();

  const [prefs, setPrefs] = useState({ ...DEFAULT_FONT_PREFS, classifierMode: 'local' });
  const [devices, setDevices] = useState([]);
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [passphrase, setPassphrase] = useState('');
  const [restorePass, setRestorePass] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmReq, setConfirmReq] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [renameVal, setRenameVal] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const { getSettings } = await import('../api');
        const [s, d, b] = await Promise.all([getSettings(user.id), listDevices(), listBackups()]);
        setPrefs({ ...DEFAULT_FONT_PREFS, ...s });
        setDevices(d); setBackups(b);
      } catch { setError('تعذّر تحميل الإعدادات'); }
      finally { setLoading(false); }
    })();
  }, [user.id]);

  const changeFont = async (patch) => {
    setPrefs(p => ({ ...p, ...patch }));
    try { await saveFontPrefs(user.id, patch); }
    catch { setError('تعذّر حفظ إعداد الخط'); }
  };

  const changeClassifier = async (mode) => {
    setPrefs(p => ({ ...p, classifierMode: mode }));
    try { await saveFontPrefs(user.id, { classifierMode: mode }); }
    catch { setError('تعذّر حفظ الوضع'); }
  };

  const handleRevoke = (device) => {
    setConfirmReq({
      title: 'إلغاء الجهاز',
      body: `سيُلغى جهاز «${device.device_name}» وتنتهي كل إذونات الوصول دون اتصال عليه.`,
      confirmLabel: 'إلغاء الجهاز',
      onConfirm: async () => {
        try {
          await revokeDevice(device.id);
          setDevices(prev => prev.filter(d => d.id !== device.id));
          setMessage('تم إلغاء الجهاز');
        } catch { setError('تعذّر إلغاء الجهاز'); }
      }
    });
  };

  const handleRename = async (device) => {
    const name = renameVal.trim();
    if (!name) return;
    try {
      await renameDevice(device.id, name);
      setDevices(prev => prev.map(d => (d.id === device.id ? { ...d, device_name: name } : d)));
      setRenaming(null); setRenameVal('');
    } catch { setError('تعذّر تغيير الاسم'); }
  };

  const handleBackup = async () => {
    if (!passphrase) { setError('أدخل عبارة المرور أولًا'); return; }
    try {
      await createBackup(passphrase);
      setPassphrase(''); setMessage('تم إنشاء النسخة الاحتياطية');
      setBackups(await listBackups());
    } catch (err) { setError(err.message); }
  };

  const handleRestore = (backup) => {
    if (!restorePass) { setError('أدخل عبارة المرور أولًا'); return; }
    setConfirmReq({
      title: 'استعادة نسخة احتياطية',
      body: 'ستُستبدل بيانات هذا الجهاز بمحتوى النسخة المختارة.',
      confirmLabel: 'استعادة',
      danger: false,
      onConfirm: async () => {
        try { await restoreBackup(backup.id, restorePass); setMessage('تمت الاستعادة'); setRestorePass(''); }
        catch (err) { setError(err.message); }
      }
    });
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 250, background: 'var(--scrim)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div className="reader" style={{ maxWidth: 640 }} role="dialog" aria-modal="true" aria-label="الإعدادات">
        <div className="reader-head">
          <div>
            <div className="reader-title">الإعدادات</div>
            <div className="reader-meta">تُحفظ على هذا الجهاز لحسابك</div>
          </div>
          <button type="button" className="reader-close" onClick={onClose}>إغلاق</button>
        </div>

        <div className="reader-body" style={{ paddingBottom: 44 }}>
          {error && <div className="warning" role="alert">{error}</div>}
          {message && <div className="page-banner" style={{ marginTop: 0, marginBottom: 20 }} role="status">{message}</div>}

          {loading ? (
            <div style={{ padding: 40, textAlign: 'center' }}><span className="loading-spinner" /></div>
          ) : (
            <>
              <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 16 }}>خط الكتابة</h3>

              <div className="font-preview" aria-live="polite">
                <div className="fp-kicker">معاينة حيّة</div>
                <p className="fp-body">كانت الشمس تميل نحو المغيب، تلقي بظلالها الطويلة على أزقة المدينة العتيقة.</p>
                <p className="fp-poem">والفجرُ يقبلُ من عينيكِ والصبحُ يسكرُ من خديكِ</p>
              </div>

              <div style={{ height: 20 }} />
              <Seg
                label="نوع الخط"
                value={prefs.editorFont}
                options={[{ value: 'naskh', label: 'نسخ' }, { value: 'sans', label: 'حديث' }]}
                onPick={(v) => changeFont({ editorFont: v })}
              />
              <Seg
                label="حجم الخط"
                value={prefs.editorSize}
                options={[18, 20, 22, 24].map(v => ({ value: v, label: toArabicDigits(v) }))}
                onPick={(v) => changeFont({ editorSize: v })}
              />
              <Seg
                label="تباعد الأسطر"
                value={prefs.editorLine}
                options={[{ value: 1.8, label: 'مضغوط' }, { value: 2, label: 'مريح' }, { value: 2.3, label: 'واسع' }]}
                onPick={(v) => changeFont({ editorLine: v })}
              />

              <h3 style={{ fontSize: 17, fontWeight: 700, margin: '32px 0 16px' }}>المصنّف</h3>
              <Seg
                label="وضع التحليل"
                value={prefs.classifierMode}
                options={[{ value: 'local', label: 'محلي' }, { value: 'cloud', label: 'سحابي' }]}
                onPick={changeClassifier}
              />
              <p style={{ fontSize: 13, color: 'var(--ink-faint)', marginTop: -8 }}>
                {prefs.classifierMode === 'local'
                  ? 'يتطلب تطبيق المساعد المحلي على هذا الجهاز'
                  : 'سيُرسل نصك إلى الخادم للتحليل'}
              </p>

              <h3 style={{ fontSize: 17, fontWeight: 700, margin: '32px 0 14px' }}>أجهزتي</h3>
              {devices.length === 0 ? (
                <p style={{ fontSize: 14, color: 'var(--ink-faint)' }}>لا توجد أجهزة</p>
              ) : devices.map(d => (
                <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 2px', borderBottom: '1px solid var(--rule)' }}>
                  {renaming === d.id ? (
                    <>
                      <input className="trename" style={{ flex: 1 }} value={renameVal} onChange={(e) => setRenameVal(e.target.value)} autoFocus />
                      <button type="button" className="compose-link" onClick={() => handleRename(d)}>حفظ</button>
                      <button type="button" className="compose-link" style={{ color: 'var(--ink-faint)' }} onClick={() => setRenaming(null)}>إلغاء</button>
                    </>
                  ) : (
                    <>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>{d.device_name}</div>
                        <div style={{ fontSize: 13, color: 'var(--ink-faint)', marginTop: 2 }}>آخر استخدام {getRelativeTime(d.last_seen_at)}</div>
                      </div>
                      <button type="button" className="compose-link" style={{ color: 'var(--ink-soft)' }} onClick={() => { setRenaming(d.id); setRenameVal(d.device_name); }}>
                        إعادة تسمية
                      </button>
                      <button type="button" className="compose-link" style={{ color: 'var(--clay)' }} onClick={() => handleRevoke(d)}>
                        إلغاء
                      </button>
                    </>
                  )}
                </div>
              ))}

              <h3 style={{ fontSize: 17, fontWeight: 700, margin: '32px 0 10px' }}>نسخ احتياطي مشفّر</h3>
              <p style={{ fontSize: 13, color: 'var(--clay)', marginBottom: 12 }}>
                إذا فقدت عبارة المرور فلن يمكن استرجاع النسخة
              </p>
              <div style={{ display: 'flex', gap: 10 }}>
                <input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder="عبارة المرور" style={{ flex: 1 }} />
                <button type="button" className="compose-btn" style={{ background: 'var(--indigo)', color: 'var(--on-indigo)', padding: '11px 20px', borderRadius: 10 }} onClick={handleBackup}>
                  إنشاء نسخة
                </button>
              </div>

              {backups.length > 0 && (
                <div style={{ marginTop: 18 }}>
                  {backups.map(b => (
                    <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 2px', borderBottom: '1px solid var(--rule)' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)' }}>{getRelativeTime(b.created_at)}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--ink-faint)', marginTop: 2 }}>
                          {toArabicDigits((b.size / 1024 / 1024).toFixed(1))} م.ب · مشفّرة
                        </div>
                      </div>
                      <input type="password" value={restorePass} onChange={(e) => setRestorePass(e.target.value)} placeholder="عبارة المرور" style={{ width: 140, fontSize: 13 }} />
                      <button type="button" className="compose-link" onClick={() => handleRestore(b)}>استعادة</button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!confirmReq}
        title={confirmReq?.title}
        body={confirmReq?.body}
        confirmLabel={confirmReq?.confirmLabel}
        danger={confirmReq?.danger !== false}
        onConfirm={() => { const r = confirmReq; setConfirmReq(null); r?.onConfirm?.(); }}
        onCancel={() => setConfirmReq(null)}
      />
    </div>
  );
}