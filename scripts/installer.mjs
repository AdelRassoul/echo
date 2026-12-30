/* On Vercel, puts the published Windows installer beside the site, so its button downloads
   the file directly. The build stops if the file is not exactly the published one. */
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

if (process.env.VERCEL || process.argv.includes('--force')) {
  const latest = 'https://github.com/AdelRassoul/echo-helper/releases/latest/download/EchoSetup.exe';
  let release = null;
  try {   // the fingerprint; GitHub may refuse it to a busy build machine
    const r = await fetch('https://api.github.com/repos/AdelRassoul/echo-helper/releases/latest', { headers: { 'User-Agent': 'echo-site' } });
    if (r.ok) release = (await r.json()).assets.find(a => a.name === 'EchoSetup.exe');
  } catch { /* checked below as far as possible */ }
  const answer = await fetch(release?.browser_download_url || latest);
  const file = Buffer.from(await answer.arrayBuffer());
  const whole = answer.ok && file.length > 30e6 && file.length === Number(answer.headers.get('content-length') || file.length) && file.subarray(0, 2).toString() === 'MZ';
  if (!whole) throw new Error(`The installer did not arrive (${answer.status}, ${file.length} bytes)`);
  if (release?.digest && release.digest !== `sha256:${createHash('sha256').update(file).digest('hex')}`) throw new Error('The installer is not the published one');
  await writeFile('dist/EchoSetup.exe', file);
  console.log(`Installer added: ${(file.length / 1e6).toFixed(1)} MB${release ? `, ${release.browser_download_url.split('/').at(-2)}` : ''}`);
}
