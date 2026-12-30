const SESSION_KEY = 'echo_session';
const DEVICE_NAME_KEY = 'echo_device_name';
const DEVICE_UUID_KEY = 'echo_device_uuid';
const PENDING_KEY = 'echo_pending_profile';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

/**
 * @returns {{
 *   token: string,
 *   expiresAt: number,
 *   username: string,
 *   displayName: string,
 *   email: string|null,
 *   deviceUuid?: string,
 *   deviceName?: string,
 *   platform?: string
 * }|null}
 */
export const readSession = () => read(SESSION_KEY);
export const writeSession = (s) => write(SESSION_KEY, s);
export const clearSession = () => { try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ } };

const detect = () => {
  const ua = navigator.userAgent;

  const browser = /Edg\//.test(ua) ? 'Edge'
    : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari'
    : 'Browser';

  const os = /Windows/.test(ua) ? 'Windows'
    : /Android/.test(ua) ? 'Android'
    : /iPhone|iPad/.test(ua) ? 'iOS'
    : /Mac OS X/.test(ua) ? 'macOS'
    : /Linux/.test(ua) ? 'Linux'
    : 'Unknown';

  return { browser, os, platform: `${browser} on ${os}` };
};

/** Auto-detected platform string, e.g. "Chrome on Windows". */
export const getPlatform = () => detect().platform;

/** Suggested friendly device name. User can override it. */
export const getDefaultDeviceName = () => detect().platform;

/** One ID for this browser, made once and never changed. An earlier version saved it without
    quotes and then could not read it back, so each login looked like a new device. */
export const getDeviceUuid = () => {
  let raw = null;
  try { raw = localStorage.getItem(DEVICE_UUID_KEY); } catch { /* storage blocked */ }
  const stored = raw?.match(/^"?([0-9a-f-]{36})"?$/i)?.[1];
  if (stored) return stored;

  let id;
  try {
    id = crypto.randomUUID();
  } catch {
    id = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  write(DEVICE_UUID_KEY, id);
  return id;
};

/** User-facing device name. Falls back to auto-detected platform. */
export const getDeviceName = () => read(DEVICE_NAME_KEY) || getDefaultDeviceName();

/** Persist a user-edited device name. */
export const setDeviceName = (name) => {
  const n = String(name || '').trim();
  if (n) write(DEVICE_NAME_KEY, n);
};

export const readPending = () => read(PENDING_KEY);
export const writePending = (p) => write(PENDING_KEY, p);
export const clearPending = () => { try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ } };
