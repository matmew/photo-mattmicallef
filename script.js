// ---------- Footer year ----------
document.getElementById('year').textContent = new Date().getFullYear();

// ---------- Header border once scrolled ----------
const header = document.querySelector('.site-header');
const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 10);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// ---------- Mobile menu ----------
const toggle = document.querySelector('.menu-toggle');
const setMenu = open => {
  document.body.classList.toggle('menu-open', open);
  document.body.classList.toggle('no-scroll', open);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.textContent = open ? 'Close' : 'Menu';
};
toggle.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
document.querySelectorAll('.site-nav a').forEach(a => a.addEventListener('click', () => setMenu(false)));

// ---------- Real photos: use their width/height as the aspect ratio ----------
document.querySelectorAll('.photo img').forEach(img => {
  const fig = img.closest('.photo');
  const setRatio = (w, h) => { if (w && h) fig.style.setProperty('--r', (w / h).toFixed(3)); };
  setRatio(+img.getAttribute('width'), +img.getAttribute('height'));
  const done = () => { setRatio(img.naturalWidth, img.naturalHeight); img.classList.add('loaded'); layoutRows(); };
  if (img.complete) done(); else img.addEventListener('load', done);
});

// ---------- Portrait series: fade images in once loaded ----------
document.querySelectorAll('.frame img').forEach(img => {
  if (img.complete) img.classList.add('loaded');
  else img.addEventListener('load', () => img.classList.add('loaded'));
});

// ---------- Justified rows: pack photos so every row is full-width at an even height ----------
function layoutRows() {
  const phone = matchMedia('(max-width: 599px)').matches;
  document.querySelectorAll('.photo-rows').forEach(box => {
    box.classList.add('is-laid-out');   // drops the CSS-only spacer, which would add an extra gap and wrap full rows
    const cs = getComputedStyle(box);
    const W = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 1;   // content width, 1px slack for rounding
    const gap = parseFloat(cs.columnGap) || 0;
    const target = parseFloat(cs.getPropertyValue('--row-h')) || 200;
    const ratio = el => parseFloat(getComputedStyle(el).getPropertyValue('--r')) || 1.5;
    const size = (row, h) => row.forEach(el => {
      el.style.flex = '0 0 auto';
      el.style.width = Math.floor(ratio(el) * h * 100) / 100 + 'px';
    });
    const rowH = (row, sum) => (W - gap * (row.length - 1)) / sum;

    // Optional per-photo controls (Groups uses them):
    //   data-row="name"      photos sharing a name always sit together on their own full-width row
    //   data-row-sm="name"   the same, on phones only
    //   data-order-sm="n"    position on phones; photos without it keep their HTML order (10, 20, 30...)
    const shown = [...box.querySelectorAll('.photo:not(.is-hidden)')];
    shown.forEach((el, i) => { el.style.order = phone ? (el.dataset.orderSm || (i + 1) * 10) : ''; });
    const ordered = phone ? [...shown].sort((x, y) => x.style.order - y.style.order) : shown;
    const key = el => (phone && el.dataset.rowSm) || el.dataset.row || '';

    // Split into runs: each fixed row on its own, and the free photos between them, balanced separately
    const runs = [];
    ordered.forEach(el => {
      const k = key(el), last = runs[runs.length - 1];
      if (last && last.key === k) last.items.push(el); else runs.push({ key: k, items: [el] });
    });
    const singleRow = runs.length === 1;
    runs.forEach(run => {
      if (run.key) size(run.items, rowH(run.items, run.items.reduce((a, el) => a + ratio(el), 0)));
      else balance(run.items);
    });

    // Balanced rows: work out how many rows the set needs at the target height,
    // then share the photos across that many rows so every row fills the width
    // (no lone photo stranded on a short last row).
    function balance(items) {
      const ratios = items.map(ratio);
      const total = ratios.reduce((a, b) => a + b, 0);
      const k = Math.max(1, Math.min(items.length, Math.round((total * target + gap * (items.length - 1)) / W)));
      const perRow = total / k;

      let row = [], sum = 0, acc = 0, made = 0;
      items.forEach((el, i) => {
        const r = ratios[i];
        const left = items.length - i;            // photos still to place, including this one
        const rowsLeft = k - made;
        // Close the current row before this photo if that lands nearer the even split,
        // as long as enough photos remain to fill the remaining rows.
        const goal = perRow * (made + 1);
        if (row.length && rowsLeft > 1 && left >= rowsLeft - 1 &&
            Math.abs(acc - goal) <= Math.abs(acc + r - goal)) {
          size(row, rowH(row, sum)); made++;
          row = []; sum = 0;
        }
        row.push(el); sum += r; acc += r;
      });
      // Last row always fills the width; a series that is only one row is capped so two photos don't grow huge
      if (row.length) size(row, singleRow && k === 1 ? Math.min(rowH(row, sum), target * 1.6) : rowH(row, sum));
    }
  });
}
layoutRows();

// ---------- Masonry (Events): equal columns sized to the screen; each photo goes in the shortest column ----------
// DOM order stays the reading order, so keyboard focus and the photo viewer step through in the same order.
function layoutMasonry() {
  document.querySelectorAll('.masonry').forEach(box => {
    const cs = getComputedStyle(box);
    const padL = parseFloat(cs.paddingLeft) || 0, padT = parseFloat(cs.paddingTop) || 0;
    const W = box.clientWidth - padL - (parseFloat(cs.paddingRight) || 0);   // keep to the page margins
    if (W <= 0) return;
    const gap = parseFloat(cs.getPropertyValue('--mgap')) || 4;
    const target = W >= 1200 ? 165 : W >= 900 ? 170 : W >= 560 ? 150 : 110;   // ideal column width, px
    const cols = Math.max(2, Math.round((W + gap) / (target + gap)));
    const colW = (W - gap * (cols - 1)) / cols;
    const heights = new Array(cols).fill(0);
    const columns = Array.from({ length: cols }, () => []);
    // Phones: show the first few photos, then more at each "Load more" tap, then all of them.
    // The steps come from data-steps on the grid (default "12,30": 12, then 30, then everything).
    const all = [...box.querySelectorAll('.photo')];
    const more = box.parentElement.querySelector('.load-more');
    const phone = matchMedia('(max-width: 599px)').matches;
    const steps = (box.dataset.steps || '12,30').split(',').map(Number);
    const stage = +(box.dataset.stage || 1);
    const showCount = phone ? Math.min(all.length, steps[stage - 1] || all.length) : all.length;
    // While more remain, a few extra photos (one per column) peek out under a fade, hinting there's more
    const peek = showCount < all.length ? Math.min(cols, all.length - showCount) : 0;
    all.forEach((fig, i) => {
      fig.classList.toggle('is-hidden', i >= showCount + peek);
      fig.classList.toggle('is-peek', i >= showCount && i < showCount + peek);
    });
    if (more) {
      more.hidden = showCount >= all.length;
      more.querySelector('.load-more-count').textContent = showCount + ' of ' + all.length;
    }
    box.querySelectorAll('.photo:not(.is-hidden)').forEach(fig => {
      const img = fig.querySelector('img');
      const r = (+img.getAttribute('width') / +img.getAttribute('height')) || 1.5;
      const h = colW / r;
      const c = heights.indexOf(Math.min(...heights));
      columns[c].push({ fig, img, h, peek: fig.classList.contains('is-peek') });
      heights[c] += h + gap;
    });
    // Level the bottom edge to the average column height: shorter columns stretch their photos a little
    // and taller ones shrink a little (trimming a sliver of each photo's edges), so every column ends together.
    // Levelling to the average, not the tallest column, halves the trimming, so photos keep their true shape.
    const bottom = heights.reduce((a, b) => a + b, 0) / cols;
    columns.forEach((list, c) => {
      const total = list.reduce((t, it) => t + it.h, 0);
      const extra = bottom - heights[c];
      let top = 0;
      list.forEach(it => {
        const h = it.h + (total ? extra * it.h / total : 0);
        it.fig.style.left = padL + c * (colW + gap) + 'px';
        it.fig.style.top = padT + top + 'px';
        it.fig.style.width = colW + 'px';
        it.img.style.height = h + 'px';
        // Hover expand (desktop, styles.css): grow away from the nearest edges so the photo never leaves the grid
        const ox = cols < 3 ? 'center' : c === 0 ? 'left' : c === cols - 1 ? 'right' : 'center';
        const oy = top < colW ? 'top' : top + h > bottom - gap - colW ? 'bottom' : 'center';
        it.fig.style.transformOrigin = ox + ' ' + oy;
        // ...to the same area whatever its shape: a 3:2 landscape grows to 180%, taller photos grow less
        // (a portrait about 130%), so an expanded portrait never dwarfs an expanded landscape
        const pop = Math.min(2, Math.max(1.25, 1.8 * Math.sqrt((colW / 1.5) / h)));
        it.fig.style.setProperty('--pop', pop.toFixed(3));
        // ...with its own slight twist, 3–5 degrees left or right, picked once per page load
        if (!it.fig.style.getPropertyValue('--tilt')) {
          it.fig.style.setProperty('--tilt', ((Math.random() < .5 ? -1 : 1) * (3 + Math.random() * 2)).toFixed(1) + 'deg');
        }
        top += h + gap;
      });
    });
    // With peeking photos, cut the grid off part-way through them and fade them out (styles.css: .has-more)
    let cut = 0;
    if (peek) {
      const peeks = columns.flat().filter(it => it.peek);
      const avg = peeks.reduce((t, it) => t + it.h, 0) / peeks.length;
      cut = avg * .45;
      box.style.setProperty('--fade', Math.round(avg * .55 + colW * .5) + 'px');
    }
    box.classList.toggle('has-more', !!peek);
    box.style.height = bottom - gap - cut + padT + (parseFloat(cs.paddingBottom) || 0) + 'px';
    box.classList.add('is-laid-out');
  });
}
layoutMasonry();
document.querySelectorAll('.load-more').forEach(btn => btn.addEventListener('click', () => {
  const box = btn.parentElement.querySelector('.masonry');
  box.dataset.stage = +(box.dataset.stage || 1) + 1;
  layoutMasonry();
}));
let rowsTimer;
window.addEventListener('resize', () => { clearTimeout(rowsTimer); rowsTimer = setTimeout(() => { layoutRows(); layoutMasonry(); }, 100); });

// ---------- Ribbons: click-and-drag to scroll with a mouse (touch and trackpads scroll natively) ----------
document.querySelectorAll('[data-drag-scroll]').forEach(el => {
  let startX = 0, startScroll = 0, down = false, moved = false;
  el.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    down = true; moved = false;
    startX = e.clientX; startScroll = el.scrollLeft;
  });
  window.addEventListener('pointermove', e => {
    if (!down) return;
    const dx = e.clientX - startX;
    if (!moved && Math.abs(dx) > 6) { moved = true; el.classList.add('is-dragging'); }
    if (moved) el.scrollLeft = startScroll - dx;
  });
  window.addEventListener('pointerup', () => {
    if (!down) return;
    down = false;
    if (moved) {
      // let snapping settle on the nearest portrait
      requestAnimationFrame(() => el.classList.remove('is-dragging'));
    }
  });
  // A drag should not count as a click (which would open the lightbox)
  el.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  el.addEventListener('dragstart', e => e.preventDefault());
  // Arrow keys scroll by one portrait when the ribbon has focus
  el.addEventListener('keydown', e => {
    if (e.target !== el || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    e.preventDefault();
    const step = (el.querySelector('figure')?.getBoundingClientRect().width || 300) + 8;
    el.scrollBy({ left: e.key === 'ArrowRight' ? step : -step, behavior: 'smooth' });
  });
});

// ---------- Lightbox: arrows, keyboard, swipe, counter, caption ----------
const lb = document.querySelector('.lightbox');
const stage = lb.querySelector('.lb-stage');
const countEl = lb.querySelector('.lb-count');
const captionEl = lb.querySelector('.lb-caption');
let set = [];
let index = 0;
let lastFocus = null;
// Remember whether the visitor is using the keyboard, so focus only returns (with its ring) for keyboard users
let usingKeyboard = false;
addEventListener('keydown', e => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') usingKeyboard = true; }, true);
addEventListener('pointerdown', () => { usingKeyboard = false; }, true);

function render() {
  const fig = set[index];
  const media = fig.querySelector('img, .ph');
  const clone = media.cloneNode(true);
  clone.removeAttribute('loading');
  clone.classList.add('loaded');

  // Placeholders have no natural size, so size them to the stage
  if (clone.classList.contains('ph')) {
    const r = parseFloat(getComputedStyle(fig).getPropertyValue('--r')) || 4 / 3;
    const box = stage.getBoundingClientRect();
    const w = Math.min(box.width - 16, (box.height - 16) * r);
    clone.style.width = w + 'px';
    clone.style.aspectRatio = r;
  }
  clone.removeAttribute('srcset'); clone.removeAttribute('sizes'); clone.style.height = '';   // full size in the viewer, not the grid preview
  stage.replaceChildren(clone);
  countEl.textContent = `${index + 1} / ${set.length}`;
  const title = document.createElement('span');
  title.className = 'lb-title';             // the project name (hidden on phones)
  title.textContent = fig.dataset.caption || '';
  captionEl.replaceChildren();
  if (title.textContent) captionEl.append(title);   // only photos with a data-caption get a title line
  const spec = fig.querySelector('.spec');   // camera settings, when the photo has them
  if (spec) {
    const line = document.createElement('span');
    line.className = 'lb-spec';
    line.textContent = [...spec.querySelectorAll('.spec-cam, .spec-set > span')].map(e => e.textContent).join('   ');
    captionEl.append(line);
    const light = spec.querySelector('.spec-light');   // lighting, on its own line underneath
    if (light) {
      const l = document.createElement('span');
      l.className = 'lb-spec lb-light';
      l.textContent = light.textContent;
      captionEl.append(l);
    }
  }
}

function open(gallery, fig) {
  set = [...gallery.querySelectorAll('figure')].filter(f => !f.classList.contains('is-hidden') && !f.classList.contains('is-peek'));
  index = set.indexOf(fig);
  lastFocus = document.activeElement;
  lb.hidden = false;
  document.body.classList.add('no-scroll');
  render();
  lb.querySelector('.lb-close').focus();
}
function close() {
  lb.hidden = true;
  stage.replaceChildren();
  document.body.classList.remove('no-scroll');
  if (lastFocus && usingKeyboard) lastFocus.focus();          // keyboard: back to the photo, ring and all
  else if (document.activeElement) document.activeElement.blur(); // mouse or touch: no ring left behind
}
const step = d => { index = (index + d + set.length) % set.length; render(); };

// Photos are not clickable on this site (29 Nov): the full-size viewer is switched off.
const VIEWER_ON = false;
if (VIEWER_ON) document.querySelectorAll('[data-gallery]').forEach(gallery => {
  gallery.querySelectorAll('figure').forEach(fig => {
    fig.tabIndex = 0;
    fig.setAttribute('role', 'button');
    const img = fig.querySelector('img');
    fig.setAttribute('aria-label', 'Open ' + (fig.dataset.caption || (img && img.alt) || 'image'));   // no caption: name it by its description
    fig.addEventListener('click', () => open(gallery, fig));
    fig.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(gallery, fig); }
    });
  });
});

lb.querySelector('.lb-close').addEventListener('click', close);
lb.querySelector('.lb-prev').addEventListener('click', () => step(-1));
lb.querySelector('.lb-next').addEventListener('click', () => step(1));
stage.addEventListener('click', e => { if (e.target === stage) close(); });

document.addEventListener('keydown', e => {
  if (lb.hidden) {
    if (e.key === 'Escape' && document.body.classList.contains('menu-open')) setMenu(false);
    return;
  }
  if (e.key === 'Escape') close();
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});

// Swipe left/right to move, swipe down to close
let sx = 0, sy = 0;
lb.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
lb.addEventListener('touchend', e => {
  const dx = e.changedTouches[0].clientX - sx;
  const dy = e.changedTouches[0].clientY - sy;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
  else if (dy > 80 && Math.abs(dy) > Math.abs(dx)) close();
}, { passive: true });

window.addEventListener('resize', () => { if (!lb.hidden) render(); });

// ---------- Contact form: validate, send to /api/contact, show the result in place ----------
const contactForm = document.querySelector('.contact-form');
if (contactForm) {
  const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
  const statusEl = contactForm.querySelector('.form-status');
  const sendBtn = contactForm.querySelector('.send');
  const sendLabel = sendBtn.innerHTML;
  contactForm.querySelector('[name="t"]').value = Date.now();   // lets the server spot instant (bot) submissions

  // Turnstile (Cloudflare's human check) loads only once a site key is set in the HTML
  const ts = contactForm.querySelector('.cf-turnstile');
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);   // Turnstile only works on the real hostnames
  if (ts && ts.dataset.sitekey && !isLocal) {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    s.async = true; s.defer = true;
    document.head.appendChild(s);
  } else if (ts) {
    ts.remove();
  }

  const setError = (name, msg) => {
    const input = contactForm.querySelector(`[name="${name}"]`);
    const field = input.closest('.field');
    const err = field.querySelector('.field-error');
    field.classList.toggle('has-error', !!msg);
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (msg) input.setAttribute('aria-describedby', err.id); else input.removeAttribute('aria-describedby');
    err.textContent = msg || '';
    err.hidden = !msg;
  };
  const validate = () => {
    const v = n => contactForm.querySelector(`[name="${n}"]`).value.trim();
    const errors = {};
    if (!v('school')) errors.school = 'Please add your school.';
    if (!v('name')) errors.name = 'Please add your name.';
    if (!EMAIL_RE.test(v('email'))) errors.email = 'Please check your email address.';
    if (v('message').length < 10) errors.message = 'Please write a little more.';
    return errors;
  };
  const showErrors = errors => {
    const order = ['name', 'school', 'email', 'message'];
    order.forEach(n => setError(n, errors[n]));
    const first = order.find(n => errors[n]);
    if (first) contactForm.querySelector(`[name="${first}"]`).focus();
  };

  contactForm.querySelectorAll('.field:not(.choices) input, textarea').forEach(el =>
    el.addEventListener('input', () => { if (el.closest('.field.has-error')) setError(el.name, ''); }));

  contactForm.addEventListener('submit', async e => {
    e.preventDefault();
    statusEl.textContent = '';
    const errors = validate();
    showErrors(errors);
    if (Object.keys(errors).length) return;

    sendBtn.disabled = true;
    sendBtn.textContent = 'Sending…';
    try {
      const res = await fetch(contactForm.action, {
        method: 'POST',
        body: new FormData(contactForm),
        headers: { Accept: 'application/json' },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const firstName = contactForm.querySelector('[name="name"]').value.trim().split(' ')[0];
        const done = document.createElement('div');
        done.className = 'form-done';
        done.tabIndex = -1;
        done.innerHTML = '<h3></h3><p>Got it. Expect a reply soon with availability and a quote.</p>';
        done.querySelector('h3').textContent = `Thanks, ${firstName}.`;
        contactForm.replaceWith(done);
        done.focus();
        return;
      }
      if (data.fields) showErrors(data.fields);
      let msg = data.error || 'Something went wrong sending that. Please try again.';
      // On the dev/preview sites, show what actually happened so problems can be diagnosed
      const isLive = location.hostname === 'photo.mattmicallef.com';
      if (!isLive) {
        const type = (res.headers.get('Content-Type') || 'none').split(';')[0];
        msg += ` [${res.status} ${data.code || type}${data.detail ? ': ' + data.detail : ''}]`;
      }
      statusEl.textContent = msg;
    } catch {
      statusEl.textContent = 'Couldn’t connect. Check your connection and try again, or email hello@mattmicallef.com.';
    }
    if (window.turnstile) try { window.turnstile.reset(); } catch {}
    sendBtn.disabled = false;
    sendBtn.innerHTML = sendLabel;
  });
}

// ---------- The name: the blue dot drops in and ripples through the letters like water ----------
const wordmark = document.querySelector('.wordmark');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (wordmark) {
  const dot = wordmark.querySelector('.dot');

  // --- Stone in a pond: a water wave spreads from the dot across the first screen and bends the text ---
  // How it works: an SVG displacement filter is applied to the hero. Its map is a ring-shaped wave
  // (drawn once on a canvas) that we grow from the dot each frame while the strength fades out.
  const hero = wordmark.closest('.hero');
  const SVGNS = 'http://www.w3.org/2000/svg';
  let pond = null;
  const buildPond = () => {
    // Displacement map: neutral grey = no movement; red/green push pixels outward along the radius
    const N = 512, c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N);
    const band = .38;                                 // wave occupies the outer 38% of the circle
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const dx = (px + .5) / N * 2 - 1, dy = (py + .5) / N * 2 - 1;
      const rho = Math.hypot(dx, dy);
      let a = 0;
      if (rho <= 1 && rho >= 1 - band) {
        const u = (rho - (1 - band)) / band;          // 0 at the back of the wave, 1 at its front
        a = Math.sin(u * Math.PI * 2) * Math.sin(u * Math.PI);   // two broad crests, softened at both ends
      }
      const ang = Math.atan2(dy, dx), i = (py * N + px) * 4;
      img.data[i] = 128 + 127 * a * Math.cos(ang);
      img.data[i + 1] = 128 + 127 * a * Math.sin(ang);
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);

    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    svg.innerHTML = `<filter id="pond" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="-50" y="-50" width="6000" height="4000" color-interpolation-filters="sRGB">
      <feFlood flood-color="rgb(128,128,128)" result="flat"/>
      <feImage result="wave" preserveAspectRatio="none" x="0" y="0" width="1" height="1"/>
      <feMerge result="map"><feMergeNode in="flat"/><feMergeNode in="wave"/></feMerge>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="0" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`;
    document.body.appendChild(svg);
    const feImage = svg.querySelector('feImage');
    const url = c.toDataURL();
    feImage.setAttribute('href', url);
    feImage.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', url);   // older Safari
    pond = { feImage, disp: svg.querySelector('feDisplacementMap') };
  };

  let running = false;
  // src: what the stone hits (the dot, or the word "ripples" in the quote); area: the section that bends
  const droplet = (landing = false, src = dot, area = hero) => {   // landing: the intro drop already squashes the dot itself
    if (!src || !area || running) return;
    if (!pond) buildPond();
    running = true;

    const hb = area.getBoundingClientRect();
    const d = src.getBoundingClientRect();
    const cx = d.left + d.width / 2 - hb.left;        // dot centre, relative to the hero
    const cy = d.top + d.height / 2 - hb.top;
    const reach = Math.max(                           // far enough to clear the furthest corner
      Math.hypot(cx, cy), Math.hypot(hb.width - cx, cy),
      Math.hypot(cx, hb.height - cy), Math.hypot(hb.width - cx, hb.height - cy)
    ) * 1.25;
    const peak = Math.min(30, Math.max(14, Math.min(d.width, d.height) * .4));   // gentle: bends the letters without tearing them
    const duration = 2200;

    // The drop dips as it hits the water
    if (!landing && src === dot) dot.animate(
      [{ transform: 'scale(1, 1)' }, { transform: 'scale(1.18, .82)' }, { transform: 'scale(1, 1)' }],
      { duration: 650, easing: 'ease-in-out' }
    );

    // One faint ring marks the wave front (kept outside the filter so it stays clean)
    const ring = document.createElement('span');
    ring.className = 'ripple-ring';
    ring.style.position = 'fixed';
    ring.style.left = (d.left + d.width / 2) + 'px';
    ring.style.top = (d.top + d.height / 2) + 'px';
    ring.style.setProperty('--s', '20px');
    document.body.appendChild(ring);
    ring.animate(
      [{ transform: 'scale(.5)', opacity: .4 }, { transform: `scale(${reach * 2 / 20})`, opacity: 0 }],
      { duration, easing: 'cubic-bezier(.2, .55, .3, 1)', fill: 'both' }
    );
    setTimeout(() => ring.remove(), duration + 100);

    area.style.filter = 'url(#pond)';
    const t0 = performance.now();
    const frame = now => {
      const t = Math.min(1, (now - t0) / duration);
      const r = Math.max(1, reach * (1 - Math.pow(1 - t, 2.2)));   // fast at first, then slows
      pond.feImage.setAttribute('x', cx - r);
      pond.feImage.setAttribute('y', cy - r);
      pond.feImage.setAttribute('width', 2 * r);
      pond.feImage.setAttribute('height', 2 * r);
      pond.disp.setAttribute('scale', peak * Math.pow(1 - t, 1.4));  // and fades as it travels
      if (t < 1) requestAnimationFrame(frame);
      else { area.style.filter = ''; pond.disp.setAttribute('scale', 0); running = false; }   // crisp again
    };
    requestAnimationFrame(frame);
  };

  if (!still) {
    wordmark.classList.add('intro');
    if (dot) {
      // First ripple when the dot lands, then on hover or tap (at most once every 2 seconds)
      dot.addEventListener('animationstart', () => setTimeout(() => droplet(true), 900 * .55), { once: true });   // ripple the moment it first hits (55% of the .9s drop, styles.css)
      dot.addEventListener('animationend', () => wordmark.classList.remove('intro'), { once: true });
      let last = 0;
      const trigger = () => { const now = performance.now(); if (now - last < 2400) return; last = now; droplet(); };
      dot.addEventListener('pointerenter', trigger);
      dot.addEventListener('click', trigger);
    }
    // The word "ripples" in the closing quote does the same to the quote
    const word = document.querySelector('.pull em');
    if (word) {
      const quote = word.closest('.quote');
      let lastWord = 0;
      const ripple = () => { const now = performance.now(); if (now - lastWord < 2400) return; lastWord = now; droplet(false, word, quote); };
      word.addEventListener('pointerenter', ripple);
      word.addEventListener('click', ripple);
    }
  }
}

// ---------- Fit text: size [data-fit] type so its longest line fills the width exactly ----------
// Measures the visible letter shapes (not their boxes), so the M sits exactly on the left margin and
// the last letter finishes exactly on the right margin. Falls back to box widths in older browsers.
const fitEls = document.querySelectorAll('[data-fit]');
const fitCtx = document.createElement('canvas').getContext('2d');
function fitInk(el, lines) {
  if (!fitCtx || !('letterSpacing' in fitCtx)) return false;
  el.style.fontSize = '100px';
  const cs = getComputedStyle(el);
  const face = `${cs.fontWeight} 100px ${cs.fontFamily.split(',')[0].trim()}`;   // only the font actually used (Onest)
  if (document.fonts && !document.fonts.check(face)) {
    document.fonts.load(face).then(fitText);   // measure again as soon as it arrives
    return false;
  }
  fitCtx.font = face;
  fitCtx.letterSpacing = cs.letterSpacing;
  const ink = lines.map(l => fitCtx.measureText(l.textContent));
  const widest = Math.max(...ink.map(m => m.actualBoundingBoxLeft + m.actualBoundingBoxRight));
  if (!(widest > 0)) return false;
  const size = Math.floor(100 * el.clientWidth / widest * 100) / 100;
  el.style.fontSize = size + 'px';
  lines.forEach((l, i) => { l.style.marginLeft = (ink[i].actualBoundingBoxLeft * size / 100) + 'px'; });   // pull the ink onto the margin
  return true;
}
// On wide landscape screens the hero sits side by side (styles.css), and the name must also fit the screen height.
const heroSide = matchMedia('(min-width: 1100px) and (min-aspect-ratio: 5/4)');
function capHeight(el, lines) {
  if (!heroSide.matches || !el.closest('.hero-stage')) return;
  const size = parseFloat(el.style.fontSize);
  const top = el.getBoundingClientRect().top + scrollY;
  const room = innerHeight - top - 72 - 56;                  // the hero's bottom padding, plus the strip of dark section that peeks in (styles.css)
  const cap = Math.floor(room / (el.offsetHeight / size) * 100) / 100;
  if (!(cap > 0) || cap >= size) return;
  el.style.fontSize = cap + 'px';
  lines.forEach(l => { if (l.style.marginLeft) l.style.marginLeft = parseFloat(l.style.marginLeft) * cap / size + 'px'; });
}
function fitText() {
  fitEls.forEach(el => {
    const lines = [...el.children].filter(c => c.tagName === 'SPAN' && !c.classList.contains('ripple-ring'));
    if (!fitInk(el, lines)) {
      lines.forEach(l => { l.style.marginLeft = ''; });
      el.style.fontSize = '100px';
      const widest = Math.max(...lines.map(l => l.getBoundingClientRect().width));
      if (widest > 0) el.style.fontSize = Math.floor(100 * el.clientWidth / widest * 100) / 100 + 'px';
    }
    capHeight(el, lines);
    const dropDot = el.querySelector('.dot');   // how far the dot falls on load: from above the top of the screen
    if (dropDot) el.style.setProperty('--drop', Math.round(el.getBoundingClientRect().top + dropDot.offsetTop + dropDot.offsetHeight) + 'px');
    const stage = el.closest('.hero-stage');
    if (stage) stage.style.setProperty('--name-fs', el.style.fontSize);   // lets the words beside it sit on the name's baseline
  });
}
fitText();
// Show the page once the fonts are in and the name has been sized (the <head> script hides it until then)
const showPage = () => requestAnimationFrame(() => document.documentElement.classList.remove('fonts-loading'));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fitText(); showPage(); });
else showPage();
window.addEventListener('resize', fitText);

// ---------- Portraits: camera settings bar ----------
// Set data-camera, data-exif ("f/2.8 | 1/200 | ISO 100") and data-lighting ("2 × Godox AD100 Pro II")
// on the ribbon for the whole set, or on a single <figure class="frame"> to override it for that photo.
// Lighting shows on a second line. Empty = no bar.
document.querySelectorAll('.frame').forEach(fig => {
  const set = fig.closest('[data-exif], [data-camera], [data-lighting]');
  const exif = fig.dataset.exif || (set && set.dataset.exif) || '';
  const camera = fig.dataset.camera || (set && set.dataset.camera) || '';
  const lighting = fig.dataset.lighting || (set && set.dataset.lighting) || '';
  if (!exif.trim() && !camera.trim()) return;
  const bar = document.createElement('figcaption');
  bar.className = 'spec';
  bar.setAttribute('aria-label', 'Camera and settings');
  if (camera.trim()) {
    const cam = document.createElement('span');
    cam.className = 'spec-cam';
    cam.textContent = camera.trim();
    bar.append(cam);
  }
  const vals = document.createElement('span');
  vals.className = 'spec-set';
  exif.split('|').map(v => v.trim()).filter(Boolean).forEach(v => {
    const b = document.createElement('span');
    b.textContent = v;
    vals.appendChild(b);
  });
  bar.append(vals);
  if (lighting.trim()) {
    const light = document.createElement('span');
    light.className = 'spec-light';
    light.textContent = lighting.trim();
    bar.append(light);
    bar.classList.add('has-light');
  }
  fig.appendChild(bar);
});

// ---------- Cursor: a blue dot that opens into a ring over links, and a "View" disc over work (mouse/trackpad only) ----------
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (false && finePointer) {   // custom cursor switched off (29 Nov): the normal pointer is clearer
  const cursor = document.createElement('div');
  cursor.className = 'cursor off';
  cursor.setAttribute('aria-hidden', 'true');
  cursor.innerHTML = '<i><span>View</span></i>';
  document.body.appendChild(cursor);
  document.body.classList.add('has-cursor');

  const LINKS = 'a, button, label[for], summary, select, [role="button"], .wordmark .dot, .pull em, [data-drag-scroll]';
  let x = -200, y = -200, seen = false;
  const read = target => {
    if (!target || !target.closest) return;
    const lbOpen = !lb.hidden;
    const typing = target.closest('input, textarea, iframe, .reel');   // no dot over typing fields or the showreel
    const view = !lbOpen && target.closest('[data-gallery] figure');
    cursor.classList.toggle('off', !seen || !!typing);
    cursor.classList.toggle('view', !!view);
    cursor.classList.toggle('link', !view && !!target.closest(LINKS));
    cursor.classList.toggle('light', !lbOpen && !!target.closest('.band-accent'));
  };
  window.addEventListener('mousemove', e => {
    x = e.clientX; y = e.clientY; seen = true;
    cursor.style.setProperty('--x', x + 'px');
    cursor.style.setProperty('--y', y + 'px');
    read(e.target);
  }, { passive: true });
  // The page can move under a still mouse (scrolling, the lightbox opening): look again
  const recheck = () => { if (seen) read(document.elementFromPoint(x, y)); };
  window.addEventListener('scroll', recheck, { passive: true });
  document.addEventListener('click', () => setTimeout(recheck, 30));
  window.addEventListener('mousedown', () => cursor.classList.add('down'));
  window.addEventListener('mouseup', () => cursor.classList.remove('down'));
  document.documentElement.addEventListener('mouseleave', () => { seen = false; cursor.classList.add('off'); });
  window.addEventListener('blur', () => cursor.classList.remove('down'));
}

// ---------- Reveal on scroll: text rises, work wipes up ----------
if ('IntersectionObserver' in window && !calm) {   // off for anyone whose device asks for reduced motion
  const textEls = document.querySelectorAll('.zone-text, .hero-top, .hero-text');   /* the name has its own intro */
  const mediaEls = document.querySelectorAll('.tile, .frame, .photo, .portrait, .laptop, .phone');
  textEls.forEach(el => el.classList.add('reveal'));
  mediaEls.forEach(el => el.classList.add(el.matches('.portrait, .laptop, .phone') ? 'reveal' : 'reveal-media'));
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.08, rootMargin: '0px 0px -5% 0px' });
  [...textEls, ...mediaEls].forEach(el => io.observe(el));
}


// ---------- Video reels: hold on the poster frame for visitors who prefer reduced motion ----------
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelectorAll('video.reel').forEach(v => { v.removeAttribute('autoplay'); v.pause(); v.controls = true; });
}

// ---------- "Call now": the number isn't in the page; it's fetched from /api/phone only when pressed ----------
// Phones go straight to the dialler; on a computer the button shows the number instead.
const callBtns = document.querySelectorAll('[data-call]');
if (callBtns.length) {
  let phone = null;
  const canDial = matchMedia('(pointer: coarse)').matches;
  const reveal = () => callBtns.forEach(btn => {
    btn.textContent = phone.display;
    btn.classList.add('is-revealed');
    btn.setAttribute('aria-label', `Call ${phone.display}`);
  });
  callBtns.forEach(btn => btn.addEventListener('click', async () => {
    if (!phone) {
      try {
        const res = await fetch('/api/phone', { method: 'POST', headers: { Accept: 'application/json' } });
        const data = await res.json();
        if (data.ok) phone = data;
      } catch {}
      if (!phone) { location.hash = 'enquire'; return; }   // no number set up yet: send them to the form
      reveal();
      if (!canDial) return;   // first click on a computer just shows the number
    }
    location.href = 'tel:' + phone.tel;
  }));
}

// ---------- Buttons that start an enquiry for one service: tick it on the form ----------
document.querySelectorAll('[data-service]').forEach(link => link.addEventListener('click', () => {
  const box = document.querySelector(`.chip input[value="${link.dataset.service}"]`);
  if (box) box.checked = true;
}));

// ---------- When: single day or a range. No dates in the past; the To date can't be before the From date ----------
const dateInput = document.getElementById('cf-date');
const dateTo = document.getElementById('cf-date-to');
if (dateInput && dateTo) {
  const d = new Date();
  const today = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  dateInput.min = today; dateTo.min = today;
  const toField = dateTo.closest('.date-to');
  const fromLabel = document.querySelector('.date-from-label');
  const sync = () => {
    const range = document.querySelector('input[name="when"]:checked')?.value === 'Date range';
    toField.hidden = !range;
    fromLabel.textContent = range ? 'From' : 'Date';
    if (!range) dateTo.value = '';
  };
  document.querySelectorAll('input[name="when"]').forEach(r => r.addEventListener('change', sync));
  dateInput.addEventListener('change', () => { dateTo.min = dateInput.value || today; if (dateTo.value && dateTo.value < dateInput.value) dateTo.value = ''; });
  sync();
}

// ---------- Contact page: prefill from the home page's short form or a "Book your…" link ----------
// /contact?service=Graduation&name=…&school=… ticks those services and fills the fields, then tidies the address bar.
const fullForm = document.querySelector('.enquiry-form');
if (fullForm && location.search) {
  const q = new URLSearchParams(location.search);
  q.getAll('service').forEach(v => {
    const box = [...fullForm.querySelectorAll('input[name="services"]')].find(b => b.value === v);
    if (box) box.checked = true;
  });
  ['name', 'school', 'phone'].forEach(n => { const v = q.get(n); if (v) fullForm.querySelector(`[name="${n}"]`).value = v.slice(0, 150); });
  const sent = q.get('sent');   // set by the no-JavaScript fallback after sending
  if (sent === '1') fullForm.querySelector('.form-status').textContent = 'Thanks, your enquiry is on its way.';
  history.replaceState(null, '', location.pathname);
  // Start where there's something left to fill in
  const firstEmpty = [...fullForm.querySelectorAll('#cf-name, #cf-school, #cf-email')].find(el => !el.value);
  if (q.has('name') || q.has('school') || q.has('service')) (firstEmpty || fullForm.querySelector('#cf-email')).focus({ preventScroll: true });
}

// ---------- Home page short form: "Request a call" emails Matt now; "Complete the full form" opens /contact prefilled ----------
const quickForm = document.querySelector('.quick-form');
if (quickForm) {
  const statusEl = quickForm.querySelector('.form-status');
  const callBtn = quickForm.querySelector('button[value="call"]');
  const callLabel = callBtn.innerHTML;
  quickForm.querySelector('[name="t"]').value = Date.now();
  const ts = quickForm.querySelector('.cf-turnstile');
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';
  if (ts && !isLocal) {
    const sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'; sc.async = true; sc.defer = true;
    document.head.appendChild(sc);
  } else if (ts) ts.remove();

  const setError = (name, msg) => {
    const input = quickForm.querySelector(`[name="${name}"]`);
    const field = input.closest('.field'); const err = field.querySelector('.field-error');
    field.classList.toggle('has-error', !!msg);
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (msg) input.setAttribute('aria-describedby', err.id); else input.removeAttribute('aria-describedby');
    err.textContent = msg || ''; err.hidden = !msg;
  };
  quickForm.querySelectorAll('.field:not(.choices) input').forEach(el =>
    el.addEventListener('input', () => { if (el.closest('.field.has-error')) setError(el.name, ''); }));

  quickForm.addEventListener('submit', async e => {
    e.preventDefault();
    const v = n => quickForm.querySelector(`[name="${n}"]`).value.trim();
    // "Complete the full form": carry the answers over
    if (!e.submitter || e.submitter.value !== 'call') {
      const q = new URLSearchParams();
      if (v('service')) q.set('service', v('service'));
      ['name', 'school', 'phone'].forEach(n => { if (v(n)) q.set(n, v(n)); });
      location.href = '/contact' + (q.toString() ? '?' + q : '');
      return;
    }
    // "Request a call": needs a name, a school and a number
    statusEl.textContent = '';
    const errors = {};
    if (!v('name')) errors.name = 'Please add your name.';
    if (!v('school')) errors.school = 'Please add your school.';
    if (v('phone').replace(/\D/g, '').length < 8) errors.phone = 'Please add a phone number to call.';
    ['name', 'school', 'phone'].forEach(n => setError(n, errors[n]));
    const first = ['name', 'school', 'phone'].find(n => errors[n]);
    if (first) { quickForm.querySelector(`[name="${first}"]`).focus(); return; }

    callBtn.disabled = true; callBtn.textContent = 'Sending…';
    try {
      const body = new FormData(quickForm);
      body.set('kind', 'call');
      const res = await fetch('/api/contact', { method: 'POST', body, headers: { Accept: 'application/json' } });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const done = document.createElement('div');
        done.className = 'form-done'; done.tabIndex = -1;
        done.innerHTML = '<h3></h3><p></p>';
        done.querySelector('h3').textContent = `Thanks, ${v('name').split(' ')[0]}.`;
        done.querySelector('p').textContent = `Expect a call on ${v('phone')} soon.`;
        quickForm.replaceWith(done); done.focus();
        return;
      }
      if (data.fields) Object.entries(data.fields).forEach(([n, m]) => { if (quickForm.querySelector(`[name="${n}"]`)) setError(n, m); });
      statusEl.textContent = data.error || 'Something went wrong sending that. Please try again.';
    } catch {
      statusEl.textContent = 'Couldn’t connect. Check your connection and try again, or email hello@mattmicallef.com.';
    }
    if (window.turnstile) try { window.turnstile.reset(); } catch {}
    callBtn.disabled = false; callBtn.innerHTML = callLabel;
  });
}
