/* Encrypted backups: helper → encrypted here → storage. The cloud only ever sees sealed bytes. */
import { request } from './client';
import { helperBlob, helperForm } from './helper';
import { localUserIdFor } from './projects';
import { readSession } from './session';
import { decrypt, encrypt, sha256 } from './crypto';

const LONG = 10 * 60 * 1000;
const SCHEMA = 7;

export const canReachCloud = () => !!readSession()?.token;
const cloud = (path, body = {}) => request(`/backup/${path}`, { body: { token: readSession()?.token || '', ...body } });

const transfer = async (url, options, failed) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LONG);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    if (!res.ok) throw new Error();
    return new Uint8Array(await res.arrayBuffer());
  } catch { throw new Error(failed); }
  finally { clearTimeout(timer); }
};

export const listBackups = async () => {
  const r = await cloud('list');
  return {
    used: r.used_bytes, quota: r.quota_bytes,
    items: r.backups.map(b => ({ id: b.backup_id, size: b.size_bytes, library: b.includes_library, at: Date.parse(b.created_at), device: b.device_name }))
  };
};

export const deleteBackup = (id) => cloud('delete', { backup_id: id });

export const createBackup = async (user, { projectIds, bookIds }, passphrase, onStep) => {
  onStep('نجمع مشاريعك وكتبك…');
  const file = await helperBlob('/export/backup', { body: { user_id: localUserIdFor(user), project_ids: projectIds, book_ids: bookIds }, timeoutMs: LONG });
  onStep('نشفّر النسخة على جهازك…');
  const sealed = await encrypt(await file.arrayBuffer(), passphrase);
  onStep('نرفع النسخة المشفّرة…');
  const { storage_path, upload_url } = await cloud('start', { size_bytes: sealed.length });
  await transfer(upload_url, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: sealed }, 'تعذّر رفع النسخة. تحقق من الشبكة ثم حاول مجددًا.');
  onStep('نتأكد من وصولها كاملة…');
  await cloud('finish', { storage_path, size_bytes: sealed.length, sha256: await sha256(sealed), includes_library: bookIds.length > 0, app_schema_version: SCHEMA });
};

/* The downloaded copy is returned, so a mistyped passphrase does not download it again. */
export const fetchBackup = async (id) => {
  const { download_url, sha256: expected } = await cloud('download', { backup_id: id });
  const bytes = await transfer(download_url, {}, 'تعذّر تنزيل النسخة. تحقق من الشبكة ثم حاول مجددًا.');
  if (await sha256(bytes) !== expected) throw new Error('وصلت النسخة ناقصة أو متغيّرة. أعد المحاولة.');
  return bytes;
};

/* null when the passphrase is wrong. */
export const openBackup = async (user, bytes, passphrase) => {
  const plain = await decrypt(bytes, passphrase);
  if (!plain) return null;
  const form = new FormData();
  form.append('file', new Blob([plain]), 'backup.echo');
  return (await helperForm(`/import/backup?user_id=${localUserIdFor(user)}`, form, { timeoutMs: LONG })).items;
};
