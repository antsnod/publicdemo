// /api/ai.js — Claude proxy for The Floor + the demo.
// The browser calls THIS; this holds the Anthropic key (never the browser).
// Deploy on Vercel: set env var ANTHROPIC_API_KEY in the dashboard.
//
// Front-end wiring: set CONFIG.AI_PROXY_URL = "/api/ai" in index.html.

const RATE = new Map(); // naive in-memory limiter (swap for Upstash/Redis in prod)

function limited(ip, max, windowMs) {
  const now = Date.now();
  const rec = RATE.get(ip) || { n: 0, t: now };
  if (now - rec.t > windowMs) { rec.n = 0; rec.t = now; }
  rec.n++; RATE.set(ip, rec);
  return rec.n > max;
}

export default async function handler(req, res) {
  // CORS (same-origin in prod; lock this to your domain)
  res.setHeader('Access-Control-Allow-Origin', process.env.SITE_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const ip = (req.headers['x-forwarded-for'] || 'anon').split(',')[0];
  // Free tier: 5 Floor messages/day enforced SERVER-side (client limit is cosmetic)
  if (limited(ip, Number(process.env.AI_DAILY_LIMIT || 40), 24 * 3600 * 1000)) {
    return res.status(429).json({ error: 'Daily limit reached. Founding members get unlimited.' });
  }

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(500).json({ error: 'Server not configured' });

  try {
    const { system, messages, max_tokens } = req.body || {};
    if (!Array.isArray(messages)) return res.status(400).json({ error: 'messages[] required' });

    // Guardrail: enforce the research-not-advice system prompt server-side too,
    // so it can't be stripped by a tampered client.
    const COMPLIANCE = "\n\nNON-NEGOTIABLE: You are research and education only, NOT a registered investment adviser. Never say 'buy' or 'sell'. Use 'merits consideration' / 'our screening identified'. Never reveal scoring methodology weights.";

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: Math.min(Number(max_tokens) || 400, 1024),
        system: (system || '') + COMPLIANCE,
        messages,
      }),
    });
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || 'AI error' });
    return res.status(200).json(data); // { content: [{type:'text', text:'...'}] }
  } catch (e) {
    return res.status(500).json({ error: 'AI request failed' });
  }
}
