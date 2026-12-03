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
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies.bridge_gh_token;
  if (!token) {
    return res.status(401).json({ error: 'Not signed in to GitHub.' });
  }

  const { path, method = 'GET', body } = req.body || {};
  if (!path || typeof path !== 'string' || !path.startsWith('/')) {
    return res.status(400).json({ error: 'Invalid GitHub API path.' });
  }

  try {
    const ghRes = await fetch(`https://api.github.com${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'Bridge-App'
      },
      ...(body && method !== 'GET' ? { body: JSON.stringify(body) } : {})
    });

    const text = await ghRes.text();
    let json;
    try {
      json = text ? JSON.parse(text) : {};
    } catch (_) {
      json = { raw: text };
    }

    return res.status(ghRes.status).json(json);
  } catch (err) {
    return res.status(502).json({ error: 'GitHub request failed.' });
  }
}
