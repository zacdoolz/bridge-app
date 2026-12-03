function parseCookies(header) {
  const out = {};
  (header || '').split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  });
  return out;
}

export default async function handler(req, res) {
  const { code, state } = req.query || {};
  const cookies = parseCookies(req.headers.cookie);

  if (!code || !state || state !== cookies.bridge_oauth_state) {
    return res.status(400).send('Invalid or expired GitHub sign-in state. Please try signing in again.');
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  const appUrl = (process.env.APP_URL || `https://${req.headers.host}`).replace(/\/$/, '');

  if (!clientId || !clientSecret) {
    return res.status(500).send('Missing GITHUB_CLIENT_ID or GITHUB_CLIENT_SECRET environment variables.');
  }

  const tokenResp = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: `${appUrl}/api/auth/callback`
    })
  });

  const tokenData = await tokenResp.json();
  if (!tokenResp.ok || !tokenData.access_token) {
    return res.status(401).send(tokenData.error_description || 'Could not complete GitHub sign-in.');
  }

  const remember30Days = String(state).endsWith('.1');
  const maxAge = remember30Days ? 2592000 : 28800; // 30 days vs 8 hours
  const isProd = appUrl.startsWith('https://');
  const secureFlag = isProd ? 'Secure; ' : '';

  res.setHeader('Set-Cookie', [
    `bridge_gh_token=${encodeURIComponent(tokenData.access_token)}; Path=/; HttpOnly; SameSite=Lax; ${secureFlag}Max-Age=${maxAge}`,
    `bridge_oauth_state=; Path=/; HttpOnly; SameSite=Lax; ${secureFlag}Max-Age=0`
  ]);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(`<!DOCTYPE html><html><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;color:#111113;">
    <p>Signed in! Returning to Bridge…</p>
    <script>
      if (window.opener) {
        window.opener.postMessage({ source: 'bridge-oauth', ok: true }, window.location.origin);
        window.close();
      } else {
        window.location.replace('/');
      }
    </script>
  </body></html>`);
}
