/* ============================================================
   Echo Cloud — HTTP client
   Point at your local backend with:  VITE_API_URL=http://127.0.0.1:8000
   (create a .env file at the project root, then restart the dev server)
   ============================================================ */

const BASE = (import.meta.env?.VITE_API_URL || 'https://echo-backend-p65q.onrender.com').replace(/\/+$/, '');

export const API_BASE = BASE;

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(path, { method = 'POST', body, timeout = 30000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);

  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      throw new ApiError('انتهت مهلة الاتصال. قد يكون الخادم يستيقظ الآن — حاول مرة أخرى بعد لحظات.', 0);
    }
    throw new ApiError('تعذّر الاتصال بالخادم. تحقق من اتصالك ثم حاول مجددًا.', 0);
  }
  clearTimeout(timer);

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }

  if (!res.ok) {
    const detail = data && typeof data === 'object' ? (data.detail ?? data.message) : data;
    throw new ApiError(typeof detail === 'string' && detail ? detail : `خطأ من الخادم (${res.status})`, res.status);
  }
  return data;
}

/* Lease endpoints take the raw token string as the JSON body. */
export const http = {
  register: (payload) => request('/register', { body: payload }),
  verifyEmail: (payload) => request('/verify-email', { body: payload }),
  deviceLogin: (payload) => request('/device/login', { body: payload }),
  renewLease: (token) => request('/lease/renew', { body: token }),
  revokeDevice: (token) => request('/device/revoke', { body: token })
};