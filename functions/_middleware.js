// Password-protects the whole site: photo.mattmicallef.com and the photo-mattmicallef.pages.dev addresses.
// (The www redirect below is left over from the portfolio site and never fires here.)
//
// Visitors see a single password field, styled like the site. The right password sets a cookie,
// so they stay unlocked on that browser for 30 days.
//
// Only a fingerprint of the password is stored here: SHA-256 of "mm-site:" + the password.
// To change it, either
//   - replace PASSWORD_HASH with the SHA-256 of "mm-site:newpassword", or
//   - set a Secret named SITE_PASSWORD in Cloudflare (Pages project > Settings > Variables and Secrets),
//     which takes priority over PASSWORD_HASH from the next deployment.
// Changing the password logs everyone out, because the cookie is derived from it.
const PASSWORD_HASH = 'abae78b062e71d190108504232ead94061f6faff429d957f601fb907f239d1b5';
const SALT = 'mm-site:';
const COOKIE = 'mm_site';
const MAX_AGE = 60 * 60 * 24 * 30;   // 30 days
const UNLOCK_PATH = '/__unlock';
const PUBLIC_PATHS = new Set(['/favicon.svg', '/apple-touch-icon.png']);   // the login page's own icons

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256Hex = async text => hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));

async function tokenFor(passwordHash) {
  const key = await crypto.subtle.importKey('raw', enc.encode(passwordHash), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode('mm-site-v1')));
}

// Compare two strings in constant time, by comparing their hashes byte by byte
async function same(a, b) {
  const [x, y] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function readCookie(request, name) {
  const all = request.headers.get('Cookie') || '';
  for (const part of all.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

// Only ever send people back to a path on this site
function safeNext(value) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

const noindex = { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' };

function loginPage(next, failed) {
  const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Matt Micallef</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&family=Onest:wght@500&display=swap" rel="stylesheet">
<style>
  :root { --paper: #f3f1ec; --ink: #121211; --accent: #2555e8; --muted: #6d6a64; --line: #dcd8d0; }
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body { margin: 0; display: grid; place-items: center; padding: 1.25rem; background: var(--paper); color: var(--ink);
         font-family: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; }
  main { width: min(100%, 22rem); }
  h1 { margin: 0 0 1.75rem; font: 500 clamp(2rem, 7vw, 2.6rem)/1.05 "Onest", "Inter", system-ui, sans-serif; letter-spacing: -.02em; }
  h1 span { color: var(--accent); }
  form { display: flex; gap: .5rem; }
  label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  input { flex: 1; min-width: 0; height: 48px; padding: 0 1rem; border: 1px solid var(--line); border-radius: 999px;
          background: #fff; color: var(--ink); font: inherit; font-size: 1rem; }
  input:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px rgba(37,85,232,.15); }
  button { height: 48px; width: 48px; flex: none; border: 0; border-radius: 999px; background: var(--ink); color: var(--paper);
           font-size: 1.15rem; cursor: pointer; transition: background .2s; }
  button:hover, button:focus-visible { background: var(--accent); outline: none; }
  .error { margin: .85rem 0 0 1rem; color: #b3261e; font-size: .9rem; }
</style>
</head>
<body>
<main>
  <h1>Matt Micallef<span>.</span></h1>
  <form method="post" action="${UNLOCK_PATH}">
    <input type="hidden" name="next" value="${esc(next)}">
    <label for="pw">Password</label>
    <input id="pw" name="password" type="password" placeholder="Password" autocomplete="current-password" required autofocus${failed ? ' aria-invalid="true" aria-describedby="err"' : ''}>
    <button type="submit" aria-label="Enter">→</button>
  </form>
  ${failed ? '<p class="error" id="err" role="alert">That password isn’t right.</p>' : ''}
</main>
</body>
</html>`;
  return new Response(html, { status: 401, headers: { 'Content-Type': 'text/html; charset=utf-8', ...noindex } });
}

async function withNoindex(next) {
  const response = await next();
  const res = new Response(response.body, response);
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

// The live site: open to everyone and listed by search engines. www sends people to the plain address.
const LIVE_HOST = 'mattmicallef.com';
const WWW_HOST = 'www.mattmicallef.com';

export async function onRequest({ request, next, env }) {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  if (host === WWW_HOST) {
    return Response.redirect(`https://${LIVE_HOST}${url.pathname}${url.search}`, 301);
  }
  // To open the live site to everyone again, put back:  if (host === LIVE_HOST) return next();

  // Every address (mattmicallef.com, dev.mattmicallef.com, the pages.dev addresses) is behind the password
  const passwordHash = env.SITE_PASSWORD ? await sha256Hex(SALT + env.SITE_PASSWORD) : PASSWORD_HASH;
  if (PUBLIC_PATHS.has(url.pathname)) return next();

  const expected = await tokenFor(passwordHash);

  // The password form posts here
  if (url.pathname === UNLOCK_PATH && request.method === 'POST') {
    let form;
    try { form = await request.formData(); } catch { return loginPage('/', true); }
    const dest = safeNext(form.get('next'));
    if (!(await same(await sha256Hex(SALT + String(form.get('password') || '')), passwordHash))) return loginPage(dest, true);
    return new Response(null, {
      status: 303,
      headers: {
        Location: dest,
        'Set-Cookie': `${COOKIE}=${expected}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
        ...noindex,
      },
    });
  }

  if (await same(readCookie(request, COOKIE), expected)) return withNoindex(next);

  // Locked: pages get the password form; anything else (the contact form API, files) gets a plain 401
  if (request.method === 'GET' && (request.headers.get('Accept') || '').includes('text/html')) {
    return loginPage(url.pathname + url.search, false);
  }
  return new Response(JSON.stringify({ ok: false, error: 'Locked.' }), {
    status: 401, headers: { 'Content-Type': 'application/json', ...noindex },
  });
}
