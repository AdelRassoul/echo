import { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getSession, clearSession,
  login as cloudLogin, register as cloudRegister,
  renewLease, setOnlineStatus, saveLocalProfile, listLocalProfiles
} from '../api';

const USER_KEY = 'echo_session_user';
const readUser = () => { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; } };
const writeUser = (u) => { try { localStorage.setItem(USER_KEY, JSON.stringify(u)); } catch { /* ignore */ } };
const dropUser = () => { try { localStorage.removeItem(USER_KEY); } catch { /* ignore */ } };

const AppContext = createContext();

export const AppProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [leaseInfo, setLeaseInfo] = useState(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const remember = (u, expiresAt, mode) =>
    writeUser({ id: u.id, username: u.username, displayName: u.displayName, deviceId: u.deviceId || null, leaseExpiresAt: expiresAt, mode });

  useEffect(() => {
    let alive = true;

    (async () => {
      const session = getSession();
      const stored = readUser();
      const profiles = await listLocalProfiles().catch(() => []);
      if (!alive) return;

      let restored = null;
      let lease = null;

      if (session?.cloudUserId && session.leaseExpiresAt > Date.now()) {
        const p = profiles.find(x => x.cloudUserId === session.cloudUserId);
        restored = {
          id: session.cloudUserId,
          username: p?.username || stored?.username || '',
          displayName: p?.displayName || stored?.displayName || '',
          deviceId: session.deviceId
        };
        lease = { expiresAt: session.leaseExpiresAt };
      } else if (stored?.id) {
        const p = profiles.find(x => x.cloudUserId === stored.id);
        if (p && p.isLeaseValid) {
          restored = { id: p.cloudUserId, username: p.username, displayName: p.displayName };
          lease = { expiresAt: p.leaseExpiresAt };
        }
      }

      if (restored) { setUser(restored); setLeaseInfo(lease); }
      setLoading(false);
    })();

    const on = () => {
      setIsOnline(true);
      setOnlineStatus(true);
      const s = getSession();
      if (s?.cloudUserId) {
        renewLease()
          .then(r => {
            if (!alive) return;
            setLeaseInfo({ expiresAt: r.expiresAt });
            const st = readUser();
            if (st) writeUser({ ...st, leaseExpiresAt: r.expiresAt });
          })
          .catch(() => {});
      }
    };
    const off = () => { setIsOnline(false); setOnlineStatus(false); };

    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      alive = false;
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const r = await cloudLogin(credentials);
    const u = { id: r.user.id, username: r.user.username, displayName: r.user.display_name, deviceId: r.device.id };
    setUser(u);
    setLeaseInfo({ expiresAt: r.lease.expiresAt });
    remember(u, r.lease.expiresAt, 'online');
    await saveLocalProfile({
      cloudUserId: u.id, username: u.username, displayName: u.displayName,
      leaseToken: r.lease.token, expiresAt: r.lease.expiresAt
    });
    navigate('/projects');
  }, [navigate]);

  const register = useCallback(async (data) => {
    const r = await cloudRegister(data);
    const u = { id: r.user.id, username: r.user.username, displayName: r.user.display_name, deviceId: r.device.id };
    setUser(u);
    setLeaseInfo({ expiresAt: r.lease.expiresAt });
    remember(u, r.lease.expiresAt, 'online');
    await saveLocalProfile({
      cloudUserId: u.id, username: u.username, displayName: u.displayName,
      leaseToken: r.lease.token, expiresAt: r.lease.expiresAt
    });
    navigate('/projects');
  }, [navigate]);

  const loginOffline = useCallback((profile) => {
    if (!profile.isLeaseValid) throw new Error('انتهى الوصول دون اتصال');
    const u = { id: profile.cloudUserId, username: profile.username, displayName: profile.displayName };
    setUser(u);
    setLeaseInfo({ expiresAt: profile.leaseExpiresAt });
    remember(u, profile.leaseExpiresAt, 'offline');
    navigate('/projects');
  }, [navigate]);

  const logout = useCallback(() => {
    setUser(null);
    setLeaseInfo(null);
    clearSession();
    dropUser();
    navigate('/');
  }, [navigate]);

  return (
    <AppContext.Provider value={{ user, leaseInfo, isOnline, loading, login, register, logout, loginOffline }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);