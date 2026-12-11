# Epsilon Clubs website

A responsive Epsilon Clubs website built with separate HTML, Tailwind CSS, JavaScript, and local media files. The destination directory and property detail pages use Epsilon's published property listings and locally stored Epsilon photographs. Site pages use layered hero parallax and subtle pointer-driven 3D card and image depth on devices that support hover; reduced-motion preferences are respected. No video assets or embeds are currently included; Club Njoy media is not reused.

## Project structure

- `index.html`, `about.html`, `contact.html`, `destinations.html`, `membership.html`, `payment.html`, `member-login.html`, `property.html`, and `employee.html` — separate public pages
- `data/properties.json` — the 64 property records shown in the directory
- `assets/` — local brand, destination, property, and amenity images
- `partials/chat-widget.html` — shared floating FAQ and WhatsApp widget
- `css/styles.css` — Tailwind `@apply` component styles
- `css/tailwind.css` — generated stylesheet used by the pages
- `js/` — page navigation, property listings, employee login, chatbot, and enquiry behavior
- `server.js` — same-origin static site server and SQLite-backed employee API
- `tests/` — focused chatbot, property-data, and employee-session tests

## Requirements and local setup

Node.js 24 or newer is required. The employee backend uses Node's built-in SQLite support and has no additional runtime dependencies.

```powershell
npm install
npm run build
npm test
npm start
```

Open `http://127.0.0.1:8000`. Use this Node server rather than Python's static server to test the employee portal; Python's server does not provide the employee API.

## Employee account and database

On the first start, the server creates an empty SQLite database at `data/private/employees.sqlite` and prints a one-time employee setup token in the server terminal. Open `employee.html`, paste that token, and choose a password between 1 and 128 characters. Use a strong, unique password. The account setup is available only while the database has no employee account. The login form is prefilled with the requested employee email, but no password is embedded or preconfigured.

Passwords are stored as salted scrypt hashes. Login sessions use HTTP-only, SameSite cookies; “Remember me” extends a session to 30 days, otherwise the server session expires after eight hours. Repeated failed sign-in attempts are rate-limited. The SQLite database is excluded from source control.

The forgot-password link contacts Epsilon by email; this site does not send reset emails. The server binds to `127.0.0.1` by default. For deployment, use an HTTPS reverse proxy, set `EPSILON_COOKIE_SECURE=true`, and configure `EPSILON_PUBLIC_ORIGIN` to the exact public origin. Do not expose the local HTTP server directly to the internet.

## Membership and enquiries

The membership page summarizes the published Elite, Prime, and Premium benefits, booking rules, and FAQs without linking back to the source website. The member-login page is an honest placeholder until Epsilon provides the existing portal URL or API. Razorpay was selected for the payment page, but checkout is intentionally disabled until Epsilon confirms plan prices and activates a merchant account. No payment details are collected. Do not put Razorpay secrets in source code or send them in chat; configure them as server environment variables when checkout is implemented.

The enquiry popup appears once per tab session without blocking page navigation. It creates a reviewable email draft to `hello@epsilonclubs.com`; it does not transmit or store form data. The site-wide chatbot is a local FAQ assistant, not a generative AI or WhatsApp Business API bot. Its WhatsApp link opens a conversation and does not send messages automatically.

## Lead capture, tracking and SEO (added Dec 2026)

**Lead flow.** The enquiry popup (home page) and the Mumbai and Ahmedabad pages post to `POST /api/lead`. Each lead is saved in `data/private/employees.sqlite` (table `leads`), then forwarded to a Google Sheet and emailed to the team through a Google Apps Script web app. If Google is down the lead stays in the database and is retried every 10 minutes (up to 20 tries). After submitting, the visitor sees a "Continue on WhatsApp" button with their name and city prefilled. If saving fails, the old email-draft fallback appears.

Setup: follow the comments at the top of `setup/google-apps-script.gs`, then set `EPSILON_LEAD_WEBHOOK_URL` and `EPSILON_LEAD_WEBHOOK_SECRET` (see `.env.example`).

**Tracking.** `js/tracking.js` loads Google Tag Manager (container set in `js/config.js`), remembers UTM and fbclid values, and pushes these dataLayer events: `generate_lead` (form saved, with `event_id`), `whatsapp_click`, `phone_click`, `view_property`. Add the Meta Pixel inside GTM with the built-in Facebook Pixel template (Custom HTML tags are blocked by the site's security policy): `Lead` on `generate_lead`, `Contact` on `whatsapp_click`, `ViewContent` on `view_property`. WhatsApp links get "(Ref: campaign)" added to the message when the visitor came from a tagged ad.

**Ad URLs.** Use the city pages as landing pages and tag every ad, for example `https://epsilonclubs.com/mumbai.html?utm_source=facebook&utm_medium=paid&utm_campaign=mumbai_leads_dec&utm_content={{ad.name}}`.

**SEO.** Canonical and Open Graph tags on every public page, `robots.txt`, `sitemap.xml` (regenerate if properties change), Organisation schema on the home page, per-property title, description and canonical. Private pages are `noindex`.
