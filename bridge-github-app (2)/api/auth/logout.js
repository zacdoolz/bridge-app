export default function handler(req, res) {
  const appUrl = (process.env.APP_URL || `https://${req.headers.host}`).replace(/\/$/, '');
  const secureFlag = appUrl.startsWith('https://') ? 'Secure; ' : '';
  res.setHeader('Set-Cookie', `bridge_gh_token=; Path=/; HttpOnly; SameSite=Lax; ${secureFlag}Max-Age=0`);
  res.status(200).json({ ok: true });
}
