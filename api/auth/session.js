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
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies.bridge_gh_token;

  if (!token) {
    return res.status(200).json({ authenticated: false });
  }

  try {
    const ghResp = await fetch('https://api.github.com/user', {
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28'
      }
    });

    if (!ghResp.ok) {
      return res.status(200).json({ authenticated: false });
    }

    const user = await ghResp.json();
    return res.status(200).json({
      authenticated: true,
      user: {
        login: user.login,
        name: user.name || user.login,
        avatar_url: user.avatar_url || ''
      }
    });
  } catch (_) {
    return res.status(200).json({ authenticated: false });
  }
}
