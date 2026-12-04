// api/admin-db.js — every admin edit goes through here, so the database no longer has to let
// the public key write. The browser sends the admin password in x-admin-password; we check it,
// then do the edit with the service key.
//
// Body: { path: "products?id=eq.5", method: "PATCH", body: {...}, prefer: "return=minimal" }
//   or  { upload: "product-123.jpg" }  → returns a one-time signed URL to upload an image to.
import { SUPABASE_URL, configured, checkPassword, sb } from './_admin.js';

const TABLES = /^(testimonials|products|content_blocks)(\?[^#\s]*)?$/;
const METHODS = new Set(['GET', 'POST', 'PATCH', 'DELETE']);
const BUCKET = 'product-images';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!configured()) return res.status(500).json({ error: 'Server misconfigured: SUPABASE_SERVICE_KEY is not set' });
  if (!(await checkPassword(req.headers['x-admin-password']))) {
    return res.status(401).json({ error: 'Not signed in' });
  }

  const b = req.body || {};

  try {
    if (b.upload) {
      const name = String(b.upload);
      if (!/^[\w-]+\.(jpe?g|png|webp|gif|avif)$/i.test(name)) return res.status(400).json({ error: 'Bad file name' });
      const r = await sb(`/storage/v1/object/upload/sign/${BUCKET}/${name}`, {
        method: 'POST',
        headers: { 'x-upsert': 'true' },
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.url) return res.status(500).json({ error: 'Could not prepare upload' });
      return res.status(200).json({ url: `${SUPABASE_URL}/storage/v1${d.url}` });
    }

    const path = String(b.path || '');
    const method = String(b.method || 'GET').toUpperCase();
    if (!TABLES.test(path) || !METHODS.has(method)) return res.status(400).json({ error: 'Not allowed' });

    const r = await sb(`/rest/v1/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Prefer: b.prefer === 'return=minimal' ? 'return=minimal' : 'return=representation' },
      body: method === 'GET' || method === 'DELETE' || b.body === undefined ? undefined : JSON.stringify(b.body),
    });
    const text = await r.text();
    res.status(r.status);
    res.setHeader('Content-Type', 'application/json');
    return res.send(text || (r.ok ? '[]' : '{"error":"Request failed"}'));
  } catch (err) {
    return res.status(500).json({ error: 'Request failed' });
  }
}
