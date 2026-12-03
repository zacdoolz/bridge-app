export default function handler(req, res) {
  res.setHeader(
    'Set-Cookie',
    'bridge_gh_token=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0'
  );
  return res.status(200).json({ ok: true });
}
