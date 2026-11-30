import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useTheme, VISIONS } from '../theme';
import { toArabicDigits } from '../utils';

function Mark() {
  return (
    <span className="mark sm" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 40 40" fill="none">
        <path d="M18 8.5 L24.6 22 L18 30.5 L11.4 22 Z" stroke="var(--on-indigo)" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M18 14.6 V23.4" stroke="var(--on-indigo)" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M27.4 13.6 A 8.6 8.6 0 0 1 27.4 26.4" stroke="var(--mark-arc)" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M31.8 10.2 A 13 13 0 0 1 31.8 29.8" stroke="var(--mark-arc)" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
      </svg>
    </span>
  );
}

const remaining = (ts) => {
  const diff = ts - Date.now();
  if (diff <= 0) return 'انتهى إذن الوصول';
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  return h > 0 ? `متبقي ${toArabicDigits(h)} ساعة` : `متبقي ${toArabicDigits(m)} دقيقة`;
};

export default function TopBar({ saveStatus = 'saved', onAssistantClick, onSettingsClick, showProjectsLink = true }) {
  const { user, leaseInfo, isOnline, logout } = useApp();
  const { theme, vision, setTheme, setVision } = useTheme();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [leaseText, setLeaseText] = useState('');
  const menuRef = useRef(null);

  useEffect(() => {
    const tick = () => setLeaseText(leaseInfo?.expiresAt ? remaining(leaseInfo.expiresAt) : '');
    tick();
    const t = setInterval(tick, 30000);
    return () => clearInterval(t);
  }, [leaseInfo]);

  useEffect(() => {
    if (!menuOpen) return;
    const down = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [menuOpen]);

  if (!user) return null;

  const saveLabel = saveStatus === 'saving' ? 'جارٍ الحفظ…' : saveStatus === 'error' ? 'تعذّر الحفظ' : 'تم الحفظ تلقائيًا';

  return (
    <header className="topbar">
      <div className="tb-brand">
        <button onClick={() => showProjectsLink && navigate('/projects')} aria-label="الانتقال إلى المشاريع">
          <Mark />
          <span className="wordmark sm">صدى</span>
        </button>
      </div>

      <div className="tb-actions">
        {onAssistantClick && <span className="tb-save saving" style={{ color: 'var(--indigo)' }} />}
        <span className={`tb-save ${saveStatus}`}>{saveLabel}</span>

        {onAssistantClick && (
          <button className="btn-secondary" style={{ padding: '6px 14px', fontSize: 13 }} onClick={onAssistantClick}>المساعد</button>
        )}
        {onSettingsClick && (
          <button className="btn-secondary" style={{ padding: '6px 14px', fontSize: 13 }} onClick={onSettingsClick}>الإعدادات</button>
        )}

        <span className={`wire${isOnline ? '' : ' off'}`} role="status">
          <i aria-hidden="true" /><span>{isOnline ? 'متصل' : 'غير متصل'}</span>
        </span>
        {leaseText && <span className="tb-lease">{leaseText}</span>}

        <select className="tb-select" value={vision} onChange={(e) => setVision(e.target.value)} aria-label="ملاءمة الألوان">
          {VISIONS.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>

        <div className="modes" role="group" aria-label="المظهر">
          <button aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>فاتح</button>
          <button aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>داكن</button>
        </div>

        <div className="tb-account" ref={menuRef}>
          <button className="tb-account-btn" onClick={() => setMenuOpen(v => !v)} aria-expanded={menuOpen} aria-haspopup="menu">
            {user.displayName || user.username}
          </button>
          {menuOpen && (
            <div className="menu-pop" role="menu">
              <div className="who">{user.username}</div>
              <button role="menuitem" onClick={() => { setMenuOpen(false); navigate('/projects'); }}>مشاريعي</button>
              <button role="menuitem" className="danger" onClick={() => { setMenuOpen(false); logout(); }}>تسجيل الخروج</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}