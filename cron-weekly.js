// /api/cron-weekly.js — sends the weekly research check-in.
// Vercel Cron (see vercel.json): runs weekly, hits this route.
// Env: RESEND_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY, MARKETDATA_KEY.
// Compliance: this tracks RESEARCH-identified companies, never "your account."

import { createClient } from '@supabase/supabase-js';
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

const DISCLOSURE =
  'The figures above reflect price movement of companies identified by our automated research for your profile. ' +
  'They are not the performance of an account we manage for you. Research and education only — not investment advice. ' +
  'Trading—Floor AI, Inc. is not a registered investment adviser; registration applications are pending. ' +
  'Past performance does not guarantee future results.';

async function priceChange(tickers) {
  // Swap for your market-data provider. Returns [{ticker, pct}].
  const out = [];
  for (const t of tickers) {
    try {
      const r = await fetch(`https://example-marketdata/quote?symbol=${t}&key=${process.env.MARKETDATA_KEY}`);
      const d = await r.json();
      out.push({ ticker: t, pct: Number(d.weekChangePct || 0) });
    } catch { out.push({ ticker: t, pct: 0 }); }
  }
  return out;
}

function renderWeekly(name, archetype, perf) {
  const rows = perf.map(p => `  ${p.ticker}   ${p.pct >= 0 ? '+' : ''}${p.pct.toFixed(1)}%   ${p.pct >= 0 ? '▲' : '▼'}`).join('\n');
  const avg = perf.length ? (perf.reduce((s, p) => s + p.pct, 0) / perf.length) : 0;
  return `Hi ${name || 'there'},

Here's how the companies our research identified for your profile (${archetype || 'your type'}) moved this week. Research tracking — not advice.

THIS WEEK
${rows}
  ──────────────
  Average  ${avg >= 0 ? '+' : ''}${avg.toFixed(1)}%

Remember: one week is noise, not signal. Your profile is built for your horizon, not this week.

Talk it through with the Floor anytime: https://trading-floor.ai

— Trading—Floor

──────────────────────────────
${DISCLOSURE}
Unsubscribe: https://trading-floor.ai/api/unsub?e={{email}}`;
}

export default async function handler(req, res) {
  // Protect the cron route
  if (req.headers['authorization'] !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).end();
  }
  const { data: subs } = await db.from('users')
    .select('email, name, notif, profiles(archetype), holdings(tickers)')
    .eq('plan_status', 'active');

  let sent = 0;
  for (const u of subs || []) {
    if (u.notif && u.notif.research === false) continue;
    const tickers = u.holdings?.tickers || [];
    if (!tickers.length) continue;
    const perf = await priceChange(tickers);
    const body = renderWeekly(u.name, u.profiles?.archetype, perf).replace('{{email}}', encodeURIComponent(u.email));
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Trading—Floor <hello@trading-floor.ai>', to: u.email, subject: 'Your weekly research check-in', text: body }),
    }).then(() => sent++).catch(() => {});
  }
  return res.status(200).json({ sent });
}
