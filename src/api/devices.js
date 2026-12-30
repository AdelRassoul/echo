/* The account's devices — cloud backend. */
import { fetchDevices, keepOnlyThisRequest, renameDeviceRequest, revokeDeviceByUuidRequest } from './auth';
import { readSession, clearSession, setDeviceName } from './session';

const parseTime = (v) => {
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
};

export const listDevices = async () => {
  const s = readSession();
  if (!s?.token) return [];

  const res = await fetchDevices(s.token);

  return (res.devices || []).filter(d => !d.revoked).map(d => {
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
      is_current: d.current ?? d.device_uuid === s.deviceUuid
    };
  }).sort((a, b) => b.is_current - a.is_current || (b.last_seen_at || 0) - (a.last_seen_at || 0));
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
  if (deviceUuid === s.deviceUuid) setDeviceName(name);   // or the next login would bring the old name back
};

export const keepOnlyThisDevice = () => keepOnlyThisRequest(readSession()?.token || '');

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

  const isCurrent = deviceUuid === s.deviceUuid;
  if (isCurrent) clearSession();

  return { isCurrent };
};
