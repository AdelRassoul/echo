import { useEffect, useMemo, useRef, useState } from 'react';
import Dialog from './Dialog';
import { getTree } from '../api/nodes';
import { exportBooks, exportProject, inspectImport, applyImport, cancelImport } from '../api/library';
import { toArabicDigits } from '../utils';

const itemsLabel = (n) =>
  n === 0 ? 'لم تختر شيئًا' : n === 1 ? 'عنصر واحد' : n === 2 ? 'عنصران' : n <= 10 ? `${toArabicDigits(n)} عناصر` : `${toArabicDigits(n)} عنصرًا`;

/* Checkbox tree. A folder's box covers everything inside it; `picked` holds
   every chosen id, folders included. */
function Tree({ items, picked, onChange }) {
  const children = useMemo(() => {
    const map = new Map();
    items.forEach(i => { const p = i.parent ?? null; map.set(p, [...(map.get(p) || []), i]); });
    return map;
  }, [items]);

  const inside = (id) => (children.get(id) || []).flatMap(c => [c.id, ...inside(c.id)]);

  const toggle = (item) => {
    const next = new Set(picked);
    const family = [item.id, ...inside(item.id)];
    const on = !family.every(id => next.has(id));
    family.forEach(id => (on ? next.add(id) : next.delete(id)));
    /* A folder stays ticked only while all of its contents are. */
    const parents = new Map(items.map(i => [i.id, i.parent ?? null]));
    for (let p = parents.get(item.id); p !== null && p !== undefined; p = parents.get(p)) {
      if (inside(p).every(id => next.has(id))) next.add(p); else next.delete(p);
    }
    onChange(next);
  };

  const level = (parent) => (
    <ul className="lb-tree">
      {(children.get(parent) || []).map(item => {
        const within = inside(item.id);
        const some = within.some(id => picked.has(id)) && !picked.has(item.id);
        return (
          <li key={item.id}>
            <label className={item.dim ? 'dim' : ''}>
              <input
                type="checkbox"
                checked={picked.has(item.id)}
                disabled={item.dim}
                ref={(el) => { if (el) el.indeterminate = some; }}
                onChange={() => toggle(item)}
              />
              <span className={`lb-iname${item.folder ? ' folder' : ''}`}>{item.name}</span>
              {item.note && <small>{item.note}</small>}
            </label>
            {within.length > 0 && level(item.id)}
          </li>
        );
      })}
    </ul>
  );
  return level(null);
}

export function Picker({ items, picked, onChange }) {
  const usable = items.filter(i => !i.dim);
  const all = usable.length > 0 && usable.every(i => picked.has(i.id));
  return (
    <>
      <label className="lb-all">
        <input type="checkbox" checked={all} disabled={usable.length === 0} onChange={() => onChange(new Set(all ? [] : usable.map(i => i.id)))} />
        <span>تحديد الكل</span>
        <small>{itemsLabel(usable.filter(i => picked.has(i.id) && !i.folder).length)}</small>
      </label>
      <Tree items={items} picked={picked} onChange={onChange} />
    </>
  );
}

const Actions = ({ label, busyLabel, busy, disabled, onGo, onClose }) => (
  <>
    <button type="button" className="lb-btn" onClick={onClose} disabled={busy}>إلغاء</button>
    <button type="button" className="lb-btn main" onClick={onGo} disabled={busy || disabled}>{busy ? busyLabel : label}</button>
  </>
);

const Snapshots = ({ on, set }) => (
  <label className="lb-all lb-option">
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
    <span>تضمين اللقطات المحفوظة</span>
  </label>
);

const nodeItem = (id, parent, kind, name) => ({ id, parent, name, folder: kind === 'folder', note: kind === 'folder' ? null : kind });

/* ---------- export ---------- */

function useJob(onDone) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (job) => {
    setBusy(true); setError('');
    try { await job(); onDone?.(); }
    catch (err) { setError(err?.message || 'تعذّر إتمام العملية'); setBusy(false); }
  };
  return { busy, error, setError, run };
}

export function ExportProjectDialog({ project, onClose }) {
  const [items, setItems] = useState(null);
  const [picked, setPicked] = useState(new Set());
  const [snapshots, setSnapshots] = useState(true);
  const { busy, error, setError, run } = useJob(onClose);

  useEffect(() => {
    getTree(project.id).then(nodes => {
      setItems(nodes.map(n => nodeItem(n.id, n.parentId, n.type, n.name)));
      setPicked(new Set(nodes.map(n => n.id)));
    }).catch(err => setError(err?.message || 'تعذّر تحميل الملفات'));
  }, [project.id]);

  return (
    <Dialog
      title={`تصدير «${project.name}»`}
      note="اختر الملفات التي تريد حفظها في ملف واحد. يمكنك استيرادها لاحقًا على هذا الجهاز أو غيره."
      locked={busy}
      onClose={onClose}
      footer={<Actions label="تصدير" busyLabel="جارٍ التصدير…" busy={busy} disabled={picked.size === 0} onClose={onClose}
        onGo={() => run(() => exportProject(project.id, picked.size === items.length ? null : [...picked], snapshots, project.name))} />}
    >
      {error && <div className="lb-error" role="alert">{error}</div>}
      {items === null ? !error && <p className="lb-quiet">جارٍ التحميل…</p>
        : items.length === 0 ? <p className="lb-quiet">المشروع فارغ، لا يوجد ما يُصدَّر.</p>
        : <><Picker items={items} picked={picked} onChange={setPicked} /><Snapshots on={snapshots} set={setSnapshots} /></>}
    </Dialog>
  );
}

export function ExportBooksDialog({ books, userId, onClose }) {
  const [picked, setPicked] = useState(new Set(books.map(b => b.id)));
  const { busy, error, run } = useJob(onClose);
  const chosen = books.filter(b => picked.has(b.id));
  return (
    <Dialog
      title="تصدير من المكتبة"
      note="تُصدَّر الكتب جاهزة للبحث، فلا يحتاج الجهاز الآخر إلى تجهيزها من جديد."
      locked={busy}
      onClose={onClose}
      footer={<Actions label="تصدير" busyLabel="جارٍ التصدير…" busy={busy} disabled={chosen.length === 0} onClose={onClose}
        onGo={() => run(() => exportBooks(userId, chosen.map(b => b.id), chosen.length === 1 ? chosen[0].title : 'مكتبة صدى'))} />}
    >
      {error && <div className="lb-error" role="alert">{error}</div>}
      <Picker items={books.map(b => ({ id: b.id, parent: null, name: b.title, note: b.author || b.kind }))} picked={picked} onChange={setPicked} />
    </Dialog>
  );
}

/* ---------- import ---------- */

export function ImportButton({ onFile }) {
  const input = useRef(null);
  return (
    <>
      <button type="button" className="lb-btn" onClick={() => input.current?.click()}>استيراد</button>
      <input ref={input} type="file" accept=".echo" className="pl-hidden-input" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </>
  );
}

export function ImportDialog({ file, opened, userId, projects, onClose, onDone }) {
  const [found, setFound] = useState(null);
  const [picked, setPicked] = useState(new Set());
  const [target, setTarget] = useState('');
  const [snapshots, setSnapshots] = useState(true);
  const [result, setResult] = useState('');
  const { busy, error, setError, run } = useJob();
  const importId = useRef(null);

  useEffect(() => {
    let alive = true;
    (opened ? Promise.resolve(opened) : inspectImport(userId, file)).then(r => {
      if (!alive) { if (!opened) cancelImport(r.import_id).catch(() => {}); return; }
      importId.current = r.import_id;
      const items = r.kind === 'library'
        ? r.books.map(b => ({ id: b.key, parent: null, name: b.title, dim: b.already_in_library, note: b.already_in_library ? 'موجود في مكتبتك' : (b.author || b.kind) }))
        : r.nodes.map(n => nodeItem(n.key, n.parent ?? null, n.kind, n.name));
      setFound({ ...r, items });
      setPicked(new Set(items.filter(i => !i.dim).map(i => i.id)));
    }).catch(err => { if (alive) setError(err?.message || 'تعذّرت قراءة الملف'); });
    return () => { alive = false; };
  }, [file, opened, userId]);

  const close = () => {
    if (importId.current && !result && !opened) cancelImport(importId.current).catch(() => {});
    onClose();
  };

  const isLibrary = found?.kind === 'library';
  const go = () => run(async () => {
    const r = await applyImport(userId, importId.current, { keys: [...picked], targetProjectId: target ? Number(target) : null, includeSnapshots: snapshots });
    onDone(r.kind);
    if (r.kind === 'library' && r.skipped === 0) { onClose(); return; }
    setResult(r.kind === 'library'
      ? `أُضيف: ${itemsLabel(r.added)}. وتُجوهل ما هو موجود من قبل.`
      : target ? 'أُضيفت الملفات إلى المشروع. ما تشابه اسمه أُضيف برقم، ولم يُستبدل شيء.' : 'أُنشئ المشروع، وتجده في قائمة المشاريع.');
  });

  return (
    <Dialog
      title={found && !isLibrary ? `استيراد «${found.project.title}»` : 'استيراد'}
      note={found && !result ? 'اختر ما تريد إضافته. لن يُستبدل شيء موجود لديك.' : null}
      locked={busy && !result}
      onClose={close}
      footer={result
        ? <button type="button" className="lb-btn main" onClick={onClose}>تم</button>
        : <Actions label="استيراد" busyLabel="جارٍ الاستيراد…" busy={busy} disabled={!found || picked.size === 0} onGo={go} onClose={close} />}
    >
      {error && <div className="lb-error" role="alert">{error}</div>}
      {result ? <p className="lb-result" role="status">{result}</p>
        : !found ? !error && <p className="lb-quiet">جارٍ القراءة…</p>
        : (
          <>
            {!isLibrary && (
              <label className="lb-field">
                <span>أضف إلى</span>
                <select value={target} onChange={(e) => setTarget(e.target.value)}>
                  <option value="">مشروع جديد</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
            <Picker items={found.items} picked={picked} onChange={setPicked} />
            {!isLibrary && <Snapshots on={snapshots} set={setSnapshots} />}
          </>
        )}
    </Dialog>
  );
}
