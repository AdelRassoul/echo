import { useEffect, useState } from 'react';

const script = (html) => html.match(/assets\/index-[\w-]+\.js/)?.[0];
const running = () => script([...document.scripts].map(s => s.src).join(' '));

/* An open tab keeps the site it was opened with. When a newer one is published, say so. */
export default function SiteUpdate() {
  const [newer, setNewer] = useState(false);
  useEffect(() => {
    const mine = running();
    if (!mine || newer) return undefined;   // no build name while developing
    let last = 0;
    const look = async () => {
      if (document.hidden || Date.now() - last < 30000) return;
      last = Date.now();
      try {
        const r = await fetch('/', { cache: 'no-store' });
        const now = r.ok && script(await r.text());
        if (now && now !== mine) setNewer(true);
      } catch { /* offline: ask again later */ }
    };
    look();
    const timer = setInterval(look, 120000);
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(timer); window.removeEventListener('focus', look); document.removeEventListener('visibilitychange', look); };
  }, [newer]);
  if (!newer) return null;
  return (
    <div className="site-new" role="status">
      <span>نُشرت نسخة أحدث من صدى.</span>
      <button type="button" onClick={() => window.location.reload()}>حدّث الصفحة</button>
    </div>
  );
}
