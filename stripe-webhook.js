// /api/stripe-webhook.js — Stripe → us. Turns a completed payment into a member.
// Env vars: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, plus Supabase creds.
// In Stripe dashboard: add endpoint https://trading-floor.ai/api/stripe-webhook
// listening for checkout.session.completed, customer.subscription.deleted,
// invoice.payment_failed.
//
// IMPORTANT: Vercel must NOT parse the body (Stripe needs the raw bytes to verify
// the signature). The config export below disables body parsing.

import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

export const config = { api: { bodyParser: false } };

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

function rawBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    const body = await rawBody(req);
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).send(`Webhook signature failed: ${err.message}`);
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const s = event.data.object;
        const email = (s.customer_details?.email || s.customer_email || '').toLowerCase();
        if (email) {
          await db.from('users').upsert({
            email,
            stripe_customer: s.customer,
            plan: 'founding',
            plan_status: 'active',
            updated_at: new Date().toISOString(),
          }, { onConflict: 'email' });
          // Confirm any referral tied to this signup → award the referrer (free-access points only)
          await db.rpc('confirm_referral', { referred_email: email }).catch(() => {});
        }
        break;
      }
      case 'customer.subscription.deleted':
        await db.from('users').update({ plan_status: 'canceled' })
          .eq('stripe_customer', event.data.object.customer);
        break;
      case 'invoice.payment_failed':
        await db.from('users').update({ plan_status: 'past_due' })
          .eq('stripe_customer', event.data.object.customer);
        break;
    }
    return res.status(200).json({ received: true });
  } catch (e) {
    return res.status(500).json({ error: 'handler failed' });
  }
}
