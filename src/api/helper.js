/* ============================================================
   Echo Local Helper — connection layer + local user link.
   Contract: http://127.0.0.1:8731
   Every helper request carries targetAddressSpace:'loopback'.
   ============================================================ */

import { OtherTab, isPhone, phoneFetch } from '../phone/client';
import { readSession, writeSession } from './session';

const HELPER_BASE = 'http://127.0.0.1:8731';
const TIMEOUT_MS = 3000;

export class HelperError extends Error {
  constructor(message, { code = 'helper_error', status = 0, detail = null, raw = null } = {}) {
    super(message);
    this.name = 'HelperError';
    this.code = code;
    this.status = status;
    this.detail = detail;   // raw server text — for logs only, never render
    this.raw = raw;
  }
}

const ARABIC = {
  validation_error: 'تحقق من البيانات المُدخلة.',
  invalid_body: 'تحقق من البيانات المُدخلة.',
  invalid_move: 'لا يمكن نقل المجلد إلى داخل نفسه.',
  parent_not_folder: 'الوجهة المحددة ليست مجلدًا.',
  unsupported_file_type: 'نوع الملف غير مدعوم.',
  not_found: 'العنصر غير موجود.',
  duplicate_name: 'يوجد عنصر بالاسم نفسه في هذا المجلد.',
  stale_write: 'عُدّل هذا الملف من مكان آخر. حفظنا نسختك في اللقطات وحمّلنا أحدث نسخة.',
  snapshot_limit: 'بلغت الحد الأقصى للّقطات (١٠٠ لقطة).',
  duplicate_book: 'هذا الكتاب موجود في مكتبتك.',
  is_backup: 'هذه نسخة احتياطية كاملة. استعدها من الإعدادات.',
  classifier_missing: 'المصنّف غير مثبَّت بعد.',
  model_missing: 'نزّل نموذج البحث أولًا.',
  nothing_selected: 'اختر عنصرًا واحدًا على الأقل.',
  invalid_export: 'هذا الملف ليس ملف تصدير صالحًا من صدى، أو أنه تالف.',
  export_too_new: 'هذا الملف من إصدار أحدث من صدى. حدّث التطبيق أولًا.',
  no_text: 'لا يوجد نص قابل للتحديد. ربما الملف ممسوح ضوئيًا.',
  file_locked: 'الملف محمي بكلمة مرور.',
  internal_error: 'خطأ في المساعد المحلي. حاول مجددًا.',
  payload_too_large: 'حجم البيانات أكبر من المسموح به.',
  invalid_cloud_user_id: 'معرّف الحساب غير صالح.',
  helper_network: 'تعذّر الوصول إلى المساعد المحلي.',
  helper_timeout: 'لم يستجب المساعد خلال ٣ ثوانٍ.',
  helper_permission: 'المتصفح منع الوصول إلى الشبكة المحلية.',
  helper_not_ready: 'المساعد يعمل لكنه لم يؤكد الجاهزية.',
  helper_bad_response: 'وصل رد غير مفهوم من المساعد المحلي.',
  helper_no_cloud_id: 'لم يصل معرّف الحساب الرقمي من الخادم.',
  helper_other_tab: 'صدى مفتوح في تبويب آخر. أغلقه لتتابع هنا.',
  helper_not_linked: 'لم يُربط الحساب بالمساعد المحلي بعد. اضغط «الاتصال بالمساعد» ثم سجّل الدخول مجددًا.'
};

export const arabicForCode = (code, status = 0) =>
  ARABIC[code] || (status >= 500 ? 'خطأ في المساعد المحلي. حاول مجددًا.' : 'تعذّر إتمام العملية. حاول مجددًا.');

export const PERMISSION_HINT = 'اسمح لهذا الموقع بالوصول إلى الشبكة المحلية من إعدادات الموقع في المتصفح، ثم أعد المحاولة.';

/* ---- observable connection state ---- */
let state = { status: 'unknown', health: null, error: null, checkedAt: 0 };
const listeners = new Set();

export const getHelperState = () => state;
export const subscribeHelper = (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const publish = (patch) => { state = { ...state, ...patch }; listeners.forEach(fn => fn()); };

async function isPermissionDenied(err) {
  if (err?.code !== 'helper_network') return false;
  try {
    const p = await navigator.permissions?.query({ name: 'local-network-access' });
    if (p?.state === 'denied') return true;
  } catch { /* name unsupported in this browser */ }
  const text = String(err?.raw?.message || '').toLowerCase();
  return /permission|local network|loopback|not allowed|blocked/.test(text);
}

/* A transport failure on any resource means the helper is unreachable, so the
   data screens show the same Arabic screen as a failed manual check.
   Server answers (404/409/422…) never mark it down. */
const markTransportFailure = (err) => {
  if (err?.code !== 'helper_network' && err?.code !== 'helper_timeout') return;
  publish({ status: 'down', health: null, error: err, checkedAt: Date.now() });
  if (err.code === 'helper_network') {
    isPermissionDenied(err).then((denied) => {
      if (!denied) return;
      publish({
        status: 'denied',
        error: new HelperError(arabicForCode('helper_permission'), { code: 'helper_permission', raw: err.raw })
      });
    });
  }
};

/* Several accounts can share this computer: the helper answers only for the one named here. */
const accountHeader = () => {
  const s = readSession();
  const id = s?.localUserId || readHelperLink(s?.username)?.localUserId;
  return id ? { 'X-Echo-User': String(id) } : {};
};

/* One transport for JSON, multipart and binary. */
async function send(path, { method = 'GET', headers, body, timeoutMs = TIMEOUT_MS } = {}) {
  if (isPhone) {
    try { return await phoneFetch(path, { method, headers: { ...accountHeader(), ...headers }, body }); }
    catch (err) {
      const code = err instanceof OtherTab ? 'helper_other_tab' : 'helper_network';
      const wrapped = new HelperError(arabicForCode(code), { code, raw: err });
      publish({ status: 'down', health: null, error: wrapped, checkedAt: Date.now() });
      throw wrapped;
    }
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(HELPER_BASE + path, {
      method,
      headers: { ...accountHeader(), ...headers },
      body,
      signal: ctrl.signal,
      targetAddressSpace: 'loopback'
    });
  } catch (err) {
    const aborted = err?.name === 'AbortError';
    const code = aborted ? 'helper_timeout' : 'helper_network';
    const wrapped = new HelperError(arabicForCode(code), { code, raw: err });
    markTransportFailure(wrapped);
    throw wrapped;
  } finally {
    clearTimeout(timer);
  }
}

const throwServerError = async (res) => {
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  const code = data?.code || `http_${res.status}`;
  throw new HelperError(arabicForCode(code, res.status), {
    code, status: res.status, detail: data?.detail ?? null, raw: data
  });
};

/* ---- JSON ---- */
export async function helperFetch(path, { method = 'GET', body, timeoutMs = TIMEOUT_MS } = {}) {
  const res = await send(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    timeoutMs
  });

  let data = null;
  try { data = await res.json(); } catch { data = null; }

  if (!res.ok) {
    const code = data?.code || `http_${res.status}`;
    throw new HelperError(arabicForCode(code, res.status), {
      code, status: res.status, detail: data?.detail ?? null, raw: data
    });
  }
  if (data === null) {
    throw new HelperError(arabicForCode('helper_bad_response'), { code: 'helper_bad_response', status: res.status });
  }
  return data;
}

/* ---- multipart: never set Content-Type, the browser supplies the boundary ---- */
export async function helperForm(path, formData, { method = 'POST', timeoutMs = 120000 } = {}) {
  const res = await send(path, { method, body: formData, timeoutMs });
  if (!res.ok) await throwServerError(res);
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return data;
}

/* ---- binary: returned as a Blob, never as a localhost URL ---- */
export async function helperBlob(path, { timeoutMs = 60000, body } = {}) {
  const res = await send(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    timeoutMs
  });
  if (!res.ok) await throwServerError(res);
  return await res.blob();
}

let inflight = null;

/* The oldest helper this site works with. */
const MIN_HELPER = [1, 5, 0];
const isOlder = (version) => {
  const v = String(version || '0').split('.').map(Number);
  const i = MIN_HELPER.findIndex((n, k) => (v[k] || 0) !== n);
  return i >= 0 && (v[i] || 0) < MIN_HELPER[i];
};

/* The installed helper replaces itself; the page only asks and waits for it to come back. */
export const updateHelper = () => helperFetch('/update', { method: 'POST' });
export const getUpdate = () => helperFetch('/update');

const SEEN_KEY = 'echo_helper_seen';
export const helperSeenBefore = () => { try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return false; } };

/* A new user signs in before the helper is installed, so the account is linked when the helper
   first answers. Asking again is harmless: the helper returns the same user. */
async function linkSession() {
  const s = readSession();
  if (!toCloudUserId(s?.cloudUserId)) return;
  const user = await linkLocalUser({ cloudUserId: s.cloudUserId, username: s.username, displayName: s.displayName });
  const now = readSession();
  if (now?.username === s.username && now.localUserId !== user.user_id) writeSession({ ...now, localUserId: user.user_id });
}

/* The screens call this by themselves; nobody has to press anything. A quiet check keeps the
   screen as it is until the helper answers. */
export function checkHelper({ quiet = false } = {}) {
  if (inflight) return inflight;
  if (!quiet) publish({ status: 'checking', error: null });

  inflight = (async () => {
    try {
      const health = await helperFetch('/health', { timeoutMs: TIMEOUT_MS });
      if (health?.status !== 'ok') {
        if (quiet) return state;
        const error = new HelperError(arabicForCode('helper_not_ready'), { code: 'helper_not_ready', raw: health });
        publish({ status: 'down', health: null, error, checkedAt: Date.now() });
        return state;
      }
      await linkSession();
      try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* only changes the wording later */ }
      publish({ status: 'ok', health, outdated: isOlder(health.version), error: null, checkedAt: Date.now() });
      return state;
    } catch (err) {
      if (quiet) return state;
      const denied = await isPermissionDenied(err);
      const error = denied
        ? new HelperError(arabicForCode('helper_permission'), { code: 'helper_permission', raw: err?.raw })
        : err;
      publish({ status: denied ? 'denied' : 'down', health: null, error, checkedAt: Date.now() });
      return state;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

/* ---- local user link ---- */
const LINK_KEY = 'echo_helper_link';

const readLinks = () => {
  try { return JSON.parse(localStorage.getItem(LINK_KEY) || '{}') || {}; }
  catch { return {}; }
};

export const readHelperLink = (username) => {
  if (!username) return null;
  const row = readLinks()[username];
  return row && Number.isInteger(row.cloudUserId) && row.cloudUserId > 0 ? row : null;
};

const writeHelperLink = (username, cloudUserId, localUserId) => {
  if (!username) return;
  try {
    const all = readLinks();
    all[username] = { cloudUserId, localUserId };
    localStorage.setItem(LINK_KEY, JSON.stringify(all));
  } catch { /* storage full or blocked — link still returned to caller */ }
};

export const toCloudUserId = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/* POST /users — idempotent on cloud_user_id. */
export async function linkLocalUser({ cloudUserId, username, displayName }) {
  const id = toCloudUserId(cloudUserId);
  if (id === null) {
    throw new HelperError(arabicForCode('invalid_cloud_user_id'), { code: 'invalid_cloud_user_id' });
  }
  const user = await helperFetch('/users', {
    method: 'POST',
    body: {
      cloud_user_id: id,
      username: String(username || ''),
      display_name: String(displayName || username || '')
    }
  });
  writeHelperLink(username, id, user?.user_id ?? null);
  return user;
}