export default function handler(req, res) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const appUrl = (process.env.APP_URL || `https://${req.headers.host}`).replace(/\/$/, '');
  const remember = req.query.remember === '1' ? '1' : '0';
  const switchAccount = req.query.switch === '1';

  if (!clientId) {
    return res.status(500).send('Missing GITHUB_CLIENT_ID environment variable.');
  }

  const statePayload = Buffer.from(JSON.stringify({ remember })).toString('base64url');
  const redirectUri = `${appUrl}/api/auth/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    state: statePayload
  });

  if (switchAccount) {
    params.set('prompt', 'select_account');
  }

  res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
}
