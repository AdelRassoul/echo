import { fetchDevices, renameDeviceRequest, revokeDeviceByUuidRequest } from './authApi';
import { readSession, clearSession, getDeviceUuid } from './session';
import { generateId } from '../utils';

const delay = () => new Promise(r => setTimeout(r, 120 + Math.random() * 180));
const uid = () => readSession()?.username || 'guest';

const parseTime = (v) => {
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
};

/* ---------- Backups: still local/mock until backend ships backup endpoints ---------- */

const loadCloudDb = () => {
  try {
    const s = JSON.parse(localStorage.getItem('echo_cloud_db') || 'null');
    if (s && Array.isArray(s.backups)) return s;
  } catch { /* ignore */ }
  return { backups: [] };
};

const saveCloudDb = (d) => localStorage.setItem('echo_cloud_db', JSON.stringify(d));

/**
 * Real backend now handles device creation/update on login.
 * Kept as no-op so old imports do not break.
 */
export const touchDevice = async () => {};

/* ---------- Devices: real backend ---------- */

export const listDevices = async () => {
  const s = readSession();
  if (!s?.token) return [];

  const res = await fetchDevices(s.token);
  const currentUuid = getDeviceUuid();

  return (res.devices || []).map(d => {
    const platform = d.platform || '';
    const isMobile = /iPhone|iPad|Android/i.test(platform);

    return {
      id: d.device_uuid,
      device_uuid: d.device_uuid,
      cloud_user_id: s.username,
      device_name: d.device_name,
      platform,
      device_type: isMobile ? 'mobile' : 'desktop',
      first_seen_at: parseTime(d.first_seen_at),
      last_seen_at: parseTime(d.last_seen_at),
      created_at: parseTime(d.first_seen_at),
      is_revoked: !!d.revoked,
      revoked: !!d.revoked,
      has_active_lease: !!d.has_active_lease,
      lease_expires_at: parseTime(d.lease_expires_at),
      is_current: d.device_uuid === currentUuid
    };
  });
};

export const renameDevice = async (deviceUuid, newName) => {
  const s = readSession();
  if (!s?.token) throw new Error('لا توجد جلسة نشطة');

  const name = String(newName || '').trim();
  if (!name) throw new Error('اسم الجهاز مطلوب');

  await renameDeviceRequest({
    device_uuid: deviceUuid,
    new_name: name,
    token: s.token
  });
};

/**
 * Revoke a device by UUID.
 * If the revoked device is the current one, local session is cleared.
 * Return value lets the UI decide whether to logout/redirect.
 */
export const revokeDevice = async (deviceUuid) => {
  const s = readSession();
  if (!s?.token) throw new Error('لا توجد جلسة نشطة');

  await revokeDeviceByUuidRequest({
    device_uuid: deviceUuid,
    token: s.token
  });

  const isCurrent = deviceUuid === getDeviceUuid();
  if (isCurrent) clearSession();

  return { isCurrent };
};

/* ---------- Backups ---------- */

export const listBackups = async () => {
  await delay();
  return loadCloudDb().backups.filter(b => b.cloud_user_id === uid());
};

export const createBackup = async (passphrase) => {
  await delay();
  if (!passphrase || passphrase.length < 4) throw new Error('عبارة المرور يجب أن تكون ٤ أحرف على الأقل');

  const d = loadCloudDb();
  const now = Date.now();

  const backup = {
    id: generateId(),
    cloud_user_id: uid(),
    created_at: now,
    size: Math.floor(Math.random() * 5000000) + 1000000,
    sha256: 'sha256_' + Math.random().toString(36).slice(2, 18),
    storage_path: '/backups/' + now + '.enc',
    encrypted: true,
    includes_library: true
  };

  d.backups.push(backup);
  saveCloudDb(d);
  return backup;
};

export const restoreBackup = async (backupId, passphrase) => {
  await delay();
  if (!passphrase) throw new Error('عبارة المرور مطلوبة');
  return { success: true };
};

/* ---------- Web snippets: still mock until backend ships search ---------- */

export const findWebSnippet = async (text) => {
  await delay();
  return {
    id: 'web_snip_1',
    text: 'والفجرُ يقبلُ من عينيكِ، والصبحُ يسكرُ من خديكِ، والكونُ يضيقُ إذا خلونا، والكونُ يتسعُ إذا أتيناه.',
    source: 'رسالة الغفران',
    source_url: 'https://example.com/risalat-al-ghufran',
    similarity: 0.91,
    is_generated: 0
  };
};