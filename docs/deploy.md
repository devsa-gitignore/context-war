# Deploying Context War

The graded endpoint is `POST /api/context-war` on the **Vercel URL**. Vercel forwards it to the Python API on a Hugging Face Space. Both steps below are one-time; after that, redeploying is one command each.

## 1. Backend on a Hugging Face Space (about 10 minutes, once)

1. Sign in at huggingface.co. Create a new Space: **SDK: Docker**, template **Blank**, visibility **Public**. The API must be public so the grader can call it without a token.
2. Create an access token with **write** permission (Settings > Access Tokens). Git asks for it instead of a password.
3. In the Space's **Settings > Variables and secrets**, add each LLM key you have as a **secret**. Names (all optional; missing ones are skipped):
   `GROQ_API_KEY`, `GEMINI_API_KEY`, `CEREBRAS_API_KEY`, `OPENROUTER_API_KEY`, `GITHUB_MODELS_TOKEN`, `CF_ACCOUNT_ID`, `CF_API_TOKEN`, `MISTRAL_API_KEY`, `SAMBANOVA_API_KEY`, `COHERE_API_KEY`.
4. From the repo root, add the Space as a git remote and push the backend folder:

   ```powershell
   git remote add space https://huggingface.co/spaces/<your-user>/<your-space>
   ```

   ```powershell
   git subtree push --prefix backend space main
   ```

   (`sh scripts/push_space.sh` runs the second command.) The Space builds the Docker image in a few minutes; build logs are on the Space page.
5. Check it, replacing the URL with your Space's:

   ```powershell
   curl.exe -s -X POST https://<your-user>-<your-space>.hf.space/api/context-war -H "content-type: application/json" --data "@backend/tests/fixtures/demo.json"
   ```

   Expected: `{"case_id":"CW-001","decision":"eligible","evidence":["D1","D3","D5"]}`

Before relying on the LLM fallback, open each provider's pricing page and confirm its free tier is still permanent and card-free and that the model id in `backend/config/providers.json` still exists. Set `"enabled": false` for any that changed. Cerebras starts disabled until checked.

## 2. Frontend on Vercel (about 5 minutes, once)

1. Import the GitHub repo in Vercel (framework: Next.js, root: repo root).
2. Environment variables:
   - `CONTEXT_WAR_API_URL` = `https://<your-user>-<your-space>.hf.space`
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (see section 3)
3. Deploy. `vercel.json` adds a daily cron that pings `/api/health`. A free Space sleeps only after a long idle period (about 48 hours at the time of writing), so one ping a day keeps it awake, and Vercel's free Hobby plan allows daily crons. On the judging day, call `/api/health` once beforehand so the first graded request does not wait for a cold start.
4. Check the graded URL:

   ```powershell
   curl.exe -s -X POST https://<your-app>.vercel.app/api/context-war -H "content-type: application/json" --data "@backend/tests/fixtures/demo.json"
   ```

## 3. Supabase (about 10 minutes, once)

1. Create a project at supabase.com.
2. Open **SQL Editor**, paste `supabase/migrations/0001_cases.sql`, run it.
3. Copy the project URL and the anon public key from **Project Settings > API** into Vercel (and `.env.local` for local development).
4. Under **Authentication > URL Configuration**, set the site URL to your Vercel URL and add `https://<your-app>.vercel.app/auth/callback` as a redirect URL.

## Redeploying later

- Backend: `git subtree push --prefix backend space main`
- Frontend: push to the branch Vercel deploys from (or run `vercel --prod`).
