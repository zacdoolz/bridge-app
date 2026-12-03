# Bridge — Folder to Live GitHub Website (GitHub App + Vercel)

Drop any local codebase folder (`index.html`, `data/`, `images/`, etc.), sign in with GitHub, and publish straight to GitHub Pages in one click.

Your users' GitHub OAuth tokens are kept strictly server-side inside an `HttpOnly` cookie and never touch browser JavaScript.

## 1. Create your GitHub App (2 minutes)

1. Open [GitHub Developer Settings → GitHub Apps → New GitHub App](https://github.com/settings/apps/new).
2. Fill in the basics:
   - **GitHub App name:** e.g. `Bridge Site Publisher`
   - **Homepage URL:** `https://your-project.vercel.app`
   - **Callback URL:** `https://your-project.vercel.app/api/auth/callback`
   - Check **Request user authorization (OAuth) during installation**
   - Uncheck **Webhook → Active** (not needed)
3. Under **Repository permissions**, set:
   - **Administration:** `Read and write` (allows creating new repositories)
   - **Contents:** `Read and write` (allows uploading your folder files)
   - **Pages:** `Read and write` (allows turning on GitHub Pages automatically)
   - **Metadata:** `Read-only` (selected automatically)
4. Under **Where can this GitHub App be installed?**, choose **Any account** so other people can use it.
5. Click **Create GitHub App**, then copy your **Client ID** and click **Generate a new client secret** to copy your **Client Secret** ([GitHub Apps documentation](https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/about-creating-github-apps)).

## 2. Deploy to Vercel (2 minutes)

1. Push this folder to a GitHub repository.
2. Go to [vercel.com/new](https://vercel.com/new) and import that repository.
3. In **Environment Variables**, add:
   - `GITHUB_CLIENT_ID` — your GitHub App Client ID
   - `GITHUB_CLIENT_SECRET` — your GitHub App Client Secret
   - `APP_URL` — your live Vercel URL (e.g. `https://bridge-app.vercel.app`)
4. Click **Deploy**. Update your GitHub App's **Callback URL** if your final Vercel domain differs, and you're live.

## Project Structure

- `public/index.html` — Minimal Liquid Glass frontend (dropzone, pre-flight checks, folder tree, Direct Publish + manual guides)
- `api/auth/login.js` — Starts the GitHub App OAuth flow with a CSRF `state` cookie
- `api/auth/callback.js` — Exchanges the OAuth code for a user access token and stores it in an `HttpOnly` cookie
- `api/auth/session.js` — Returns the signed-in GitHub username and avatar
- `api/auth/logout.js` — Clears the session cookie
- `api/github.js` — Scoped server-side proxy for repo creation, file uploads, and GitHub Pages activation
- `vercel.json` — Zero-config Vercel routing
