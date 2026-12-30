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

const API_PROD = 'https://echo-backend-p65q.onrender.com';

const envBase = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_URL : undefined;
const API_BASE = envBase || API_PROD;

/* The free server sleeps when unused. Opening the site wakes it, so it is usually ready by the time it is needed. */
export const wakeServer = () => { fetch(`${API_BASE}/health`).catch(() => {}); };
export const WAKING = 'جارٍ التحميل… قد يستغرق الخادم دقيقة ليستيقظ.';

/** Generous: Render free tier can take ~50s to wake. */
const DEFAULT_TIMEOUT_MS = 70_000;

/* Earlier versions kept the last failed request here, password included. */
try { localStorage.removeItem('echo_last_http'); } catch { /* ignore */ }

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

const BY_CODE = {
  AI_NOT_CONFIGURED: 'المساعد الذكي غير مفعّل على الخادم بعد.',
  AI_UNAVAILABLE: 'خدمة الذكاء لا تستجيب الآن. حاول بعد قليل.',
  AI_OWN_REJECTED: 'رفضت الخدمة مفتاحك أو النموذج المختار. راجعهما في الإعدادات.',
  AI_OWN_CREDIT: 'نفد رصيد مفتاحك لدى الخدمة، أو بلغ حد الإنفاق الذي وضعته.',
  AI_OWN_LIMIT: 'بلغ مفتاحك حدّه لدى الخدمة. انتظر قليلًا ثم حاول مجددًا.',
  AI_BAD_ANSWER: 'لم يصل رد صالح هذه المرة. حاول مجددًا.',
  AI_BUSY: 'الخدمة مزدحمة الآن. انتظر دقيقة ثم حاول مجددًا.',
  AI_BUSY_TODAY: 'بلغ الخادم حدّه اليومي. عد غدًا.',
  AI_LIMIT: 'استعملت طلباتك لهذا اليوم. تتجدد غدًا.',
  AI_TOO_LONG: 'النص أطول مما يُرسل في طلب واحد.',
  AI_EMPTY: 'لا يوجد نص كافٍ للعمل عليه.',
  BACKUP_NOT_CONFIGURED: 'النسخ الاحتياطي غير مفعّل على الخادم بعد.',
  STORAGE_UNAVAILABLE: 'تعذّر الوصول إلى مساحة النسخ. حاول بعد قليل.',
  BACKUP_TOO_LARGE: 'النسخة أكبر من ٥٠ ميغابايت. اختر كتبًا أقل.',
  BACKUP_QUOTA: 'لا تتسع مساحتك لهذه النسخة. احذف نسخة قديمة أو اختر كتبًا أقل.',
  BACKUP_INCOMPLETE: 'لم تصل النسخة كاملة، فلم تُحفظ. أعد المحاولة.',
  BACKUP_NOT_FOUND: 'لم تعد هذه النسخة موجودة.'
};

const arabicFor = (detail) => BY_CODE[detail?.code] || ARABIC[detail] || (typeof detail === 'string' && detail ? detail : 'حدث خطأ غير متوقع');

/**
 * @param {string} path
 * @param {{method?: string, body?: unknown, timeoutMs?: number}} [opts]
 * @returns {Promise<any>}
 */
export async function request(path, { method = 'POST', body = null, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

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

  if (res.status === 429 && typeof detail === 'string') {
    const m = typeof detail === 'string' ? detail.match(/(\d+)/) : null;
    const seconds = m ? parseInt(m[1], 10) : 60;
    throw new ApiError('cooldown', `انتظر ${seconds} ثانية قبل طلب رمز جديد`, { status: 429, seconds, raw: detail });
  }

  throw new ApiError('message', arabicFor(detail), { status: res.status, raw: detail });
}