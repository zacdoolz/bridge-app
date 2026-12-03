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

const ALLOWED_ENDPOINT = /^(\/user\/repos(\?[A-Za-z0-9_=&%.-]+)?|\/repos\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(\/(contents\/.+|pages))?(\?[A-Za-z0-9_=&%.-]+)?)$/;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const cookies = parseCookies(req.headers.cookie);
  const token = cookies.bridge_gh_token;
  if (!token) {
    return res.status(401).json({ message: 'Not signed in with GitHub' });
  }

  const { endpoint, method, body } = req.body || {};
  const verb = String(method || 'GET').toUpperCase();

  if (!endpoint || !ALLOWED_ENDPOINT.test(endpoint) || !['GET', 'POST', 'PUT'].includes(verb)) {
    return res.status(400).json({ message: 'Disallowed GitHub API request' });
  }

  try {
    const ghResp = await fetch(`https://api.github.com${endpoint}`, {
      method: verb,
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });

    const text = await ghResp.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch (_) { data = { message: text }; }

    return res.status(ghResp.status).json(data);
  } catch (err) {
    return res.status(502).json({ message: err.message || 'GitHub request failed' });
  }
}
