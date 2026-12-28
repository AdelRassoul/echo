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

/* ---- offline profiles ---- */
export const saveLocalProfile = ({ username, displayName, expiresAt }) => {
  const data = read();
  data.app_users = [
    ...data.app_users.filter(u => u.cloud_user_id !== username),
    { id: username, cloud_user_id: username, username, display_name: displayName, lease_expires_at: expiresAt, last_login_at: Date.now() }
  ];
  write(data);
};

export const listLocalProfiles = () => read().app_users.map(u => ({
  id: u.id,
  cloudUserId: u.cloud_user_id,
  username: u.username,
  displayName: u.display_name,
  leaseExpiresAt: u.lease_expires_at,
  lastLogin: u.last_login_at,
  isLeaseValid: u.lease_expires_at > Date.now()
}));

/* ---- settings ---- */
const DEFAULTS = { classifierMode: 'local' };

export const getSettings = (username) => ({ ...DEFAULTS, ...read().settings[username] });

export const updateSettings = (username, patch) => {
  const data = read();
  data.settings[username] = { ...DEFAULTS, ...data.settings[username], ...patch };
  write(data);
  return data.settings[username];
};
