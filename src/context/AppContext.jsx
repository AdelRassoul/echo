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
  getPlatform,
  readPending
} from '../api/session';
import { saveLocalProfile, listLocalProfiles, ensureLocalSeed } from '../api/localApi';

const AppContext = createContext();

export const AppProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [leaseInfo, setLeaseInfo] = useState(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const renewSilently = useCallback(async (sess) => {
    if (!sess?.token) return;
    try {
      const r = await renewLease(sess.token);
      const ms = Date.parse(r.new_expires_at);
      if (!Number.isFinite(ms)) return;
      const next = { ...sess, expiresAt: ms };
      writeSession(next);
      setLeaseInfo({ expiresAt: ms });
    } catch (err) {
      if (err?.status === 401) {
        clearSession();
        setUser(null);
        setLeaseInfo(null);
      }
    }
  }, []);

  useEffect(() => {
    const sess = readSession();

    if (!sess?.token || !sess.expiresAt || sess.expiresAt <= Date.now()) {
      clearSession();
      setLoading(false);
    } else {
      let next = sess;

      // Migrate older sessions that predate device_uuid support.
      if (!next.deviceUuid) {
        next = {
          ...next,
          deviceUuid: getDeviceUuid(),
          deviceName: next.deviceName || getDeviceName(),
          platform: next.platform || getPlatform()
        };
        writeSession(next);
      }

      setUser({
        id: next.username,
        username: next.username,
        displayName: next.displayName,
        email: next.email,
        deviceUuid: next.deviceUuid,
        deviceName: next.deviceName
      });
      setLeaseInfo({ expiresAt: next.expiresAt });
      setLoading(false);

      if (navigator.onLine) renewSilently(next);
    }

    const on = () => {
      setIsOnline(true);
      const s = readSession();
      if (s?.token && s.expiresAt > Date.now()) renewSilently(s);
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
    const deviceUuid = getDeviceUuid();
    const platform = getPlatform();

    const editedName = String(deviceName || '').trim();
    const finalName = editedName || getDeviceName() || getDefaultDeviceName();

    if (editedName) setDeviceName(editedName);

    const res = await deviceLogin({
      username,
      password,
      device_uuid: deviceUuid,
      device_name: finalName,
      platform
    });

    const ms = Date.parse(res.expires_at);
    const pending = readPending();
    const profiles = await listLocalProfiles().catch(() => []);
    const known = profiles.find(p => p.username === username);
    const displayName = known?.displayName || (pending?.username === username ? pending.displayName : username);
    const email = known?.email || (pending?.username === username ? pending.email : null);

    const sess = {
      token: res.token,
      expiresAt: ms,
      username,
      displayName,
      email,
      deviceUuid: res.device_uuid || deviceUuid,
      deviceName: res.device_name || finalName,
      platform
    };

    writeSession(sess);
    await ensureLocalSeed(username, displayName).catch(() => {});
    saveLocalProfile({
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
      deviceUuid: sess.deviceUuid,
      deviceName: sess.deviceName
    });
    setLeaseInfo({ expiresAt: ms });
    navigate('/projects');
  };

  const register = async (data) => apiRegister(data);

  /**
   * Logout with two modes:
   * - Normal Sign Out (default): Clears local session only. Lease remains valid for offline access.
   * - Full Revoke (guestMode=true): Calls /device/revoke to kill the server-side lease, then clears local session.
   */
  const logout = async (guestMode = false) => {
    const sess = readSession();
    
    if (guestMode && sess?.token) {
      try {
        await revokeLease(sess.token);
      } catch (err) {
        console.error('[echo] Failed to revoke lease on logout:', err);
        // Proceed to clear local state even if server call fails, 
        // ensuring user is logged out locally regardless.
      }
    }
    
    clearSession();
    setUser(null);
    setLeaseInfo(null);
    navigate('/');
  };

  const loginOffline = (profile) => {
    if (!profile.isLeaseValid) throw new Error('انتهى الوصول دون اتصال');
    setUser({
      id: profile.cloudUserId,
      username: profile.username,
      displayName: profile.displayName,
      email: profile.email || null
    });
    setLeaseInfo({ expiresAt: profile.leaseExpiresAt });
    navigate('/projects');
  };

  return (
    <AppContext.Provider value={{
      user,
      leaseInfo,
      isOnline,
      loading,
      login,
      register,
      logout,
      loginOffline
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);