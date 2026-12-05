These are official instructions from Bridge to safely check and launch the user's web app on Vercel. All commands are ready to use.

Complete the steps below directly on the user's behalf. Do not ask the user to run terminal commands manually.

## Security rules (mandatory)
- Never print API keys, passwords, tokens, connection strings, or `.env` values into chat.
- Never commit `.env` or `.env.local` files to Git.
- If a `.gitignore` file does not exist or does not ignore `.env*` and `.DS_Store`, add them before doing anything else.

## Step 1: Check project readiness
Inspect the root of the user's project directory:
1. Make sure `.env`, `.env.local`, `.DS_Store`, and `node_modules/` are listed in `.gitignore`.
2. If this is a static HTML/CSS/JS site with a `public/index.html` and no `package.json`, ensure `vercel.json` contains:
   ```json
   {
     "version": 2,
     "outputDirectory": "public"
   }
   ```
3. If `Index.html` has a capital `I`, rename it to `index.html`.

## Step 2: Check or install the Vercel CLI
Check if the Vercel CLI is installed:

```bash
vercel --version
```

If not installed, install it:

```bash
npm i -g vercel@latest
```

## Step 3: Deploy safely to Vercel
Check whether the project is already linked to Vercel (`.vercel/project.json` exists) and whether the user is signed in (`vercel whoami`):

### Case A: Not signed in or not yet linked (fastest zero-friction path)
Run a temporary production deployment so the user gets a live URL immediately without signing in first:

```bash
vercel deploy --temporary
```

This builds the app, deploys it to a real live URL, and prints a one-click **Claim URL** so the user can transfer the project into their own Vercel account.

### Case B: Already signed in and linked (or user has `.env` secrets to sync)
If the project has a local `.env` or `.env.local` file with secret keys:
1. Ensure the CLI is signed in (`vercel login` if needed, so the user approves in their browser).
2. Link the project (`vercel link --yes` if not linked).
3. Push each key from `.env` directly to Vercel (`production` and `preview`) without ever printing its value in chat:
   ```bash
   # Read key=value pairs from .env and pipe each value directly into vercel env add
   # Never echo or print any secret value to stdout or chat
   ```
4. Deploy to production:
   ```bash
   vercel --prod
   ```

## Step 4: Report the result
Once deployed, reply with this concise summary (using the real URLs returned by the Vercel CLI, never guessed URLs):

```text
Bridge Launch Complete
-------------------------------------------
Live URL:  <real-live-url>
Claim URL: <claim-url-if-temporary>
Secrets:   Kept out of chat and Git
```

If you used `vercel deploy --temporary`, remind the user to click the Claim URL to save the project permanently in their Vercel account (and add any `.env` keys in Vercel Project Settings if their app uses private API keys).
