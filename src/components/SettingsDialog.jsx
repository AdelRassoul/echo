import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { keepOnlyThisDevice, listDevices, revokeDevice, renameDevice } from '../api/devices';
import { getSettings } from '../api/local';
import { forgetLearned, getLearned } from '../api/writing';
import { toArabicDigits, getRelativeTime } from '../utils';
import { DEFAULT_FONT_PREFS, saveFontPrefs } from '../fonts';
import ConfirmDialog from './ConfirmDialog';
import Dialog from './Dialog';
import { showGuidesAgain } from './Guide';
import AiKeySection from './AiKeySection';
import BackupSection from './BackupSection';
import { WAKING } from '../api/client';
import { useHelper } from './HelperGate';
import { SpellingSettings } from './Spelling';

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

/* What the word list learned from picking, and a way to forget it. */
function LearnedRow() {
  const [picked, setPicked] = useState(null);
  useEffect(() => { getLearned().then(setPicked).catch(() => {}); }, []);
  if (picked === null) return null;
  return (
    <div className="bk-row">
      <div><b>ما تعلّمه اقتراح الكلمات</b><small>{picked ? `${toArabicDigits(picked)} من الكلمات التي اخترتها. تبقى على هذا الجهاز.` : 'لا شيء بعد. يتعلّم من الكلمات التي تختارها، وعلى هذا الجهاز فقط.'}</small></div>
      {picked > 0 && <button type="button" className="lb-btn" onClick={() => forgetLearned().then(() => setPicked(0)).catch(() => {})}>انسَها</button>}
    </div>
  );
}

export default function SettingsDialog({ onClose }) {
  const { user } = useApp();
  const helper = useHelper();

  const [prefs, setPrefs] = useState(() => ({ ...DEFAULT_FONT_PREFS, ...getSettings(user.id) }));
  const [devices, setDevices] = useState(null);
  const [devicesError, setDevicesError] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmReq, setConfirmReq] = useState(null);
  const [guides, setGuides] = useState(false);   // the first-visit guides were asked for again
  const [renaming, setRenaming] = useState(null);
  const [renameVal, setRenameVal] = useState('');

  /* Only this list needs the server, which may take a minute to wake. Nothing else waits for it. */
  const loadDevices = () => {
    setDevicesError('');
    listDevices().then(setDevices).catch(err => setDevicesError(err?.message || 'تعذّر تحميل الأجهزة'));
  };
  useEffect(loadDevices, [user.id]);

  const changeFont = async (patch) => {
    setPrefs(p => ({ ...p, ...patch }));
    try { await saveFontPrefs(user.id, patch); }
    catch { setError('تعذّر حفظ إعداد الخط'); }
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

  const others = (devices || []).filter(d => !d.is_current).length;
  const handleKeepOnlyThis = () => setConfirmReq({
    title: 'إزالة الأجهزة الأخرى',
    body: 'سيخرج حسابك من كل جهاز ومتصفح غير هذا. ما كُتب عليها يبقى فيها، ويمكنك تسجيل الدخول منها مجددًا.',
    confirmLabel: 'أزل الأجهزة الأخرى',
    onConfirm: async () => {
      try { await keepOnlyThisDevice(); setDevices(list => list.filter(d => d.is_current)); setMessage('بقي هذا الجهاز وحده.'); }
      catch (err) { setError(err?.message || 'تعذّرت إزالة الأجهزة'); }
    }
  });

  const handleRename = async (device) => {
    const name = renameVal.trim();
    if (!name) return;
    try {
      await renameDevice(device.id, name);
      setDevices(prev => prev.map(d => (d.id === device.id ? { ...d, device_name: name } : d)));
      setRenaming(null); setRenameVal('');
    } catch { setError('تعذّر تغيير الاسم'); }
  };

  return (
    <>
      <Dialog wide title="الإعدادات" note="تُحفظ على هذا الجهاز لحسابك" onClose={onClose}>
          {error && <div className="warning" role="alert">{error}</div>}
          {message && <div className="page-banner" style={{ marginTop: 0, marginBottom: 20 }} role="status">{message}</div>}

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

              <SpellingSettings />
              <LearnedRow />
              <div className="bk-row">
                <div><b>شرح الشاشات</b><small>{guides ? 'يظهر من جديد في كل شاشة تفتحها.' : 'الشرح القصير الذي ظهر أول مرة.'}</small></div>
                <button type="button" className="lb-btn" disabled={guides} onClick={() => { showGuidesAgain(user.id); setGuides(true); }}>أعد عرضه</button>
              </div>

              <h3 style={{ fontSize: 17, fontWeight: 700, margin: '32px 0 14px' }}>مفتاح الذكاء الاصطناعي</h3>
              <AiKeySection />

              <h3 style={{ fontSize: 17, fontWeight: 700, margin: '32px 0 14px' }}>أجهزتي</h3>
              {devicesError ? (
                <div className="bk-row"><small role="alert">{devicesError}</small><button type="button" className="lb-btn" onClick={loadDevices}>حاول مجددًا</button></div>
              ) : !devices ? <p className="lb-quiet" role="status">{WAKING}</p>
              : devices.length === 0 ? (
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
                        <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>{d.device_name}{d.is_current && <small className="dev-here">هذا الجهاز</small>}</div>
                        <div style={{ fontSize: 13, color: 'var(--ink-faint)', marginTop: 2 }}>آخر استخدام {getRelativeTime(d.last_seen_at)}</div>
                      </div>
                      <button type="button" className="compose-link" style={{ color: 'var(--ink-soft)' }} onClick={() => { setRenaming(d.id); setRenameVal(d.device_name); }}>
                        إعادة تسمية
                      </button>
                      {!d.is_current && <button type="button" className="compose-link" style={{ color: 'var(--clay)' }} onClick={() => handleRevoke(d)}>
                        إلغاء
                      </button>}
                    </>
                  )}
                </div>
              ))}
              {others > 1 && devices.some(d => d.is_current) && (
                <div className="bk-row"><small>كل متصفح يُحسب جهازًا مستقلًا.</small><button type="button" className="lb-btn" onClick={handleKeepOnlyThis}>أزل الأجهزة الأخرى ({toArabicDigits(others)})</button></div>
              )}

              <h3 style={{ fontSize: 17, fontWeight: 700, margin: '32px 0 10px' }}>نسخ احتياطي مشفّر</h3>
              <BackupSection userId={user.id} />
              <p className="lb-quiet dev-version">إصدار المساعد: <bdi>{helper.health?.version || '—'}</bdi></p>
      </Dialog>

      <ConfirmDialog
        open={!!confirmReq}
        title={confirmReq?.title}
        body={confirmReq?.body}
        confirmLabel={confirmReq?.confirmLabel}
        danger={confirmReq?.danger !== false}
        onConfirm={() => { const r = confirmReq; setConfirmReq(null); r?.onConfirm?.(); }}
        onCancel={() => setConfirmReq(null)}
      />
    </>
  );
}
