const crypto = require('crypto');

function sanitizeProjectName(raw) {
  const base = String(raw || 'bridge-site')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42) || 'bridge-site';
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

async function resolveTeamId(token) {
  if (process.env.VERCEL_TEAM_ID) {
    return process.env.VERCEL_TEAM_ID.trim();
  }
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
      if (uData && uData.user && uData.user.defaultTeamId) {
        return uData.user.defaultTeamId;
      }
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
    return res.status(501).json({
      error: 'Direct Vercel Claim Launch is not configured on this Bridge server yet.'
    });
  }

  const { projectName, files, fileRefs: preUploadedRefs, envVars, returnUrl, gitRepo, isBuildApp } = req.body || {};
  const hasPreUploaded = Array.isArray(preUploadedRefs) && preUploadedRefs.length > 0;
  if (!hasPreUploaded && (!Array.isArray(files) || files.length === 0)) {
    return res.status(400).json({ error: 'No files provided for deployment.' });
  }

  const headers = { Authorization: `Bearer ${token}` };
  const teamId = await resolveTeamId(token);
  const teamSuffix = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
  const uniqueName = sanitizeProjectName(projectName);

  try {
    // 1. Use pre-uploaded fileRefs if provided, otherwise upload inline files
    const fileRefs = hasPreUploaded ? preUploadedRefs.slice() : [];
    for (const item of (hasPreUploaded ? [] : files)) {
      if (!item || !item.path || typeof item.contentBase64 !== 'string') continue;
      const buf = Buffer.from(item.contentBase64, 'base64');
      const sha = crypto.createHash('sha1').update(buf).digest('hex');

      const upRes = await fetch(`https://api.vercel.com/v2/files${teamSuffix}`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(buf.length),
          'x-vercel-digest': sha
        },
        body: buf
      });

      if (!upRes.ok && upRes.status !== 409) {
        const errText = await upRes.text();
        throw new Error(`File upload failed (${upRes.status}): ${errText.slice(0, 160)}`);
      }

      fileRefs.push({
        file: item.path.replace(/^\/+/, ''),
        sha,
        size: buf.length
      });
    }

    // 2. Try creating the project first so env vars can be attached before deployment
    let projectId = '';
    let depData = null;

    let gitConnected = false;
    let projRes;
    let projData = {};

    // Try connecting the GitHub repository behind the scenes first
    if (gitRepo && typeof gitRepo === 'string' && gitRepo.includes('/')) {
      projRes = await fetch(`https://api.vercel.com/v10/projects${teamSuffix}`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: uniqueName,
          gitRepository: { type: 'github', repo: gitRepo }
        })
      });
      projData = await projRes.json().catch(() => ({}));
      if (projRes.ok && projData.id) {
        gitConnected = true;
      }
    }

    // Fallback: create without gitRepository (e.g., third-party user repo not yet visible to host Vercel GitHub App)
    if (!gitConnected) {
      projRes = await fetch(`https://api.vercel.com/v10/projects${teamSuffix}`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: uniqueName })
      });
      projData = await projRes.json().catch(() => ({}));
    }

    if (projRes.ok && projData.id) {
      projectId = projData.id;
    } else {
      // Fallback: let POST /v13/deployments create the project implicitly
      const fallbackDepRes = await fetch(
        `https://api.vercel.com/v13/deployments${teamSuffix}${teamSuffix ? '&' : '?'}skipAutoDetectionConfirmation=1`,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: uniqueName,
            target: 'production',
            files: fileRefs,
            ...(isBuildApp ? {} : { projectSettings: { framework: null } })
          })
        }
      );
      const fallbackDepData = await fallbackDepRes.json().catch(() => ({}));
      if (!fallbackDepRes.ok || !fallbackDepData.url) {
        const msg = fallbackDepData?.error?.message || projData?.error?.message || 'Could not create Vercel project.';
        const code = fallbackDepData?.error?.code || projData?.error?.code || fallbackDepRes.status;
        throw new Error(`${msg} (${code}, team: ${teamId ? 'detected' : 'none'}). Check that VERCEL_TOKEN is scoped to Full Account or your Hobby team in Vercel Account Settings > Tokens.`);
      }
      depData = fallbackDepData;
      projectId = fallbackDepData.projectId || uniqueName;
    }

    // 2b. Best-effort disable Vercel SSO Deployment Protection so the live URL is publicly viewable
    if (projectId) {
      try {
        await fetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}${teamSuffix}`, {
          method: 'PATCH',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ssoProtection: null })
        });
      } catch (_) {}
    }

    // 3. Attach user-supplied environment variables directly to Vercel (never stored by Bridge)
    const cleanEnvs = Array.isArray(envVars)
      ? envVars
          .filter((e) => e && e.key && e.value)
          .map((e) => ({
            key: String(e.key).trim(),
            value: String(e.value),
            type: 'sensitive',
            target: ['production', 'preview']
          }))
      : [];

    if (cleanEnvs.length > 0 && projectId) {
      const envRes = await fetch(
        `https://api.vercel.com/v10/projects/${encodeURIComponent(projectId)}/env${teamSuffix}`,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(cleanEnvs)
        }
      );
      if (!envRes.ok) {
        const envErr = await envRes.text();
        throw new Error(`Could not save environment variables (${envRes.status}): ${envErr.slice(0, 160)}`);
      }
    }

    // 4. Trigger production deployment (if not already deployed in fallback, or redeploy with env vars)
    if (!depData || cleanEnvs.length > 0) {
      const depRes = await fetch(
        `https://api.vercel.com/v13/deployments${teamSuffix}${teamSuffix ? '&' : '?'}skipAutoDetectionConfirmation=1`,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: uniqueName,
            project: projectId,
            target: 'production',
            files: fileRefs,
            ...(isBuildApp ? {} : { projectSettings: { framework: null } })
          })
        }
      );
      depData = await depRes.json().catch(() => ({}));
      if (!depRes.ok || !depData.url) {
        throw new Error(depData?.error?.message || `Vercel deployment failed (${depRes.status}).`);
      }
    }

    // 5. Generate 24-hour Claim Deployments transfer code
    const transferRes = await fetch(
      `https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}/transfer-request${teamSuffix}`,
      {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      }
    );
    const transferData = await transferRes.json().catch(() => ({}));
    if (!transferRes.ok || !transferData.code) {
      throw new Error(transferData?.error?.message || `Deployment succeeded, but could not generate a Claim URL (${transferRes.status}).`);
    }

    const liveUrl = `https://${depData.url}`;
    const safeReturn = returnUrl || (process.env.APP_URL || `https://${req.headers.host}`);
    const claimUrl = `https://vercel.com/claim-deployment?code=${encodeURIComponent(transferData.code)}&returnUrl=${encodeURIComponent(safeReturn)}`;

    return res.status(200).json({
      ok: true,
      liveUrl,
      claimUrl,
      projectId,
      projectName: uniqueName,
      gitConnected
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Direct Vercel deployment failed.'
    });
  }
};
