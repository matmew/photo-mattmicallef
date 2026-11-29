// Contact form handler: POST /api/contact
//
// Receives the form, checks it, then emails it to you through Resend (resend.com).
// Settings live in Cloudflare (Pages project > Settings > Variables and Secrets), never in this file:
//
//   RESEND_API_KEY    (secret, required)  API key from resend.com
//   TURNSTILE_SECRET  (secret, required on the live site)  Turnstile widget's secret key
//   CONTACT_TO        (optional)  where messages are delivered. Default: hello@mattmicallef.com
//   CONTACT_FROM      (optional)  sender, must be on your verified Resend domain.
//                                 Default: Matt Micallef Photography <website@mattmicallef.com>
//
// Spam protection, in order: hidden honeypot field, "filled in too fast" check, Turnstile.

// Server-side failures answer with HTTP 200 + { ok: false } on purpose: Cloudflare replaces 5xx responses
// (502, 503, ...) with its own generic error, which hides the real reason from the form.
const FAIL = 200;

const LIMITS = { name: 100, email: 200, message: 5000, school: 150, role: 100, phone: 40, date: 100 };
const SERVICES = ['Event', 'Sport & athletics', 'Graduation', 'Headshots', 'Large group', 'Something else'];
const MIN_FILL_MS = 3000;
const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;

export async function onRequestPost(context) {
  try {
    return await handle(context);
  } catch (err) {
    // Never let a crash turn into Cloudflare's HTML error page: answer in JSON, and log it
    // (Cloudflare dashboard > photo-mattmicallef > Deployments > deployment > Functions > Real-time logs).
    console.log('contact form crashed', err && err.stack ? err.stack : String(err));
    return json(FAIL, {
      ok: false,
      error: 'Something went wrong. Please email hello@mattmicallef.com instead.',
      code: 'crash',
      detail: String((err && err.message) || err).slice(0, 200),
    });
  }
}

async function handle({ request, env }) {
  const wantsJson = (request.headers.get('Accept') || '').includes('application/json');
  const reply = (status, body) => wantsJson
    ? json(status, body)
    : Response.redirect(new URL(body.ok ? '/contact?sent=1' : '/contact?sent=0', request.url).toString(), 303);

  let form;
  try {
    form = await request.formData();
  } catch (err) {
    return reply(400, { ok: false, error: 'The form data didn’t come through. Please try again.', code: 'bad-form', detail: String((err && err.message) || err).slice(0, 200) });
  }

  const name = clean(form.get('name'), LIMITS.name);
  const email = clean(form.get('email'), LIMITS.email);
  const message = clean(form.get('message'), LIMITS.message, true);
  const school = clean(form.get('school'), LIMITS.school);
  const role = clean(form.get('role'), LIMITS.role);
  const phone = clean(form.get('phone'), LIMITS.phone);
  const dateFrom = formatDate(clean(form.get('date'), LIMITS.date));
  const dateTo = form.get('when') === 'Date range' ? formatDate(clean(form.get('date_to'), LIMITS.date)) : '';
  const date = dateFrom && dateTo ? `${dateFrom} to ${dateTo}` : dateFrom;
  const duration = ['Half day', 'Full day', 'Other'].includes(String(form.get('duration'))) ? String(form.get('duration')) : '';
  const services = [...form.getAll('services'), ...form.getAll('service')].map(v => String(v)).filter(v => SERVICES.includes(v));
  const callRequest = form.get('kind') === 'call';   // the home page's short form: name, school, phone, please call
  const honeypot = String(form.get('company') || '');
  const startedAt = Number(form.get('t') || 0);

  // Bots: pretend it worked so they don't retry, but send nothing.
  if (honeypot) return reply(200, { ok: true });
  if (startedAt && Date.now() - startedAt < MIN_FILL_MS) return reply(200, { ok: true });

  const errors = {};
  if (!school) errors.school = 'Please add your school.';
  if (!name) errors.name = 'Please add your name.';
  if (callRequest) {
    if (phone.replace(/\D/g, '').length < 8) errors.phone = 'Please add a phone number to call.';
    if (email && !EMAIL_RE.test(email)) errors.email = 'Please check your email address.';
  } else {
    if (!EMAIL_RE.test(email)) errors.email = 'Please check your email address.';
    if (message.length < 10) errors.message = 'Please write a little more.';
  }
  if (Object.keys(errors).length) return reply(422, { ok: false, error: 'Please check the highlighted fields.', fields: errors });

  if (env.TURNSTILE_SECRET) {
    const passed = await verifyTurnstile(env.TURNSTILE_SECRET, form.get('cf-turnstile-response'), request.headers.get('CF-Connecting-IP'));
    if (!passed) return reply(403, { ok: false, error: 'The human check didn’t pass. Please try again.', code: 'turnstile' });
  }

  if (!env.RESEND_API_KEY) {
    return reply(FAIL, { ok: false, error: 'The form isn’t switched on yet. Please email hello@mattmicallef.com instead.', code: 'no-key' });
  }

  const to = env.CONTACT_TO || 'hello@mattmicallef.com';
  const from = env.CONTACT_FROM || 'Matt Micallef Photography <website@mattmicallef.com>';
  const host = new URL(request.url).host;
  const { subject, text, html } = buildEmail({ callRequest, name, email, message, school, role, phone, date, duration, services, host, when: melbourneTime() });

  const sent = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], ...(EMAIL_RE.test(email) ? { reply_to: email } : {}), subject, text, html }),
  });

  if (!sent.ok) {
    const raw = await sent.text();
    console.log('Resend error', sent.status, raw);
    let detail = raw;
    try { detail = JSON.parse(raw).message || raw; } catch {}
    return reply(FAIL, {
      ok: false,
      error: 'The email service turned that message away. Please email hello@mattmicallef.com instead.',
      code: `resend-${sent.status}`,
      detail: String(detail).slice(0, 200),
    });
  }
  return reply(200, { ok: true });
}

// Anything other than POST
export function onRequest() {
  return json(405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
}

// ---------- The email you receive ----------
// Email apps ignore most modern CSS, so this is table-based with inline styles and system fonts.
// Colours match the site: paper #f3f1ec, ink #121211, blue #e8590c.
function buildEmail({ callRequest, name, email, message, school, role, phone, date, duration, services, host, when }) {
  const firstName = name.split(' ')[0];
  const subject = callRequest
    ? `Call request: ${name}, ${school} · ${phone}`
    : `New enquiry: ${school}${services.length ? ' · ' + services.join(', ') : ''}`;
  const telHref = `tel:${phone.replace(/[^\d+]/g, '')}`;
  const details = [
    ['School', school],
    ['Role', role],
    ['Phone', phone],
    ['Needs', services.join(', ')],
    ['Date', date],
    ['Length', duration],
  ].filter(([, v]) => v);
  const replyHref = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Re: your photography enquiry')}`;
  const preview = message.replace(/\s+/g, ' ').slice(0, 110);
  const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
  const label = `font-family:${font};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#6d6a64;`;
  const messageHtml = esc(message).replace(/\n/g, '<br>');

  const text = [
    callRequest ? `CALL REQUEST: ${firstName} would like a call on ${phone}` : `New enquiry from the website`,
    ``,
    `Name:   ${name}`,
    ...(email ? [`Email:  ${email}`] : []),
    ...details.map(([k, v]) => `${(k + ':').padEnd(7)} ${v}`),
    ``,
    ...(message ? [message, ``] : []),
    callRequest ? `They asked for a call rather than email. Call ${phone}.` : `Reply to this email to answer ${firstName} directly.`,
    `Sent from ${host}, ${when}`,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f3f1ec;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f3f1ec;">${esc(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f1ec;">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
    <tr><td style="padding:0 4px 24px;font-family:${font};font-size:17px;font-weight:600;letter-spacing:-0.2px;color:#121211;">
      Matt Micallef<span style="color:#e8590c;">&#9679;</span>
    </td></tr>
    <tr><td style="background:#ffffff;border-radius:14px;padding:32px 32px 28px;">
      ${callRequest ? `<p style="margin:0 0 18px;padding:10px 14px;border-radius:10px;background:#fdebdf;font-family:${font};font-size:15px;font-weight:600;color:#121211;">&#9742; ${esc(firstName)} would like a call</p>` : ''}
      <p style="margin:0 0 6px;${label}">${callRequest ? 'Call request' : 'New enquiry'}</p>
      <p style="margin:0 0 4px;font-family:${font};font-size:26px;line-height:1.2;font-weight:600;letter-spacing:-0.5px;color:#121211;">${esc(name)}</p>
      ${email ? `<p style="margin:0 0 24px;font-family:${font};font-size:15px;"><a href="mailto:${esc(email)}" style="color:#e8590c;text-decoration:none;">${esc(email)}</a></p>` : '<p style="margin:0 0 20px;"></p>'}
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 28px;">${details.map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;vertical-align:top;${label}">${esc(k)}</td><td style="padding:4px 0;font-family:${font};font-size:15px;color:#121211;">${esc(v)}</td></tr>`).join('')}</table>
      ${message ? `<p style="margin:0 0 10px;${label}">Message</p>
      <p style="margin:0 0 28px;padding:0 0 0 16px;border-left:3px solid #e8590c;font-family:${font};font-size:16px;line-height:1.6;color:#3a3835;">${messageHtml}</p>` : ''}
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="background:#e8590c;border-radius:999px;">
          <a href="${callRequest ? telHref : replyHref}" style="display:inline-block;padding:13px 26px;font-family:${font};font-size:15px;font-weight:600;color:#f3f1ec;text-decoration:none;">${callRequest ? `Call ${esc(firstName)} &#8594;` : `Reply to ${esc(firstName)} &#8594;`}</a>
        </td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:18px 4px 0;font-family:${font};font-size:12px;line-height:1.5;color:#8a867f;">
      Sent from the ${callRequest ? 'call request form' : 'contact form'} on ${esc(host)}, ${esc(when)}.${email ? `<br>Hitting reply in your email app also goes straight to ${esc(firstName)}.` : ''}
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  return { subject, text, html };
}

// "2027-03-14" from the date picker -> "Sun 14 Mar 2027"; anything else passes through as typed
function formatDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return value;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return new Intl.DateTimeFormat('en-AU', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}

function melbourneTime() {
  try {
    return new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Melbourne', weekday: 'short', day: 'numeric', month: 'short',
      year: 'numeric', hour: 'numeric', minute: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toUTCString();
  }
}

async function verifyTurnstile(secret, token, ip) {
  if (!token) return false;
  const body = new FormData();
  body.append('secret', secret);
  body.append('response', String(token));
  if (ip) body.append('remoteip', ip);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const data = await res.json();
    return data.success === true;
  } catch {
    return false;
  }
}

function clean(value, max, multiline = false) {
  let s = String(value || '').replace(/\r\n?/g, '\n');
  s = multiline ? s.replace(/[^\S\n]+/g, ' ') : s.replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}
