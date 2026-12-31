import { useEffect, useState } from 'react';
import Dialog from './Dialog';
import ConfirmDialog from './ConfirmDialog';
import { ImportDialog, Picker } from './Transfer';
import { canReachCloud, createBackup, deleteBackup, fetchBackup, listBackups, openBackup } from '../api/backup';
import { MIN_PASSPHRASE, cleanPassphrase } from '../api/crypto';
import { listProjects } from '../api/projects';
import { applyImport, cancelImport, listBooks } from '../api/library';
import { WAKING } from '../api/client';
import { getRelativeTime, toArabicDigits } from '../utils';

const megabytes = (bytes) => (bytes < 100000 ? 'أقل من ٠٫١ ميغابايت' : `${toArabicDigits((bytes / 1e6).toFixed(1)).replace('.', '٫')} ميغابايت`);
const Passphrase = ({ label, value, onChange, ...rest }) => (
  <label className="lb-field">
    <span>{label}</span>
    <input type="password" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
  </label>
);

/* ---------- make a backup ---------- */
function CreateDialog({ userId, onClose, onDone }) {
  const [items, setItems] = useState(null);
  const [picked, setPicked] = useState(new Set());
  const [secret, setSecret] = useState('');
  const [again, setAgain] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [step, setStep] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([listProjects(userId), listBooks(userId)]).then(([projects, books]) => {
      const list = [
        ...projects.map(p => ({ id: `p${p.id}`, parent: null, name: p.name, note: 'مشروع' })),
        ...books.map(b => ({ id: `b${b.id}`, parent: null, name: b.title, note: 'كتاب' }))
      ];
      setItems(list);
      setPicked(new Set(list.map(i => i.id)));
    }).catch(err => setError(err?.message || 'تعذّر تحميل القائمة'));
  }, [userId]);

  const short = cleanPassphrase(secret).length < MIN_PASSPHRASE;
  const differs = cleanPassphrase(secret) !== cleanPassphrase(again);
  const ids = (letter) => [...picked].filter(i => i[0] === letter).map(i => Number(i.slice(1)));

  const go = async () => {
    setError('');
    try {
      await createBackup(userId, { projectIds: ids('p'), bookIds: ids('b') }, secret, setStep);
      onDone();
    } catch (err) { setError(err?.message || 'تعذّر إنشاء النسخة'); setStep(''); }
  };

  return (
    <Dialog
      title="نسخة احتياطية جديدة"
      note="تُشفَّر على جهازك قبل رفعها. الخادم لا يستطيع قراءتها، ولا يعرف أسماء مشاريعك أو كتبك."
      locked={!!step}
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="lb-btn" onClick={onClose} disabled={!!step}>إلغاء</button>
          <button type="button" className="lb-btn main" onClick={go} disabled={!!step || !picked.size || short || differs || !understood}>{step ? 'جارٍ النسخ…' : 'شفّر وارفع'}</button>
        </>
      )}
    >
      {error && <div className="lb-error" role="alert">{error}</div>}
      {step ? <p className="lb-result" role="status">{step}</p>
        : items === null ? !error && <p className="lb-quiet">جارٍ التحميل…</p>
        : items.length === 0 ? <p className="lb-quiet">لا توجد مشاريع أو كتب بعد.</p>
        : (
          <>
            <Picker items={items} picked={picked} onChange={setPicked} />
            <Passphrase label="عبارة المرور للنسخة" value={secret} onChange={setSecret} />
            <Passphrase label="أعد كتابتها" value={again} onChange={setAgain} />
            <p className="lb-quiet" role="status">
              {short ? `اكتب ${toArabicDigits(MIN_PASSPHRASE)} حرفًا على الأقل. أربع كلمات لا رابط بينها أقوى من كلمة معقّدة.` : differs ? 'العبارتان غير متطابقتين.' : 'لا تستعمل كلمة مرور حسابك نفسها.'}
            </p>
            <label className="lb-all lb-option">
              <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
              <span>أفهم أن نسيان هذه العبارة يعني فقدان النسخة نهائيًا، ولا يستطيع أحد استعادتها.</span>
            </label>
          </>
        )}
    </Dialog>
  );
}

/* ---------- bring one back ---------- */
function RestoreDialog({ backup, userId, onClose }) {
  const [bytes, setBytes] = useState(null);
  const [secret, setSecret] = useState('');
  const [parts, setParts] = useState(null);
  const [projects, setProjects] = useState([]);
  const [done, setDone] = useState(new Set());
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const close = () => {
    parts?.filter(p => !done.has(p.import_id)).forEach(p => cancelImport(p.import_id).catch(() => {}));
    onClose();
  };
  const mark = (id) => setDone(prev => new Set(prev).add(id));
  const attempt = async (label, job) => {
    setError(''); setBusy(label);
    try { await job(); } catch (err) { setError(err?.message || 'تعذّرت الاستعادة'); }
    setBusy('');
  };

  const unlock = (e) => {
    e.preventDefault();
    attempt('جارٍ التنزيل وفك التشفير…', async () => {
      const data = bytes || await fetchBackup(backup.id);
      setBytes(data);
      const found = await openBackup(userId, data, secret);
      if (!found) { setError('عبارة المرور غير صحيحة.'); return; }
      setProjects(await listProjects(userId));
      setParts(found);
      setSecret('');
    });
  };
  const restoreAll = () => attempt('جارٍ الاستعادة…', async () => {
    for (const p of parts.filter(x => !done.has(x.import_id))) {
      await applyImport(userId, p.import_id, { keys: null });
      mark(p.import_id);
    }
  });

  const left = parts?.filter(p => !done.has(p.import_id)).length;
  if (open) {
    return <ImportDialog opened={open} userId={userId} projects={projects} onClose={() => setOpen(null)} onDone={() => mark(open.import_id)} />;
  }
  return (
    <Dialog
      title="استعادة نسخة"
      note={parts ? 'تُضاف المشاريع كنسخ جديدة، ولا يُستبدل شيء موجود لديك.' : 'اكتب عبارة المرور التي اخترتها عند إنشاء هذه النسخة.'}
      locked={!!busy}
      onClose={close}
      footer={parts && (
        <>
          <button type="button" className="lb-btn" onClick={close} disabled={!!busy}>إغلاق</button>
          {left > 0 && <button type="button" className="lb-btn main" onClick={restoreAll} disabled={!!busy}>{busy || 'استعد الكل'}</button>}
        </>
      )}
    >
      {error && <div className="lb-error" role="alert">{error}</div>}
      {!parts ? (
        <form onSubmit={unlock}>
          <Passphrase label="عبارة المرور" value={secret} onChange={setSecret} autoFocus />
          <button type="submit" className="lb-btn main" disabled={!!busy || !secret.trim()}>{busy || 'افتح النسخة'}</button>
        </form>
      ) : parts.map(p => (
        <div key={p.import_id} className="bk-row">
          <div>
            <b>{p.kind === 'library' ? 'كتب المكتبة' : p.project.title}</b>
            <small>{p.kind === 'library' ? 'عدد الكتب' : 'عدد الملفات'}: {toArabicDigits((p.books || p.nodes).length)}</small>
          </div>
          {done.has(p.import_id) ? <small>استُعيد</small>
            : <button type="button" className="lb-btn" onClick={() => setOpen(p)} disabled={!!busy}>اختر واستعد</button>}
        </div>
      ))}
    </Dialog>
  );
}

export default function BackupSection({ userId }) {
  const online = canReachCloud();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [making, setMaking] = useState(false);
  const [restoring, setRestoring] = useState(null);
  const [removing, setRemoving] = useState(null);

  const load = () => listBackups().then(setData).catch(err => setError(err?.message || 'تعذّر تحميل النسخ'));
  useEffect(() => { if (online) load(); }, [online]);

  if (!online) return <p className="lb-quiet">سجّل الدخول مرة واحدة على هذا الجهاز لإنشاء نسخة أو استعادتها. بعدها يكفي الاتصال بالإنترنت.</p>;
  return (
    <>
      {error && <div className="lb-error" role="alert">{error}</div>}
      {!data && !error && <p className="lb-quiet">{WAKING}</p>}
      {data && (
        <>
          {data.items.map(b => (
            <div key={b.id} className="bk-row">
              <div>
                <b>{getRelativeTime(b.at)}{b.library ? ' · مع كتب' : ''}</b>
                <small>{megabytes(b.size)}{b.device ? ` · من ${b.device}` : ''}</small>
              </div>
              <button type="button" className="lb-btn" onClick={() => setRestoring(b)}>استعادة</button>
              <button type="button" className="lb-btn" onClick={() => setRemoving(b)}>حذف</button>
            </div>
          ))}
          <div className="bk-row">
            <small>{data.items.length ? `تستعمل ${megabytes(data.used)} من ${toArabicDigits(Math.round(data.quota / 1048576))}` : 'لا توجد نسخ بعد. تُشفَّر النسخة على جهازك، ولا يستطيع الخادم قراءتها.'}</small>
            <button type="button" className="lb-btn main" onClick={() => setMaking(true)}>نسخة جديدة</button>
          </div>
        </>
      )}
      {making && <CreateDialog userId={userId} onClose={() => setMaking(false)} onDone={() => { setMaking(false); setError(''); load(); }} />}
      {restoring && <RestoreDialog backup={restoring} userId={userId} onClose={() => setRestoring(null)} />}
      <ConfirmDialog
        open={!!removing}
        title="حذف النسخة"
        body="ستُحذف هذه النسخة من الخادم نهائيًا. مشاريعك وكتبك على هذا الجهاز لا تتأثر."
        confirmLabel="حذف النسخة"
        danger
        onCancel={() => setRemoving(null)}
        onConfirm={() => { const b = removing; setRemoving(null); deleteBackup(b.id).then(load).catch(err => setError(err?.message || 'تعذّر الحذف')); }}
      />
    </>
  );
}
