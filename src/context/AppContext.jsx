import { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { deviceLogin, register as apiRegister, renewLease, revokeLease } from '../api/authApi';
import {
  readSession,
  writeSession,
  clearSession,
  getDeviceUuid,
  getDeviceName,
  getDefaultDeviceName,
  setDeviceName,
  setDeviceUuid,
  getPlatform,
  readPending
} from '../api/session';
import { saveLocalProfile, listLocalProfiles, ensureLocalSeed } from '../api/localApi';
import { linkLocalUser, readHelperLink, toCloudUserId, arabicForCode } from '../api/helper';

const AppContext = createContext();

/* One renew per token per page load — a duplicate in-flight renew must never
   race the first one into a 401 that clears a perfectly good session. */
const renewInFlight = new Set();

const LEGACY_SESSION_KEY = 'echo_session_user';

export const AppProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [leaseInfo, setLeaseInfo] = useState(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [loading, setLoading] = useState(true);
  const [localUserId, setLocalUserId] = useState(null);
  const [helperLinkError, setHelperLinkError] = useState('');
  const navigate = useNavigate();

  const renewSilently = useCallback(async (sess) => {
    if (!sess?.token || sess.offlineOnly) return;
    if (renewInFlight.has(sess.token)) return;
    renewInFlight.add(sess.token);
    try {
      const r = await renewLease(sess.token);
      const ms = Date.parse(r.new_expires_at);
      if (!Number.isFinite(ms)) return;
      const next = { ...sess, expiresAt: ms };
      writeSession(next);
      setLeaseInfo({ expiresAt: ms });
    } catch (err) {
      // Only an authoritative 401 on the token we STILL hold kills the session.
      if (err?.status === 401 && navigator.onLine) {
        const current = readSession();
        if (current?.token === sess.token) {
          console.warn('[echo] server rejected the lease (401) — clearing session');
          clearSession();
          setUser(null);
          setLeaseInfo(null);
        }
      }
    } finally {
      renewInFlight.delete(sess.token);
    }
  }, []);

  useEffect(() => {
    let sess = readSession();

    // Safety net: older builds wrote an orphan key. Adopt it if it is still live.
    if (!sess || (!sess.token && !sess.offlineOnly)) {
      try {
        const legacy = JSON.parse(localStorage.getItem(LEGACY_SESSION_KEY) || 'null');
        if (legacy && legacy.username && legacy.leaseExpiresAt > Date.now()) {
          console.warn('[echo] migrating legacy session key:', LEGACY_SESSION_KEY);
          sess = {
            token: null,
            offlineOnly: true,
            expiresAt: legacy.leaseExpiresAt,
            username: legacy.username,
            displayName: legacy.displayName || legacy.username,
            email: legacy.email || null,
            deviceUuid: getDeviceUuid(),
            deviceName: legacy.deviceName || getDeviceName(),
            platform: legacy.platform || getPlatform()
          };
          writeSession(sess);
        }
      } catch { /* ignore malformed legacy data */ }
    }

    const live = !!sess && sess.expiresAt > Date.now() && (!!sess.token || !!sess.offlineOnly);

    console.log('[echo] boot session:', live
      ? { username: sess.username, expiresAt: sess.expiresAt, offlineOnly: !!sess.offlineOnly }
      : null);

    if (live) {
      let next = sess;
      if (!next.deviceUuid) {
        next = {
          ...next,
          deviceUuid: getDeviceUuid(),
          deviceName: next.deviceName || getDeviceName(),
          platform: next.platform || getPlatform()
        };
        writeSession(next);
      }

      setLocalUserId(next.localUserId ?? readHelperLink(next.username)?.localUserId ?? null);

      setUser({
        id: next.username,
        username: next.username,
        displayName: next.displayName,
        email: next.email || null,
        deviceUuid: next.deviceUuid,
        deviceName: next.deviceName,
        offlineOnly: !!next.offlineOnly
      });
      setLeaseInfo({ expiresAt: next.expiresAt });
      setLoading(false);

      if (navigator.onLine) renewSilently(next);
    } else {
      clearSession();
      setUser(null);
      setLeaseInfo(null);
      setLocalUserId(null);
      setLoading(false);
    }

    const on = () => {
      setIsOnline(true);
      const s = readSession();
      if (s && s.expiresAt > Date.now()) renewSilently(s);
    };
    const off = () => setIsOnline(false);

    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [renewSilently]);

  const login = async ({ username, password, deviceName }) => {
  const localDeviceUuid = getDeviceUuid();
  const platform = getPlatform();

  const edited = String(deviceName || '').trim();
  const fallbackDeviceName = edited || getDeviceName() || getDefaultDeviceName();

  if (edited) {
    setDeviceName(edited);
  }

  const res = await deviceLogin({
    username,
    password,
    device_uuid: localDeviceUuid,
    device_name: fallbackDeviceName,
    platform
  });

  // Backend is now the source of truth for device identity.
  // Accept both snake_case and camelCase in case the response shape varies.
  const backendDeviceUuid =
    res?.device_uuid ??
    res?.deviceUuid ??
    localDeviceUuid;

  const backendDeviceName =
    res?.device_name ??
    res?.deviceName ??
    fallbackDeviceName;

  // Persist the backend-approved identity immediately.
  setDeviceUuid(backendDeviceUuid);
  setDeviceName(backendDeviceName);

  const ms = Date.parse(res.expires_at);

  const pending = readPending();
  const profiles = await listLocalProfiles().catch(() => []);
  const known = profiles.find(p => p.username === username);

  const displayName =
    known?.displayName ||
    (pending?.username === username ? pending.displayName : username);

  const email =
    known?.email ||
    (pending?.username === username ? pending.email : null);

  // The numeric cloud primary key is the only link between the two databases.
  const cloudUserId = toCloudUserId(res.user_id);
  let linkedLocalUserId = null;

  if (cloudUserId !== null) {
    try {
      const localUser = await linkLocalUser({ cloudUserId, username, displayName });
      linkedLocalUserId = localUser?.user_id ?? null;
      setHelperLinkError('');
    } catch (err) {
      setHelperLinkError(err?.message || arabicForCode('helper_network'));
    }
  } else {
    setHelperLinkError(arabicForCode('helper_no_cloud_id'));
  }

  setLocalUserId(linkedLocalUserId);

  const sess = {
    token: res.token,
    expiresAt: ms,
    username,
    displayName,
    email,
    deviceUuid: backendDeviceUuid,
    deviceName: backendDeviceName,
    platform,
    cloudUserId,
    localUserId: linkedLocalUserId
  };

  writeSession(sess);

  await ensureLocalSeed(username, displayName).catch(() => {});

  await saveLocalProfile({
    cloudUserId: username,
    username,
    displayName,
    leaseToken: res.token,
    expiresAt: ms
  }).catch(() => {});

  setUser({
    id: username,
    username,
    displayName,
    email,
    deviceUuid: backendDeviceUuid,
    deviceName: backendDeviceName
  });

  setLeaseInfo({ expiresAt: ms });

  navigate('/projects');
};

  const register = async (data) => apiRegister(data);

  /**
   * Normal sign-out keeps the lease alive for offline access.
   * guestMode revokes the lease server-side first (shared/guest devices).
   */
  const logout = async (guestMode = false) => {
    const sess = readSession();
    if (guestMode && sess?.token) {
      try { await revokeLease(sess.token); } catch { /* local logout still proceeds */ }
    }
    clearSession();
    setUser(null);
    setLeaseInfo(null);
    setLocalUserId(null);
    setHelperLinkError('');
    navigate('/');
  };

  const loginOffline = async (profile) => {
    if (!profile.isLeaseValid) throw new Error('انتهى الوصول دون اتصال');

    const cached = readHelperLink(profile.username);
    let linkedLocalUserId = cached?.localUserId ?? null;

    if (cached) {
      try {
        const localUser = await linkLocalUser({
          cloudUserId: cached.cloudUserId,
          username: profile.username,
          displayName: profile.displayName
        });
        linkedLocalUserId = localUser?.user_id ?? linkedLocalUserId;
        setHelperLinkError('');
      } catch (err) {
        setHelperLinkError(err?.message || arabicForCode('helper_network'));
      }
    } else {
      setHelperLinkError(arabicForCode('helper_no_cloud_id'));
    }

    setLocalUserId(linkedLocalUserId);

    // Persist the offline session so a refresh keeps you in, not out.
    writeSession({
      token: null,
      offlineOnly: true,
      expiresAt: profile.leaseExpiresAt,
      username: profile.username,
      displayName: profile.displayName,
      email: profile.email || null,
      deviceUuid: getDeviceUuid(),
      deviceName: getDeviceName(),
      platform: getPlatform(),
      cloudUserId: cached?.cloudUserId ?? null,
      localUserId: linkedLocalUserId
    });

    setUser({
      id: profile.cloudUserId,
      username: profile.username,
      displayName: profile.displayName,
      email: profile.email || null,
      offlineOnly: true
    });
    setLeaseInfo({ expiresAt: profile.leaseExpiresAt });
    navigate('/projects');
  };

  return (
    <AppContext.Provider value={{ user, leaseInfo, isOnline, loading, localUserId, helperLinkError, login, register, logout, loginOffline }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);