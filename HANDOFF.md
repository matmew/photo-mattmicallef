# photo.mattmicallef.com — project handoff

Forked from the portfolio site (repo `matmew/my-website`, live at mattmicallef.com). This repo starts as an
exact copy of that site so the content, design system and photo pipeline carry over. The goal is to turn it
into the website for Matt's own **school event photography business**.

## Status (28 Nov 2026)
- Live at photo.mattmicallef.com (Cloudflare Pages project `photo-mattmicallef`, deploys on push to `main`),
  still behind the password gate.
- Rights: Matt has the College's permission to use the photos.
- The site is now one page, photos only (no video): Events → Academics → Sport & athletics → Graduation → Professional headshots →
  enquiry form (Groups section removed for now, 29 Nov). "Book a shoot" is the one action everywhere. Audience: school events and marketing managers;
  what they care about: do the photos look good and professional, and how do I contact him.
- Contact: the full form lives on its own page, /contact (contact.html): services, name, school, email, phone,
  when (single day or date range, calendar pickers), how long (half/full day/other), details. The home page ends with
  a short form (services, name, school, phone) with two buttons: "Request a call" emails Matt a call request straight
  away (kind=call; phone required, no email needed), and "Complete the full form" opens /contact prefilled. Section
  buttons link to /contact?service=… so that service is ticked. Emails go via Resend to hello@mattmicallef.com.
- "Call us" buttons fetch the number from /api/phone on press (env var `PHONE_NUMBER` on the Pages project; never in the repo, which is public).
- Look: orange accent `#e8590c` (ink text on orange), placeholder text logo until there's a business logo.
- Still to decide: hero photo choice, curating the events grid, a separate business phone line.

## Goal
A business site that wins school bookings: graduation and studio portraits, staff headshots, group photos,
events and themed days, sport, and drone/aerial work. It should make the work look undeniable and make it
easy for a school to enquire.

## What's here (inherited from the portfolio)
- `index.html`, `styles.css`, `script.js` — one-page site, no build step. Deployed on Cloudflare Pages.
- `functions/_middleware.js` — password gate (single password field, 30-day cookie). Password is `knowledge`,
  stored as a salted SHA-256 hash (`PASSWORD_HASH`). Remove or change before launch.
- `functions/api/contact.js` — contact form → email via Resend, with Turnstile spam check.
  Needs secrets in Cloudflare: `RESEND_API_KEY`, `TURNSTILE_SECRET`; Turnstile hostnames must include the new domain.
- `images/photo/` — the photography:
  - `events/` — College Life & Events masonry grid (~75 photos; 480/960/full sizes in subfolders)
  - `portrait-01..12.jpg` — Year 12 graduation portraits, 4:5 at 1600×2000 (f/7.1, 1/80–1/160, ISO 100,
    2 × Godox AD100 Pro II)
  - `headshot-01..08.jpg` — leadership headshots, square (f/5.6, 1/200, ISO 100, 2 × Godox AD600 Pro II)
  - `group-01..05.jpg` + some in `events/` — group photos
- `video/showreel-2026-turbo.mp4` — 61 s showreel (school films + drone), loops via crossfade.
- The portfolio-specific parts (website case study, About/CV, AI section) should be replaced or removed.

## Features worth keeping
- Masonry grid: photos pop out to the same area on hover (desktop) with a white border, square corners and a
  random 3–5° tilt; phones load 12 → 30 → all with a fading preview row and a "Load more" button.
- Portrait/headshot ribbons scroll sideways; hover shows camera settings and lighting (data-exif, data-lighting).
- Full-size viewer (lightbox) with keyboard, swipe and counter. Captions were removed site-wide at Matt's request.
- Groups use justified rows; `data-row` / `data-row-sm` / `data-order-sm` pin photos to rows or reorder on phones.

## Matt's preferences (learned over the portfolio build)
- Concise, human copy. No filler, no overclaiming. He'll reword; offer one strong option, not a list.
- Clean, editorial design; site blue `#2555e8`, paper `#f3f1ec`, ink `#121211`; Onest headings, Inter body.
- Pushes go straight to `main` (no PR flow). Verify the Cloudflare build after each push.
- When curating photos/video, show numbered contact sheets and let him pick by number.
  Number shots by real cuts, checked by eye — he will notice if numbers don't line up.

## Open questions to settle early
1. **Rights and consent.** Most photos were taken while employed by Islamic College of Melbourne and show
   identifiable students. Using them to promote a private business needs the College's written permission
   (and their media consent for those students). Confirm before anything goes public; otherwise use only
   work he owns outright, or images with no identifiable students.
2. Business name, ABN, services and pricing (packages? per-student portraits? day rates?).
3. How schools book: enquiry form only, or a booking/quote flow. Online galleries for parents?
4. Domain setup: `photo.mattmicallef.com` as a custom domain on a new Cloudflare Pages project.

## New raw footage (gathered in the portfolio session, not in this repo)
Drive folder "Showreel candidates (for Claude)" in m.micallef@icom.vic.edu.au's My Drive: 10 school films +
17 drone clips (13 Nov 2026). Shortlisted favourites: Year 12 hat throw (4K 120fps, great in slow motion),
Senior Sign Out (writing on glass), smoky stage shots (2022 Quran competition, from the ILEAD promo),
Eid Festival 2025 carnival rides (has a burned-in logo bar; crop ~11% off the bottom).
