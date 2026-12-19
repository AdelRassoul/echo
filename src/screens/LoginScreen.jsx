import { useState, useEffect, useRef, useId } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useTheme, VISIONS } from '../theme';
import { register, listLocalProfiles } from '../api';
import { readPending, writePending, getDeviceName } from '../api/session';
import { toArabicDigits } from '../utils';
import '../styles/login.css';

const ECHO_LINE = 'ما تكتبه اليوم يبقى صدًا للغد';

/* Required by the current design's CSS shell lock (html/body/#root reset).
   Touches the document class only — no login logic. */
function useAuthShell() {
  useEffect(() => {
    const el = document.documentElement;
    el.classList.add('echo-auth-route');
    return () => el.classList.remove('echo-auth-route');
  }, []);
}

const press = (fn) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };

function Field({ label, type = 'text', value, onChange, autoComplete, trailing, note, noteKind, invalid, autoFocus }) {
  const id = useId();
  return (
    <div className="f">
      <label htmlFor={id}>{label}</label>
      <div className="in">
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          aria-invalid={invalid || undefined}
          autoFocus={autoFocus}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="none"
        />
        {trailing}
      </div>
      {note && <div className={`hint${noteKind ? ' ' + noteKind : ''}`}>{note}</div>}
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

const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const until = (ts) => {
  const d = new Date(ts);
  return `${toArabicDigits(d.getDate())} ${MONTHS[d.getMonth()]} ${toArabicDigits(d.getFullYear())}`;
};

export default function LoginScreen() {
  useAuthShell();
  const navigate = useNavigate();
  const location = useLocation();
  const { login, loginOffline, isOnline } = useApp();
  const { theme, vision, setTheme, setVision } = useTheme();

  const pendingProfile = readPending();

  const [mode, setMode] = useState(location.state?.mode === 'register' ? 'register' : 'login');
  const [username, setUsername] = useState(location.state?.username || pendingProfile?.username || '');
  const [displayName, setDisplayName] = useState(pendingProfile?.displayName || '');
  const [email, setEmail] = useState(pendingProfile?.email || '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [deviceName, setDeviceNameState] = useState(getDeviceName());
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState(location.state?.verified ? 'تم التحقق من بريدك. سجّل الدخول الآن.' : '');
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const [leafOpen, setLeafOpen] = useState(false);

  const visionRef = useRef(null);

  useEffect(() => {
    let alive = true;
    listLocalProfiles().then(p => { if (alive) setProfiles(p); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!busy) { setSlow(false); return; }
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, [busy]);

  useEffect(() => {
    if (!leafOpen) return;
    const down = (e) => { if (visionRef.current && !visionRef.current.contains(e.target)) setLeafOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setLeafOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
    };
  }, [leafOpen]);

  const go = (next) => { setMode(next); setError(''); };

  const doLogin = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) { setError('يرجى إدخال اسم المستخدم وكلمة المرور'); return; }

    setBusy(true); setError(''); setInfo('');
    try {
      await login({
        username: username.trim(),
        password,
        deviceName: deviceName.trim()
      });
    } catch (err) {
      if (err?.kind === 'verification') {
        const gateEmail = err.email || readPending()?.email || '';
        if (gateEmail) navigate('/verify', { state: { email: gateEmail, cooldown: 60 } });
        else setError(err.message || 'يجب التحقق من البريد الإلكتروني قبل الدخول');
        return;
      }
      setError(err?.message || 'تعذّر تسجيل الدخول');
    } finally {
      setBusy(false);
    }
  };

  const doRegister = async (e) => {
    e.preventDefault();
    if (!username.trim() || !displayName.trim() || !email.trim() || !password) { setError('يرجى ملء جميع الحقول'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('البريد الإلكتروني غير صالح'); return; }
    if (password.length < 6) { setError('كلمة المرور يجب أن تكون ٦ أحرف على الأقل'); return; }
    if (password !== confirm) { setError('كلمتا المرور غير متطابقتين'); return; }

    setBusy(true); setError(''); setInfo('');
    try {
      const r = await register({
        username: username.trim(),
        displayName: displayName.trim(),
        email: email.trim(),
        password
      });

      const normalized = r?.email || email.trim();
      writePending({
        username: username.trim(),
        displayName: displayName.trim(),
        email: normalized
      });

      navigate('/verify', { state: { email: normalized, cooldown: 60 } });
    } catch (err) {
      setError(err?.message || 'تعذّر إنشاء الحساب');
    } finally {
      setBusy(false);
    }
  };

  const doOffline = async (p) => {
    if (!p.isLeaseValid) { setError('انتهى الوصول دون اتصال، اتصل بالإنترنت وسجّل الدخول'); return; }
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
    <em role="button" tabIndex={0} onClick={() => setReveal(v => !v)} onKeyDown={press(() => setReveal(v => !v))}>
      {reveal ? 'إخفاء' : 'إظهار'}
    </em>
  );

  return (
    <div className="auth" data-theme={theme} data-vision={vision}>
      <div className="bar">
        <span className="st"><i className="dot" />{isOnline ? 'متصل' : 'غير متصل'}</span>
        <div className="ctl">
          <span className="vwrap" ref={visionRef}>
            <button type="button" className={`st${vision !== 'none' ? ' on' : ''}`} onClick={() => setLeafOpen(v => !v)} aria-expanded={leafOpen} aria-haspopup="dialog">
              {vision === 'none' ? 'ملاءمة الألوان' : current.label}
            </button>
            {leafOpen && (
              <div className="leaf" role="dialog" aria-label="ملاءمة الألوان">
                <h4>ملاءمة الألوان</h4>
                <p>يُطبَّق فوق المظهر الفاتح أو الداكن، ويُحفظ على هذا المتصفح.</p>
                {VISIONS.map(v => (
                  <label key={v.id}>
                    <input type="radio" name="vision-login" value={v.id} checked={vision === v.id} onChange={() => setVision(v.id)} />
                    <span>{v.label}<small>{v.hint}</small></span>
                    <span className="sw" aria-hidden="true">{v.swatch.map(c => <i key={c} style={{ background: c }} />)}</span>
                  </label>
                ))}
              </div>
            )}
          </span>
          <div className="seg">
            <button type="button" className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>داكن</button>
            <button type="button" className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>فاتح</button>
          </div>
        </div>
      </div>

      <div className="split">
        <div className="formside">
          <div className="form">
            <div className="mark">صدى</div>
            <h1>{head.t}</h1>
            <div className="sub">{head.s}</div>

            {info && !error && <div className="msg" role="status">{info}</div>}
            {error && <div className="msg err" role="alert">{error}</div>}

            {mode === 'login' && (
              <>
                <form onSubmit={doLogin} noValidate>
                  <Field label="اسم المستخدم" value={username} onChange={setUsername} autoComplete="username" autoFocus />
                  <Field
                    label="كلمة المرور"
                    type={reveal ? 'text' : 'password'}
                    value={password}
                    onChange={setPassword}
                    autoComplete="current-password"
                    trailing={revealToggle}
                  />
                  <Field
                    label="اسم هذا الجهاز"
                    value={deviceName}
                    onChange={setDeviceNameState}
                    autoComplete="off"
                    note="يمكنك تغييره لاحقًا من إدارة الأجهزة"
                  />
                  <button className="go" type="submit" disabled={busy}>
                    {busy ? 'جارٍ الدخول…' : 'دخول'}
                  </button>
                </form>

                <div className="reg">
                  ليس لديك حساب؟{' '}
                  <u role="button" tabIndex={0} onClick={() => go('register')} onKeyDown={press(() => go('register'))}>إنشاء حساب</u>
                </div>

                {profiles.length > 0 && (
                  <>
                    <div className="or"><i />أو<i /></div>
                    <button type="button" className="off" onClick={() => go('offline')}>
                      <svg viewBox="0 0 24 24"><path d="M3 3l18 18M8.5 8.5A7 7 0 0 0 5 14a4 4 0 0 0 4 4h8M10 6.2A7 7 0 0 1 19 12a4 4 0 0 1 1 7.7"/></svg>
                      متابعة دون اتصال
                    </button>
                  </>
                )}
              </>
            )}

            {mode === 'register' && (
              <>
                <form onSubmit={doRegister} noValidate>
                  <Field label="اسم المستخدم" value={username} onChange={setUsername} autoComplete="username" autoFocus />
                  <Field label="الاسم المعروض" value={displayName} onChange={setDisplayName} autoComplete="name" />
                  <Field label="البريد الإلكتروني" type="email" value={email} onChange={setEmail} autoComplete="email" />
                  <Field
                    label="كلمة المرور"
                    type={reveal ? 'text' : 'password'}
                    value={password}
                    onChange={setPassword}
                    autoComplete="new-password"
                    trailing={revealToggle}
                    note={password ? `قوة كلمة المرور: ${STRENGTH[score]}` : null}
                  />
                  {password && (
                    <div className="meter" data-level={score} aria-hidden="true"><i style={{ width: `${score * 25}%` }} /></div>
                  )}
                  <Field
                    label="تأكيد كلمة المرور"
                    type={reveal ? 'text' : 'password'}
                    value={confirm}
                    onChange={setConfirm}
                    autoComplete="new-password"
                    invalid={!!confirm && confirm !== password}
                    note={confirm ? (confirm === password ? 'متطابقتان' : 'غير متطابقتين') : null}
                    noteKind={confirm ? (confirm === password ? 'ok' : 'bad') : undefined}
                  />
                  <button className="go" type="submit" disabled={busy}>
                    {busy ? 'جارٍ الإنشاء…' : 'إنشاء الحساب'}
                  </button>
                </form>

                <div className="reg">
                  لديك حساب؟{' '}
                  <u role="button" tabIndex={0} onClick={() => go('login')} onKeyDown={press(() => go('login'))}>تسجيل الدخول</u>
                </div>
              </>
            )}

            {mode === 'offline' && (
              <>
                {profiles.length === 0 ? (
                  <div className="empty">لا توجد حسابات محفوظة على هذا الجهاز</div>
                ) : (
                  <div className="profiles">
                    {profiles.map(p => (
                      <button key={p.id} type="button" className="profile" onClick={() => doOffline(p)} disabled={!p.isLeaseValid || busy}>
                        <span>
                          <b>{p.displayName}</b>
                          <small>
                            {p.isLeaseValid
                              ? `صالح حتى ${until(p.leaseExpiresAt)}`
                              : 'انتهى الوصول دون اتصال، اتصل بالإنترنت وسجّل الدخول'}
                          </small>
                        </span>
                        {p.isLeaseValid && <i>دخول</i>}
                      </button>
                    ))}
                  </div>
                )}

                <div className="or" style={{ marginTop: 22 }}><i />أو<i /></div>
                <button type="button" className="off" onClick={() => go('login')}>العودة لتسجيل الدخول</button>
              </>
            )}

            {busy && slow && <div className="slow">قد يستغرق أول طلب حتى دقيقة بينما يستيقظ الخادم…</div>}
          </div>
        </div>

        <div className="quote" aria-hidden="true">
          <p>{ECHO_LINE}</p>
          <p>{ECHO_LINE}</p>
          <p>{ECHO_LINE}</p>
        </div>
      </div>
    </div>
  );
}