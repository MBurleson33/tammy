// api/admin-auth.js — checks the admin password (and optionally changes it).
import { configured, checkPassword, setPassword } from './_admin.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!configured()) return res.status(500).json({ ok: false, error: 'Server misconfigured: SUPABASE_SERVICE_KEY is not set' });

  const { password, newPassword } = req.body || {};
  if (!password) return res.status(400).json({ ok: false, error: 'Password required' });

  try {
    if (!(await checkPassword(password))) {
      return res.status(401).json({ ok: false, error: 'Incorrect password' });
    }
    if (newPassword) {
      if (String(newPassword).length < 8) return res.status(400).json({ ok: false, error: 'Password must be at least 8 characters' });
      if (!(await setPassword(newPassword))) return res.status(500).json({ ok: false, error: 'Failed to update password' });
      return res.status(200).json({ ok: true, updated: true });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Could not verify password' });
  }
}
