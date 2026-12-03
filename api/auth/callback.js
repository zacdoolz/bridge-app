export default async function handler(req, res) {
  const { code, state } = req.query;
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  const appUrl = (process.env.APP_URL || `https://${req.headers.host}`).replace(/\/$/, '');
  const appSlug = process.env.GITHUB_APP_SLUG || 'bridge-site-publisher';

  if (!code) {
    return res.redirect(`${appUrl}/?auth_error=missing_code`);
  }

  let remember = false;
  try {
    if (state) {
      const parsed = JSON.parse(Buffer.from(String(state), 'base64url').toString('utf8'));
      remember = parsed.remember === '1';
    }
  } catch (_) {}

  try {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) {
      return res.redirect(`${appUrl}/?auth_error=token_exchange_failed`);
    }

    const token = tokenData.access_token;
    const maxAge = remember ? 60 * 60 * 24 * 30 : 60 * 60 * 8;
    const cookie = `bridge_gh_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${maxAge}`;
    res.setHeader('Set-Cookie', cookie);

    // Check if the user has installed the GitHub App on their account
    const instRes = await fetch('https://api.github.com/user/installations', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Bridge-App'
      }
    });

    if (instRes.ok) {
      const instData = await instRes.json();
      const installations = Array.isArray(instData.installations) ? instData.installations : [];
      if (installations.length === 0) {
        return res.redirect(`https://github.com/apps/${appSlug}/installations/new`);
      }
    }

    return res.redirect(`${appUrl}/`);
  } catch (err) {
    return res.redirect(`${appUrl}/?auth_error=callback_exception`);
  }
}
