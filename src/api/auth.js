import { request, ApiError } from './client';

/** @typedef {import('./client').RegisterResult} RegisterResult */
/** @typedef {import('./client').DeviceLoginResult} DeviceLoginResult */
/** @typedef {import('./client').RenewResult} RenewResult */

/** @param {{username: string, displayName: string, email: string, password: string}} p @returns {Promise<RegisterResult>} */
export const register = (p) => request('/register', {
  body: { username: p.username, display_name: p.displayName, email: p.email, password: p.password }
});

/**
 * @param {string} email
 * @param {string} code 6-digit string
 * Idempotent on the server, so a single retry after a connection-level
 * failure (dropped socket / cold-start reset) is safe.
 */
export const verifyEmail = async (email, code) => {
  try {
    return await request('/verify-email', { body: { email, code } });
  } catch (err) {
    if (err instanceof ApiError && (err.kind === 'network' || err.kind === 'timeout')) {
      console.error('[echo] verify-email connection failure, retrying once:', err.raw);
      return request('/verify-email', { body: { email, code } });
    }
    throw err;
  }
};

/** @param {string} email */
export const resendVerification = (email) => request('/resend-verification', { body: { email } });

/**
 * Main device login.
 * @param {{username: string, password: string, device_uuid: string, device_name: string, platform?: string}} p
 * @returns {Promise<DeviceLoginResult>}
 */
export const deviceLogin = ({ username, password, device_uuid, device_name, platform }) => request('/device/login', {
  body: {
    username,
    password,
    device_uuid,
    device_name,
    ...(platform ? { platform } : {})
  }
});

/** @param {string} token opaque "lease_id.secret" @returns {Promise<RenewResult>} */
export const renewLease = (token) => request('/lease/renew', { body: { token } });

/** @param {string} token */
export const revokeLease = (token) => request('/device/revoke', { body: { token } });

/* ---------- Device management (all POST, token in body) ---------- */

/**
 * GET /user/devices equivalent via POST
 * @param {string} token
 */
export const fetchDevices = (token) => request('/user/devices', {
  body: { token }
});

/**
 * POST /device/rename
 * @param {{device_uuid: string, new_name: string, token: string}} p
 */
export const renameDeviceRequest = ({ device_uuid, new_name, token }) => request('/device/rename', {
  body: { device_uuid, new_name, token }
});

/**
 * POST /device/revoke-by-uuid
 * @param {{device_uuid: string, token: string}} p
 */
export const revokeDeviceByUuidRequest = ({ device_uuid, token }) => request('/device/revoke-by-uuid', {
  body: { device_uuid, token }
});

/** Signs out every other device. @param {string} token @returns {Promise<{removed: number}>} */
export const keepOnlyThisRequest = (token) => request('/device/keep-only-this', { body: { token } });

export const health = () => request('/health', { method: 'GET' });