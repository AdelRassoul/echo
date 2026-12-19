/**
 * Typed HTTP client for the Echo auth backend.
 * Handles the three error shapes (string detail / verification object / 422 array),
 * cold-start timeouts, and the resend cooldown.
 *
 * Auth style: ALL endpoints use JSON body only. NO Authorization headers anywhere.
 *
 * @typedef {'message'|'verification'|'validation'|'cooldown'|'network'|'timeout'} ApiErrorKind
 * @typedef {{field: string, msg: string}} ValidationItem
 * @typedef {{message: string, email: string, needs_verification: boolean}} RegisterResult
 * @typedef {{message: string}} MessageResult
 * @typedef {{message: string, token: string, expires_at: string, device_uuid?: string, device_name?: string}} DeviceLoginResult
 * @typedef {{message: string, new_expires_at: string}} RenewResult
 */

export const API_LOCAL = 'http://127.0.0.1:8000';
export const API_PROD = 'https://echo-backend-p65q.onrender.com';

const envBase = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_URL : undefined;
export const API_BASE = envBase || API_PROD;
console.log('[echo] API base:', API_BASE);

/** Generous: Render free tier can take ~50s to wake. */
export const DEFAULT_TIMEOUT_MS = 70_000;

export class ApiError extends Error {
  /**
   * @param {ApiErrorKind} kind
   * @param {string} message Arabic, UI-ready
   * @param {{status?: number, email?: string|null, fields?: ValidationItem[]|null, seconds?: number, raw?: unknown}} [meta]
   */
  constructor(kind, message, meta = {}) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = meta.status ?? 0;
    this.email = meta.email ?? null;
    this.fields = meta.fields ?? null;
    this.seconds = meta.seconds ?? 0;
    this.raw = meta.raw ?? null;
  }
}

const ARABIC = {
  'Invalid username or password': 'اسم المستخدم أو كلمة المرور غير صحيحة',
  'Email already registered': 'البريد الإلكتروني مسجّل مسبقًا',
  'Username already taken': 'اسم المستخدم مأخوذ بالفعل',
  'Invalid verification code': 'رمز التحقق غير صحيح',
  'Verification code expired. Request a new code.': 'انتهت صلاحية الرمز. اطلب رمزًا جديدًا.',
  'User not found': 'الحساب غير موجود',
  'Invalid or revoked token': 'انتهت الجلسة أو أُلغيت. سجّل الدخول من جديد.',
  'Token expired': 'انتهت الجلسة. سجّل الدخول من جديد.',
  'Invalid token format': 'جلسة غير صالحة. سجّل الدخول من جديد.',
  'Invalid token': 'جلسة غير صالحة',
  'Device not found': 'الجهاز غير موجود'
};

const arabicFor = (detail) => ARABIC[detail] || (typeof detail === 'string' && detail ? detail : 'حدث خطأ غير متوقع');

/**
 * @param {string} path
 * @param {{method?: string, body?: unknown, timeoutMs?: number}} [opts]
 * @returns {Promise<any>}
 */
export async function request(path, { method = 'POST', body = null, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  console.log('[echo] →', method, API_BASE + path, body ?? '');

  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers: body != null ? { 'Content-Type': 'application/json' } : undefined,
      body: body != null ? JSON.stringify(body) : undefined,
      signal: ctrl.signal
    });
  } catch (e) {
    clearTimeout(timer);
    const aborted = e?.name === 'AbortError';
    console.error('[echo] ✗ fetch threw:', method, path, {
      name: e?.name, message: e?.message, payload: body ?? null,
      hint: 'Network tab still shows the real status for this row. A status with empty/HTML body = backend replied without CORS headers (crash/gateway). No status = true connection failure.'
    });
    try {
      localStorage.setItem('echo_last_http', JSON.stringify({
        at: Date.now(), method, path, payload: body ?? null,
        fetchThrew: true, errorName: e?.name || null, errorMessage: e?.message || null
      }));
    } catch { /* ignore */ }
    throw new ApiError(
      aborted ? 'timeout' : 'network',
      aborted
        ? 'انتهت مهلة الاتصال بالخادم. قد يكون في طور الاستيقاظ — حاول مجددًا بعد لحظات.'
        : 'تعذّر الاتصال بالخادم. تحقق من الشبكة ثم حاول مجددًا.',
      { raw: e }
    );
  }
  clearTimeout(timer);

  let raw = null;
  try { raw = await res.text(); } catch { raw = null; }
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }

  console.log('[echo] ←', res.status, method, path, raw ? raw.slice(0, 400) : '(empty body)');
  if (!res.ok) {
    try {
      localStorage.setItem('echo_last_http', JSON.stringify({
        at: Date.now(), method, path, payload: body ?? null,
        status: res.status,
        allowOrigin: res.headers.get('access-control-allow-origin'),
        body: raw ? raw.slice(0, 800) : null
      }));
    } catch { /* ignore */ }
  }

  if (res.ok) return data;

  const detail = data?.detail;

  if (res.status === 403 && detail && typeof detail === 'object' && detail.code === 'EMAIL_NOT_VERIFIED') {
    throw new ApiError('verification', 'يجب التحقق من البريد الإلكتروني قبل الدخول', {
      status: 403, email: detail.email || null, raw: detail
    });
  }

  if (res.status === 422 && Array.isArray(detail)) {
    const fields = detail.map(d => ({
      field: Array.isArray(d?.loc) ? String(d.loc[d.loc.length - 1]) : String(d?.loc ?? ''),
      msg: String(d?.msg ?? '')
    }));
    throw new ApiError('validation', 'تحقق من الحقول: ' + (fields.map(f => f.msg).join(' · ') || 'بيانات غير صالحة'), {
      status: 422, fields, raw: detail
    });
  }

  if (res.status === 429) {
    const m = typeof detail === 'string' ? detail.match(/(\d+)/) : null;
    const seconds = m ? parseInt(m[1], 10) : 60;
    throw new ApiError('cooldown', `انتظر ${seconds} ثانية قبل طلب رمز جديد`, { status: 429, seconds, raw: detail });
  }

  throw new ApiError('message', arabicFor(detail), { status: res.status, raw: detail });
}