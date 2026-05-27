// /backend/scoring.js — the Crystal Ball scoring engine.
// THIS IS THE MOAT. It lives server-side ONLY. The browser never sees the weights.
// Replace this stub with the real model. The contract (inputs/outputs) is what matters.

// Dimension weights — PROPRIETARY. Never ship to the client.
const W = { pFit: 0.30, qual: 0.18, mom: 0.14, anal: 0.10, earn: 0.10, bal: 0.10, ins: 0.08 };

// score(tickers, profile) → [{ ticker, fit, verdict }]
// `profile` carries archetype, risk_score, goal, blindspot, answers.
export function score(tickers = [], profile = {}) {
  const risk = Number(profile?.risk_score ?? 5);
  return tickers.map((t) => {
    // --- replace with real per-ticker data + model ---
    const dims = _dims(t, profile);
    const fit = +(
      dims.pFit * W.pFit + dims.qual * W.qual + dims.mom * W.mom +
      dims.anal * W.anal + dims.earn * W.earn + dims.bal * W.bal + dims.ins * W.ins
    ).toFixed(1);
    return { ticker: t, fit, verdict: _verdict(fit) };
  });
}

function _verdict(fit) {
  if (fit >= 8) return 'Great fit';
  if (fit >= 6.5) return 'Strong fit';
  if (fit >= 5) return 'Moderate fit';
  return 'Weak fit';
}

// Stub dimension generator — deterministic placeholder until the real data layer is wired.
function _dims(ticker, profile) {
  const seed = [...ticker].reduce((s, ch) => s + ch.charCodeAt(0), 0);
  const r = (n) => 4 + ((seed * (n + 3)) % 60) / 10; // 4.0–10.0
  // profile fit nudged by risk alignment (the dominant, personal factor)
  const risk = Number(profile?.risk_score ?? 5);
  const pFit = Math.max(1, Math.min(10, r(1) - Math.abs(risk - 6) * 0.4));
  return { pFit, qual: r(2), mom: r(3), anal: r(4), earn: r(5), bal: r(6), ins: r(7) };
}
