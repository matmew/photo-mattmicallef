// Phone number for the "Call Matt" buttons: POST /api/phone
//
// The number is never in the page or this repo, so scrapers reading the HTML don't find it.
// The button asks for it only when someone presses it (script.js), then opens the dialler.
//
// Set it in Cloudflare: Pages project > Settings > Variables and Secrets > PHONE_NUMBER
// (e.g. 0400 123 456). Redeploy after changing it.

export async function onRequestPost({ env }) {
  const display = String(env.PHONE_NUMBER || '').trim();
  if (!display) return json(200, { ok: false });
  const tel = display.replace(/[^\d+]/g, '');   // "0400 123 456" -> "0400123456" for the tel: link
  return json(200, { ok: true, display, tel });
}

// Anything other than POST, including crawlers following links
export function onRequest() {
  return json(405, { ok: false }, { Allow: 'POST' });
}

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...headers },
  });
}
