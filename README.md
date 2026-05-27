# Trading—Floor AI — Production Deploy Guide

Everything needed to take this from a static page to a live product. The front end (`index.html`) is built backend-ready: it talks to the API routes in `/api` through five config hooks. Wire the hooks, set the secrets, deploy. No secret key ever lives in the browser.

---

## What's in this folder

```
index.html              The site (landing, quiz, demo, showcase, member portal)
privacy.html terms.html Legal pages
og-image.png icon-512   Share image + app icon
llms.txt robots.txt sitemap.xml   AI/search discoverability
vercel.json             Routing, security headers, weekly cron
package.json            Dependencies for the API functions
.env.example            Every secret (set these in Vercel, never in code)

api/
  ai.js               Claude proxy for the Floor + demo (holds ANTHROPIC_API_KEY)
  email.js            Sends the welcome email (Resend)
  cron-weekly.js      Weekly research check-in email (scheduled)
  stripe-webhook.js   Payment → membership
  account.js          account / profile / holdings / consent / events / referrals / gap

backend/
  schema.sql          Postgres/Supabase tables + referral-confirm function
  scoring.js          The Crystal Ball engine — PROPRIETARY, server-side only
```

---

## The five front-end hooks (top of `index.html`, the `CONFIG` object)

| Hook | Set to | Powers |
|---|---|---|
| `AI_PROXY_URL` | `/api/ai` | The Floor + live demo (real Claude) |
| `EMAIL_HOOK` | `/api/email` | Welcome email + weekly enrollment |
| `API_BASE` | `/api` | Profile save, events, referrals, gap |
| `STRIPE_FOUNDING_LINK` | your Stripe Payment Link URL | $29/mo checkout |
| `STRIPE_REPORT_LINK` | your Stripe Payment Link URL | $14.99 report |

Until set, the site falls back gracefully (in-artifact AI, local cache). Nothing breaks.

---

## Deploy sequence (about an afternoon)

**1. Database (Supabase) — 15 min**
Create a project. Open the SQL editor, paste `backend/schema.sql`, run. Copy the project URL and the **service role** key.

**2. Stripe — 15 min**
Create two Payment Links: $29/mo subscription, $14.99 one-time. Paste the URLs into `CONFIG`. Add a webhook endpoint → `https://trading-floor.ai/api/stripe-webhook`, events: `checkout.session.completed`, `customer.subscription.deleted`, `invoice.payment_failed`. Copy the signing secret.

**3. Email (Resend) — 15 min**
Create an account, verify the sending domain `hello@trading-floor.ai` (add the SPF + DKIM DNS records). Copy the API key.

**4. Deploy to Vercel — 10 min**
Push this folder to a repo, import to Vercel (or drag-deploy). In **Settings → Environment Variables**, add every value from `.env.example` with your real keys. Redeploy. The weekly cron in `vercel.json` runs automatically (Mondays 13:00 UTC).

**5. Point the hooks — 5 min**
Set `AI_PROXY_URL`, `EMAIL_HOOK`, `API_BASE` in `CONFIG`, and paste the two Stripe links. Redeploy.

**6. The real scoring engine**
Replace the stub in `backend/scoring.js` with your model. Keep the weights and data provider server-side — that's the moat. The input/output contract (`score(tickers, profile) → [{ticker, fit, verdict}]`) is all the front end needs.

---

## Security rules (non-negotiable)

- Secrets live ONLY in Vercel env vars. Never in `index.html`, never in a repo, never in chat.
- The browser gets only: Stripe **Payment Link URLs** (public) and your own API routes.
- `SUPABASE_SERVICE_KEY` is server-side only. If you ever use the anon key in the browser, enable RLS (see `schema.sql`).
- The Stripe webhook verifies signatures; the AI proxy rate-limits and re-injects the compliance prompt so a tampered client can't strip it.

---

## Compliance — the gate before live billing

Everything is built to stay on the research/education side of the line: holdings are research-only (no monitoring, no buy/sell alerts), the Floor never says buy/sell, referral points are free-access-only with no cash value, and consent is recorded with a timestamp. The founding charge is framed as early software access + a feedback seat, not investment advice.

**Before switching Stripe to live mode: confirm with the securities attorney handling your RIA/BD registration that charging pre-registration is acceptable for your situation.** That conversation — not the code — is the real gate.

---

## What "production ready" means here

The front end, legal, discoverability, and the full API surface are built and validated. Standing up the four services above makes it a live, paying product. The two things that turn it from "works" into "defensible" are both specced and ready for you to build: the real scoring model (`scoring.js`) and the behavioral data that compounds in the `events` table — the picture of the investor that nobody else has.
