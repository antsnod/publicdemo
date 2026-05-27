-- Trading—Floor AI — database schema (Postgres / Supabase)
-- Run in the Supabase SQL editor. Row-level security notes at the bottom.

create table if not exists users (
  email           text primary key,
  name            text,
  stripe_customer text,
  plan            text default 'free',          -- 'free' | 'founding'
  plan_status     text default 'none',          -- 'active' | 'canceled' | 'past_due' | 'none'
  notif           jsonb default '{}'::jsonb,
  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);

create table if not exists profiles (
  email       text primary key references users(email) on delete cascade,
  archetype   text,
  risk_score  numeric,
  goal        text,
  blindspot   text,                              -- the #1 bias risk
  answers     jsonb default '{}'::jsonb,
  updated_at  timestamptz default now()
);

-- Holdings: RESEARCH ONLY. Never monitored, never the basis for buy/sell alerts.
create table if not exists holdings (
  email      text primary key references users(email) on delete cascade,
  tickers    text[] default '{}',
  updated_at timestamptz default now()
);

-- Compliance: recorded acknowledgment that this is research, not advice.
create table if not exists consents (
  id              bigserial primary key,
  email           text references users(email) on delete cascade,
  kind            text,                          -- 'research_not_advice'
  text_version    text,
  acknowledged_at timestamptz default now()
);

-- The behavioral data stream — the compounding moat.
create table if not exists events (
  id         bigserial primary key,
  email      text,
  event      text,
  payload    jsonb,
  created_at timestamptz default now()
);

-- Referrals: points ONLY on confirmed signup. Free-access value, no cash.
create table if not exists referrals (
  referred_email text primary key,
  referrer       text,
  status         text default 'invited',         -- 'invited' | 'confirmed'
  points         int default 0,                   -- 50 per confirmed; free-access only
  invited_at     timestamptz default now(),
  confirmed_at   timestamptz
);

-- Called by the Stripe webhook when a referred person actually pays/signs up.
create or replace function confirm_referral(referred_email text)
returns void language plpgsql as $$
begin
  update referrals
     set status = 'confirmed', confirmed_at = now(), points = 50
   where referrals.referred_email = confirm_referral.referred_email
     and status = 'invited';
end; $$;

-- SECURITY:
-- The API routes use the SERVICE key (server-side only) and bypass RLS.
-- If you later expose any table to the browser via the anon key, enable RLS:
--   alter table users enable row level security;
-- and add policies so a user can only read/write their own row.
