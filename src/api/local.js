/* ============================================================
   Kept in this browser only: the accounts that may open offline,
   and each account's display settings. Writing and books live in
   the local helper, never here.
   ============================================================ */

const KEY = 'echo_local_db';

const read = () => {
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* start clean */ }
  /* Only these two parts are kept, which also clears the demo data of older versions. */
  return {
    app_users: (Array.isArray(stored?.app_users) ? stored.app_users : []).filter(u => !String(u.id || '').startsWith('local_user_')),
    settings: stored?.settings || {}
  };
};

const write = (data) => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ } };

/* ---- accounts of this device ----
   Each keeps its lease: until when it may open without a password, and the lease's own key, so that
   whatever needs the internet works too, without a normal login. Removing the device from another
   one, or signing out as a guest, ends both. */
export const saveLocalProfile = ({ username, displayName, email = null, expiresAt, token }) => {
  const data = read();
  data.app_users = [
    ...data.app_users.filter(u => u.cloud_user_id !== username),
    { id: username, cloud_user_id: username, username, display_name: displayName, email, lease_expires_at: expiresAt, token: token || null, last_login_at: Date.now() }
  ];
  write(data);
};
export const saveLease = (username, { token, expiresAt }) => {
  const data = read();
  data.app_users = data.app_users.map(u => (u.username === username ? { ...u, token, lease_expires_at: expiresAt } : u));
  write(data);
};
export const endLease = (username) => saveLease(username, { token: null, expiresAt: 0 });

export const listLocalProfiles = () => read().app_users.map(u => ({
  id: u.id,
  cloudUserId: u.cloud_user_id,
  username: u.username,
  displayName: u.display_name,
  email: u.email || null,
  token: u.token || null,
  leaseExpiresAt: u.lease_expires_at,
  lastLogin: u.last_login_at,
  isLeaseValid: u.lease_expires_at > Date.now()
}));

/* ---- settings ---- */
const DEFAULTS = {};

export const getSettings = (username) => ({ ...DEFAULTS, ...read().settings[username] });

export const updateSettings = (username, patch) => {
  const data = read();
  data.settings[username] = { ...DEFAULTS, ...data.settings[username], ...patch };
  write(data);
  return data.settings[username];
};
