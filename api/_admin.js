// api/_admin.js — shared helpers for the admin endpoints (not a route: Vercel skips files starting with "_").
// The Supabase service key lives ONLY in Vercel env vars (SUPABASE_URL, SUPABASE_SERVICE_KEY). Never hardcode it.
import crypto from 'crypto';

export const SUPABASE_URL = process.env.SUPABASE_URL || 'https://nzqdmsbxwghkqowajmvs.supabase.co';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

export function configured() {
  return !!SERVICE_KEY;
}

// Works with both the old JWT service_role key and the new sb_secret_ keys
// (new keys go in the apikey header only, not as a Bearer token).
export function keyHeaders() {
  const h = { apikey: SERVICE_KEY };
  if (SERVICE_KEY && SERVICE_KEY.startsWith('eyJ')) h.Authorization = `Bearer ${SERVICE_KEY}`;
  return h;
}

export function sb(path, opts = {}) {
  return fetch(`${SUPABASE_URL}${path}`, {
    ...opts,
    headers: { ...keyHeaders(), ...(opts.headers || {}) },
  });
}

// Passwords are stored as "scrypt$<salt>$<hash>". Older plain-text values still work once,
// then get upgraded to a hash automatically on the next successful login.
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function matches(stored, pw) {
  if (typeof stored !== 'string' || !pw) return false;
  if (stored.startsWith('scrypt$')) {
    const [, salt, hash] = stored.split('$');
    const test = crypto.scryptSync(String(pw), salt, 64).toString('hex');
    return same(test, hash);
  }
  return same(stored, pw);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Returns true/false. Slows down wrong guesses so password guessing is impractical.
export async function checkPassword(pw) {
  if (!pw || !configured()) return false;
  const r = await sb('/rest/v1/settings?key=eq.admin_password&select=value');
  if (!r.ok) return false;
  const rows = await r.json();
  const stored = rows && rows[0] && rows[0].value;
  if (!matches(stored, pw)) {
    await sleep(1000);
    return false;
  }
  if (!stored.startsWith('scrypt$')) await setPassword(pw); // one-time upgrade to hashed
  return true;
}

export async function setPassword(pw) {
  const r = await sb('/rest/v1/settings?key=eq.admin_password', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ value: hashPassword(pw) }),
  });
  return r.ok;
}
