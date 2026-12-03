function parseCookies(header = '') {
  return header.split(';').reduce((acc, part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      acc[k] = decodeURIComponent(v);
    }
    return acc;
  }, {});
}

export default async function handler(req, res) {
  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies.bridge_gh_token;

  if (!token) {
    return res.status(200).json({ authenticated: false });
  }

  try {
    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Bridge-App'
      }
    });

    if (!userRes.ok) {
      return res.status(200).json({ authenticated: false });
    }

    const user = await userRes.json();
    return res.status(200).json({
      authenticated: true,
      user: {
        login: user.login,
        name: user.name,
        avatar_url: user.avatar_url
      }
    });
  } catch (_) {
    return res.status(200).json({ authenticated: false });
  }
}
