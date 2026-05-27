// /api/account.js — account, profile, holdings, consent, events, referrals.
// One serverless function routing on ?action=. Env: SUPABASE_URL, SUPABASE_SERVICE_KEY.
// Front-end: set CONFIG.API_BASE = "/api" (calls become /api/account?action=...).

import { createClient } from '@supabase/supabase-js';
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', process.env.SITE_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const action = req.query.action;
  try {
    switch (action) {
      // Save/update account + profile + holdings + consent (research-only)
      case 'save': {
        const { email, name, profile, holdings, notif, acknowledgedAt } = req.body;
        if (!email) return res.status(400).json({ error: 'email required' });
        const e = email.toLowerCase();
        await db.from('users').upsert({ email: e, name, updated_at: new Date().toISOString() }, { onConflict: 'email' });
        if (profile) await db.from('profiles').upsert({ email: e, archetype: profile.name, risk_score: profile.risk, goal: profile.goal, blindspot: profile.blind?.bias, answers: profile.answers || {}, updated_at: new Date().toISOString() }, { onConflict: 'email' });
        if (holdings) await db.from('holdings').upsert({ email: e, tickers: holdings, updated_at: new Date().toISOString() }, { onConflict: 'email' }); // RESEARCH ONLY — never monitored
        if (notif) await db.from('users').update({ notif }).eq('email', e);
        if (acknowledgedAt) await db.from('consents').insert({ email: e, kind: 'research_not_advice', text_version: 'v1', acknowledged_at: acknowledgedAt });
        return res.status(200).json({ ok: true });
      }
      // Fire-and-forget behavioral event stream (the moat data)
      case 'event': {
        const { email, event, payload } = req.body;
        await db.from('events').insert({ email: (email || '').toLowerCase() || null, event, payload, created_at: new Date().toISOString() });
        return res.status(200).json({ ok: true });
      }
      // Log a referral invite (NO points yet — points only on confirmed signup)
      case 'refer': {
        const { referrer, referred_email } = req.body;
        await db.from('referrals').upsert({ referrer, referred_email: (referred_email || '').toLowerCase(), status: 'invited', invited_at: new Date().toISOString() }, { onConflict: 'referred_email' });
        return res.status(200).json({ ok: true });
      }
      // Score holdings against profile (research). Scoring engine stays server-side.
      case 'gap': {
        const { email, tickers } = req.body;
        const { score } = await import('../backend/scoring.js');
        const { data: prof } = await db.from('profiles').select('*').eq('email', (email||'').toLowerCase()).single();
        return res.status(200).json({ scores: score(tickers, prof) });
      }
      default:
        return res.status(400).json({ error: 'unknown action' });
    }
  } catch (e) {
    return res.status(500).json({ error: 'request failed' });
  }
}
