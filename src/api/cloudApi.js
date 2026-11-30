import { initialMockData, mockHash } from './mockData';
import { generateId, getDeviceId } from '../utils';

const delay = () => new Promise(resolve => setTimeout(resolve, 150 + Math.random() * 250));


export const DEMO_ACCOUNT = { username: 'writer1', password: '123456' };

const loadCloudData = () => {
  let data = null;
  try {
    const stored = localStorage.getItem('echo_cloud_db');
    data = stored ? JSON.parse(stored) : null;
  } catch {
    data = null;
  }

  if (!data || !Array.isArray(data.accounts)) {
    data = JSON.parse(JSON.stringify(initialMockData.cloud));
  }

  // heal seeded accounts that were stored with a placeholder hash
  let healed = false;
  data.accounts = data.accounts.map(a => {
    if (!a.password_hash || String(a.password_hash).startsWith('hashed_password_')) {
      healed = true;
      return { ...a, password_hash: mockHash(DEMO_ACCOUNT.password), status: a.status || 'active' };
    }
    return a;
  });

  if (!Array.isArray(data.devices)) data.devices = [];
  if (!Array.isArray(data.offline_leases)) data.offline_leases = [];
  if (!Array.isArray(data.backups)) data.backups = [];

  if (healed) localStorage.setItem('echo_cloud_db', JSON.stringify(data));
  return data;
};



const saveCloudData = (data) => {
  localStorage.setItem('echo_cloud_db', JSON.stringify(data));
};

// Helper to load/save session
const loadSession = () => {
  const stored = localStorage.getItem('echo_session');
  return stored ? JSON.parse(stored) : { ...initialMockData.currentSession };
};

const saveSession = (session) => {
  localStorage.setItem('echo_session', JSON.stringify(session));
};

// === AUTH FUNCTIONS ===

export const register = async ({ username, displayName, email, password }) => {
  await delay();
  const data = loadCloudData();
  
  // Check if username exists
  if (data.accounts.find(a => a.username === username)) {
    throw new Error('اسم المستخدم موجود مسبقاً');
  }
  
  // Create account
  const now = Date.now();
  const accountId = generateId();
  const deviceId = getDeviceId(); // Get persistent device ID
  const leaseId = generateId();
  const token = 'token_' + Math.random().toString(36).substr(2, 16);
  
  const newAccount = {
    id: accountId,
    username,
    email,
    display_name: displayName,
    password_hash: mockHash(password), // Mock only
    status: 'active',
    created_at: now,
    updated_at: now
  };
  
  const newDevice = {
    id: deviceId,
    cloud_user_id: accountId,
    device_name: 'جهازي', // Default name, can be changed in settings
    device_type: 'desktop',
    last_seen_at: now,
    created_at: now,
    is_revoked: false
  };
  
  const newLease = {
    id: leaseId,
    cloud_user_id: accountId,
    device_id: deviceId,
    token,
    token_hash: mockHash(token),
    issued_at: now,
    expires_at: now + 86400000, // 24 hours
    is_revoked: false
  };
  
  data.accounts.push(newAccount);
  data.devices.push(newDevice);
  data.offline_leases.push(newLease);
  saveCloudData(data);
  
  // Save session
  const session = {
    cloudUserId: accountId,
    deviceId,
    leaseToken: token,
    leaseExpiresAt: newLease.expires_at,
    isOnline: true
  };
  saveSession(session);
  
  return {
    user: newAccount,
    device: newDevice,
    lease: { token, expiresAt: newLease.expires_at }
  };
};

export const login = async ({ username, password }) => {
  await delay();
  const data = loadCloudData();
  
  const account = data.accounts.find(a => a.username === username);
  if (!account) {
    throw new Error('اسم المستخدم غير موجود');
  }
  
  if (account.status !== 'active') {
    throw new Error('الحساب معلق أو ملغى');
  }
  
  // Mock password check
  if (account.password_hash !== mockHash(password)) {
    throw new Error('كلمة المرور غير صحيحة');
  }
  
  // Get or create device
  const deviceId = getDeviceId(); // Get persistent device ID
  let device = data.devices.find(d => d.id === deviceId && d.cloud_user_id === account.id);
  const now = Date.now();
  
  if (device) {
    if (device.is_revoked) {
      throw new Error('هذا الجهاز ملغى، يرجى استخدام جهاز آخر');
    }
    device.last_seen_at = now;
  } else {
    // New device for this account
    device = {
      id: deviceId,
      cloud_user_id: account.id,
      device_name: 'جهازي',
      device_type: 'desktop',
      last_seen_at: now,
      created_at: now,
      is_revoked: false
    };
    data.devices.push(device);
  }
  
  // Create new lease
  const token = 'token_' + Math.random().toString(36).substr(2, 16);
  const newLease = {
    id: generateId(),
    cloud_user_id: account.id,
    device_id: deviceId,
    token,
    token_hash: mockHash(token),
    issued_at: now,
    expires_at: now + 86400000,
    is_revoked: false
  };
  data.offline_leases.push(newLease);
  saveCloudData(data);
  
  // Save session
  const session = {
    cloudUserId: account.id,
    deviceId,
    leaseToken: token,
    leaseExpiresAt: newLease.expires_at,
    isOnline: true
  };
  saveSession(session);
  
  return {
    user: account,
    device,
    lease: { token, expiresAt: newLease.expires_at }
  };
};

export const renewLease = async () => {
  await delay();
  const session = loadSession();
  if (!session.cloudUserId) throw new Error('غير مسجل الدخول');
  
  const data = loadCloudData();
  const lease = data.offline_leases.find(
    l => l.cloud_user_id === session.cloudUserId && l.device_id === session.deviceId && !l.is_revoked
  );
  
  if (!lease) throw new Error('لا يوجد إيجار صالح');
  
  const now = Date.now();
  lease.expires_at = now + 86400000;
  lease.issued_at = now;
  saveCloudData(data);
  
  session.leaseExpiresAt = lease.expires_at;
  saveSession(session);
  
  return { expiresAt: lease.expiresAt };
};

export const revokeLease = async () => {
  await delay();
  const session = loadSession();
  const data = loadCloudData();
  
  const lease = data.offline_leases.find(
    l => l.cloud_user_id === session.cloudUserId && l.device_id === session.deviceId && !l.is_revoked
  );
  
  if (lease) {
    lease.is_revoked = true;
    saveCloudData(data);
  }
  
  localStorage.removeItem('echo_session');
};

export const listDevices = async () => {
  await delay();
  const session = loadSession();
  const data = loadCloudData();
  return data.devices.filter(d => d.cloud_user_id === session.cloudUserId && !d.is_revoked);
};

export const revokeDevice = async (deviceId) => {
  await delay();
  const data = loadCloudData();
  const device = data.devices.find(d => d.id === deviceId);
  if (device) {
    device.is_revoked = true;
    // Revoke all leases for this device
    data.offline_leases.forEach(l => {
      if (l.device_id === deviceId) l.is_revoked = true;
    });
    saveCloudData(data);
  }
};

export const getSession = () => {
  return loadSession();
};

export const setOnlineStatus = (isOnline) => {
  const session = loadSession();
  session.isOnline = isOnline;
  saveSession(session);
};

export const clearSession = () => {
  localStorage.removeItem('echo_session');
};


// === BACKUPS ===

export const createBackup = async (passphrase) => {
  await delay();
  if (!passphrase || passphrase.length < 4) {
    throw new Error('عبارة المرور يجب أن تكون ٤ أحرف على الأقل');
  }
  const data = loadCloudData();
  const now = Date.now();
  const backup = {
    id: generateId(),
    cloud_user_id: getSession().cloudUserId,
    created_at: now,
    size: Math.floor(Math.random() * 5000000) + 1000000, // Mock size
    sha256: 'sha256_' + Math.random().toString(36).substr(2, 16),
    storage_path: '/backups/' + now + '.enc',
    encrypted: true,
    includes_library: true
  };
  data.backups.push(backup);
  saveCloudData(data);
  return backup;
};

export const listBackups = async () => {
  await delay();
  const session = loadSession();
  const data = loadCloudData();
  return data.backups.filter(b => b.cloud_user_id === session.cloudUserId);
};

export const restoreBackup = async (backupId, passphrase) => {
  await delay();
  if (!passphrase) throw new Error('عبارة المرور مطلوبة');
  // Mock restore
  return { success: true };
};

// === DEVICE MANAGEMENT ===

export const renameDevice = async (deviceId, newName) => {
  await delay();
  const data = loadCloudData();
  const device = data.devices.find(d => d.id === deviceId);
  if (device) {
    device.device_name = newName;
    saveCloudData(data);
  }
};

// === WEB SNIPPETS ===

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