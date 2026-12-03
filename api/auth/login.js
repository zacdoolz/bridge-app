import crypto from 'crypto';

export default function handler(req, res) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const appUrl = (process.env.APP_URL || `https://${req.headers.host}`).replace(/\/$/, '');

  if (!clientId) {
    return res.status(500).send('Missing GITHUB_CLIENT_ID environment variable.');
  }

  const remember = req.query && req.query.remember === '1' ? '1' : '0';
  const state = `${crypto.randomBytes(16).toString('hex')}.${remember}`;
  const isProd = appUrl.startsWith('https://');
  const cookieAttrs = [
    `bridge_oauth_state=${state}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=600',
    isProd ? 'Secure' : ''
  ].filter(Boolean).join('; ');

  res.setHeader('Set-Cookie', cookieAttrs);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${appUrl}/api/auth/callback`,
    state
  });

  if (req.query && req.query.prompt === 'select_account') {
    params.set('prompt', 'select_account');
  } else if (req.query && typeof req.query.login === 'string' && req.query.login.trim()) {
    params.set('login', req.query.login.trim());
  }

  res.writeHead(302, { Location: `https://github.com/login/oauth/authorize?${params.toString()}` });
  res.end();
}
