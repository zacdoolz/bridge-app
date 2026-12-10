const crypto = require('crypto');

async function resolveTeamId(token) {
  if (process.env.VERCEL_TEAM_ID) return process.env.VERCEL_TEAM_ID.trim();
  const headers = { Authorization: `Bearer ${token}` };
  try {
    const tRes = await fetch('https://api.vercel.com/v2/teams', { headers });
    if (tRes.ok) {
      const tData = await tRes.json();
      if (tData && Array.isArray(tData.teams) && tData.teams.length > 0 && tData.teams[0].id) {
        return tData.teams[0].id;
      }
    }
  } catch (_) {}
  try {
    const uRes = await fetch('https://api.vercel.com/v2/user', { headers });
    if (uRes.ok) {
      const uData = await uRes.json();
      if (uData && uData.user && uData.user.defaultTeamId) return uData.user.defaultTeamId;
    }
  } catch (_) {}
  return '';
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const token = process.env.VERCEL_TOKEN;
  if (!token) {
    return res.status(501).json({ error: 'Direct Vercel Claim Launch is not configured.' });
  }
  const { path: filePath, contentBase64 } = req.body || {};
  if (!filePath || typeof contentBase64 !== 'string') {
    return res.status(400).json({ error: 'Missing file path or content.' });
  }

  try {
    const teamId = await resolveTeamId(token);
    const teamSuffix = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
    const buf = Buffer.from(contentBase64, 'base64');
    const sha = crypto.createHash('sha1').update(buf).digest('hex');

    const upRes = await fetch(`https://api.vercel.com/v2/files${teamSuffix}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(buf.length),
        'x-vercel-digest': sha
      },
      body: buf
    });

    if (!upRes.ok && upRes.status !== 409) {
      const errText = await upRes.text();
      throw new Error(`File upload failed for ${filePath} (${upRes.status}): ${errText.slice(0, 160)}`);
    }

    return res.status(200).json({
      ok: true,
      file: filePath.replace(/^\/+/, ''),
      sha,
      size: buf.length
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'File upload failed.' });
  }
};
