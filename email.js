// /api/email.js — receives the welcome trigger from the site, sends via Resend.
// Env: RESEND_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY.
// Front-end: set CONFIG.EMAIL_HOOK = "/api/email".

import { createClient } from '@supabase/supabase-js';
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

const WELCOME = (name, archetype) => `Hi ${name || 'there'},

Welcome to Trading—Floor. You're "${archetype || 'a unique investor type'}" — and that's the point. Most tools give everyone the same answer. We start with how you actually behave.

What's next:
→ You're on founding access. You get in first and help shape the product.
→ Once a week we'll show how the companies our research identified for your profile are moving. Research tracking — not advice.
→ The Floor remembers you. Every visit, it knows your profile and picks up where you left off.

Reply anytime — a real person reads it.

— Trading—Floor

──────────────────────────────
Research and education only. Not investment advice. Trading—Floor AI, Inc. is not a registered investment adviser; registration applications are pending. All investing involves risk.
Unsubscribe: https://trading-floor.ai/api/unsub?e=${'{{email}}'}`;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', process.env.SITE_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).end();

  try {
    const { type, name, email, archetype, picks, enrollWeekly } = req.body || {};
    if (!email) return res.status(400).json({ error: 'email required' });
    const e = email.toLowerCase();

    // Store/enroll the subscriber
    await db.from('users').upsert({
      email: e, name,
      notif: { research: enrollWeekly !== false, product: true },
      updated_at: new Date().toISOString(),
    }, { onConflict: 'email' });
    if (picks?.length) await db.from('holdings').upsert({ email: e, tickers: picks, updated_at: new Date().toISOString() }, { onConflict: 'email' });

    if (type === 'welcome') {
      const body = WELCOME(name, archetype).replace('{{email}}', encodeURIComponent(e));
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: 'Trading—Floor <hello@trading-floor.ai>', to: e, subject: `Welcome to Trading—Floor — you're ${archetype || 'in'}`, text: body }),
      });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'send failed' });
  }
}
