import { useState, useEffect, useRef, useId } from 'react';
import { useApp } from '../context/AppContext';
import { useTheme, VISIONS } from '../theme';
import { listLocalProfiles } from '../api';
import { toArabicDigits } from '../utils';

function EchoMark() {
  return (
    <span className="mark" aria-hidden="true">
      <svg width="30" height="30" viewBox="0 0 40 40" fill="none">
        <path
          d="M18 8.5 L24.6 22 L18 30.5 L11.4 22 Z"
          stroke="var(--on-indigo)" strokeWidth="1.7" strokeLinejoin="round"
        />
        <path d="M18 14.6 V23.4" stroke="var(--on-indigo)" strokeWidth="1.7" strokeLinecap="round" />
        <path
          d="M27.4 13.6 A 8.6 8.6 0 0 1 27.4 26.4"
          stroke="var(--mark-arc)" strokeWidth="1.8" strokeLinecap="round"
        />
        <path
          d="M31.8 10.2 A 13 13 0 0 1 31.8 29.8"
          stroke="var(--mark-arc)" strokeWidth="1.5" strokeLinecap="round" opacity="0.55"
        />
      </svg>
    </span>
  );
}

function AutofillDecoy() {
  return (
    <div className="hp" aria-hidden="true">
      <input type="text" name="username" autoComplete="username" tabIndex={-1} />
      <input type="password" name="password" autoComplete="current-password" tabIndex={-1} />
    </div>
  );
}

function Line({ label, type = 'text', value, onChange, placeholder, name, autoComplete = 'off', inputMode, enterKeyHint, toggle, note, noteKind, invalid, extra }) {
  const id = useId();
  return (
    <div className="f">
      <label className="f-label" htmlFor={id}>{label}</label>
      <div className="f-line-wrap">
        <input
          id={id}
          name={name}
          className={`f-line${toggle ? ' has-toggle' : ''}`}
          type={type}
          inputMode={inputMode}
          enterKeyHint={enterKeyHint}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          data-lpignore="true"
          data-1p-ignore="true"
          data-form-type="other"
          aria-invalid={invalid || undefined}
        />
        {toggle}
      </div>
      {extra}
      {note && <div className={`f-note${noteKind ? ' ' + noteKind : ''}`}>{note}</div>}
    </div>
  );
}

const strengthOf = (p) => {
  if (!p) return 0;
  let s = 0;
  if (p.length >= 6) s++;
  if (p.length >= 10) s++;
  if (/[A-Z]/.test(p) || /[^\u0000-\u007F]/.test(p)) s++;
  if (/\d/.test(p) && /[a-zA-Z\u0600-\u06FF]/.test(p)) s++;
  return Math.min(s, 4);
};
const STRENGTH = ['—', 'ضعيفة', 'مقبولة', 'جيدة', 'قوية'];

/* live countdown: hours+minutes, then minutes+seconds, then seconds */
const countdown = (ms) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `متبقي ${toArabicDigits(h)} ساعة و${toArabicDigits(m)} دقيقة`;
  if (m > 0) return `متبقي ${toArabicDigits(m)} دقيقة و${toArabicDigits(s)} ثانية`;
  return `متبقي ${toArabicDigits(s)} ثانية`;
};

export default function LoginScreen() {
  const { login, register, loginOffline, isOnline } = useApp();
  const { theme, vision, setTheme, setVision } = useTheme();

  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const [leafOpen, setLeafOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const visionRef = useRef(null);

  useEffect(() => {
    let alive = true;
    listLocalProfiles().then(p => { if (alive) setProfiles(p); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  /* tick only while the offline list is on screen */
  useEffect(() => {
    if (mode !== 'offline') return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [mode]);

  useEffect(() => {
    if (!leafOpen) return;
    const down = (e) => { if (visionRef.current && !visionRef.current.contains(e.target)) setLeafOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setLeafOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [leafOpen]);

  const go = (next) => { setMode(next); setError(''); };

  const doLogin = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) { setError('يرجى إدخال اسم المستخدم وكلمة المرور'); return; }
    setBusy(true); setError('');
    try { await login({ username: username.trim(), password }); }
    catch (err) { setError(err?.message || 'تعذّر تسجيل الدخول'); }
    finally { setBusy(false); }
  };

  const doRegister = async (e) => {
    e.preventDefault();
    if (!username.trim() || !displayName.trim() || !email.trim() || !password) { setError('يرجى ملء جميع الحقول'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('البريد الإلكتروني غير صالح'); return; }
    if (password.length < 6) { setError('كلمة المرور يجب أن تكون ٦ أحرف على الأقل'); return; }
    if (password !== confirm) { setError('كلمتا المرور غير متطابقتين'); return; }
    setBusy(true); setError('');
    try { await register({ username: username.trim(), displayName: displayName.trim(), email: email.trim(), password }); }
    catch (err) { setError(err?.message || 'تعذّر إنشاء الحساب'); }
    finally { setBusy(false); }
  };

  const doOffline = async (p) => {
    if (p.leaseExpiresAt - Date.now() <= 0) { setError('انتهى الوصول دون اتصال، اتصل بالإنترنت وسجّل الدخول'); return; }
    setBusy(true); setError('');
    try { await loginOffline(p); }
    catch (err) { setError(err?.message || 'تعذّر الدخول دون اتصال'); }
    finally { setBusy(false); }
  };

  const score = strengthOf(password);
  const current = VISIONS.find(v => v.id === vision) || VISIONS[0];

  const head = mode === 'login'
    ? { t: 'تسجيل الدخول', s: 'تابع الكتابة من حيث توقفت.' }
    : mode === 'register'
      ? { t: 'حساب جديد', s: 'مسوداتك على جهازك، والنسخة الاحتياطية مشفّرة.' }
      : { t: 'حسابات هذا الجهاز', s: 'ادخل بلا كلمة مرور ما دام إذن الوصول ساريًا.' };

  const revealToggle = (
    <button type="button" className="f-toggle" onClick={() => setReveal(v => !v)}>
      {reveal ? 'إخفاء' : 'إظهار'}
    </button>
  );

  return (
    <div className="room">
      <div className="room-grain" aria-hidden="true" />

      <div className="bar">
        <div className="bar-start">
          <span className={`wire${isOnline ? '' : ' off'}`} role="status">
            <i aria-hidden="true" /><span>{isOnline ? 'متصل' : 'غير متصل'}</span>
          </span>
        </div>

        <div className="bar-end">
          <div className="vision" ref={visionRef}>
            <button
              type="button"
              className={`vision-open-btn${vision !== 'none' ? ' on' : ''}`}
              onClick={() => setLeafOpen(v => !v)}
              aria-expanded={leafOpen}
              aria-haspopup="dialog"
            >
              {vision === 'none' ? 'ملاءمة الألوان' : current.label}
            </button>

            {leafOpen && (
              <div className="leaf" role="dialog" aria-label="ملاءمة الألوان">
                <h4>ملاءمة الألوان</h4>
                <p>يُطبَّق فوق المظهر الفاتح أو الداكن، ويُحفظ على هذا المتصفح.</p>
                {VISIONS.map(v => (
                  <label key={v.id}>
                    <input type="radio" name="vision" value={v.id} checked={vision === v.id} onChange={() => setVision(v.id)} />
                    <span>{v.label}<span className="lat">{v.hint}</span></span>
                    <span className="chips" aria-hidden="true">{v.swatch.map(c => <i key={c} style={{ background: c }} />)}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="modes" role="group" aria-label="المظهر">
            <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>فاتح</button>
            <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>داكن</button>
          </div>
        </div>
      </div>

      <div className="desk">
        <main className="sheet">
          <div className="title-page">
            <div className="lockup">
              <EchoMark />
              <span className="wordmark">صدى</span>
            </div>
            <div className="title-rule" aria-hidden="true" />
            <div className="tagline">بيئة الكتابة العربية</div>
          </div>

          <h1 className="form-head">{head.t}<span>{head.s}</span></h1>

          {error && <div className="warning" role="alert">{error}</div>}

          {mode === 'login' && (
            <>
              <form onSubmit={doLogin} noValidate autoComplete="off">
                <AutofillDecoy />
                <Line
                  label="اسم المستخدم"
                  name="echo-query"
                  type="search"
                  inputMode="text"
                  enterKeyHint="next"
                  value={username}
                  onChange={setUsername}
                  placeholder="أدخل اسم المستخدم"
                />
                <Line
                  label="كلمة المرور"
                  name="echo-secret"
                  type={reveal ? 'text' : 'password'}
                  autoComplete="new-password"
                  enterKeyHint="go"
                  value={password}
                  onChange={setPassword}
                  placeholder="أدخل كلمة المرور"
                  toggle={revealToggle}
                />
                <button className="go" type="submit" disabled={busy}>
                  {busy ? <><span className="loading-spinner" />جارٍ الدخول</> : 'دخول'}
                </button>
              </form>

              <p className="alt">ليس لديك حساب؟ <button className="quiet-link" onClick={() => go('register')}>أنشئ حسابًا</button></p>

              {profiles.length > 0 && (
                <>
                  <div className="sep">أو</div>
                  <button className="plain-wide" onClick={() => go('offline')}>متابعة دون اتصال</button>
                </>
              )}
            </>
          )}

          {mode === 'register' && (
            <>
              <form onSubmit={doRegister} noValidate autoComplete="off">
                <AutofillDecoy />
                <Line label="اسم المستخدم" name="echo-query" type="search" inputMode="text" value={username} onChange={setUsername} placeholder="أدخل اسم المستخدم" />
                <Line label="الاسم المعروض" name="echo-display" value={displayName} onChange={setDisplayName} placeholder="مثال: أحمد الكاتب" />
                <Line label="البريد الإلكتروني" name="echo-mail" type="email" inputMode="email" value={email} onChange={setEmail} placeholder="name@example.com" />
                <Line
                  label="كلمة المرور"
                  name="echo-secret"
                  type={reveal ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={setPassword}
                  placeholder="٦ أحرف على الأقل"
                  toggle={revealToggle}
                  extra={password ? (
                    <div className="meter" data-level={score} aria-hidden="true"><i style={{ width: `${score * 25}%` }} /></div>
                  ) : null}
                  note={password ? `قوة كلمة المرور: ${STRENGTH[score]}` : null}
                />
                <Line
                  label="تأكيد كلمة المرور"
                  name="echo-confirm"
                  type={reveal ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={setConfirm}
                  placeholder="أعد كلمة المرور"
                  invalid={!!confirm && confirm !== password}
                  note={confirm ? (confirm === password ? 'متطابقتان' : 'غير متطابقتين') : null}
                  noteKind={confirm ? (confirm === password ? 'ok' : 'bad') : undefined}
                />
                <button className="go" type="submit" disabled={busy}>
                  {busy ? <><span className="loading-spinner" />جارٍ الإنشاء</> : 'إنشاء الحساب'}
                </button>
              </form>

              <p className="alt">لديك حساب؟ <button className="quiet-link" onClick={() => go('login')}>سجّل الدخول</button></p>
            </>
          )}

          {mode === 'offline' && (
            <>
              {profiles.length === 0 ? (
                <p className="empty-line">لا توجد حسابات محفوظة على هذا الجهاز</p>
              ) : (
                <div className="accts">
                  {profiles.map(p => {
                    const msLeft = p.leaseExpiresAt - now;
                    const valid = msLeft > 0;
                    const low = valid && msLeft < 3600000;
                    return (
                      <button key={p.id} className="acct" onClick={() => doOffline(p)} disabled={!valid || busy}>
                        <span className="acct-body">
                          <span className="acct-name">{p.displayName}</span>
                          <span
                            className={`acct-meta ${valid ? 'ok' : 'bad'}`}
                            style={{ fontVariantNumeric: 'tabular-nums', ...(low ? { color: 'var(--ochre)' } : null) }}
                          >
                            {valid ? countdown(msLeft) : 'انتهى الوصول دون اتصال، اتصل بالإنترنت وسجّل الدخول'}
                          </span>
                        </span>
                        <span className="acct-go">دخول</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="sep">أو</div>
              <button className="plain-wide" onClick={() => go('login')}>العودة لتسجيل الدخول</button>
            </>
          )}
        </main>
      </div>
    </div>
  );
}