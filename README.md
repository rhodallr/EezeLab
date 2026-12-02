# EezeLab

EezeLab is an internal user-testing sandbox for UX researchers and designers. Upload a standalone HTML prototype (or a zipped bundle), write step-by-step participant tasks, and share a **time-limited, optionally passcode-protected** testing link. Participants use the prototype in a secure sandbox with a dockable task bar, and their task completions, answers and notes come back to your dashboard.

**Stack:** Next.js 14 (App Router) · Tailwind CSS · Lucide icons · Supabase (Postgres, Auth, Storage) · Vercel

---

## Contents

1. [Features](#features)
2. [Set up Supabase](#1-set-up-supabase)
3. [Run locally (optional)](#2-run-locally-optional)
4. [Push to GitHub](#3-push-to-github)
5. [Deploy on Vercel](#4-deploy-on-vercel)
6. [Finish auth settings](#5-finish-auth-settings-after-deploy)
7. [Apply Eeze branding](#applying-eeze-branding)
8. [How it works](#how-it-works)
9. [Project structure](#project-structure)
10. [Troubleshooting](#troubleshooting)

---

## Features

| Area | What you get |
| --- | --- |
| **Sign-in** | Email/password and Google OAuth. Password reset. Invite emails with a set-password flow. |
| **Team access** (`/dashboard/users`, also `/settings/users`) | Roles: **Owner**, **Admin**, **Researcher**, **Viewer**. Invite by email, change roles, revoke access, optionally delete the login account. |
| **Study builder** (`/dashboard/new`) | Drag-and-drop `.html` or `.zip` (with `index.html`). Title, internal notes, a task list you can reorder, an optional feedback question per task. |
| **Visibility & expiry** | Status: Draft / Active / Archived. Expire on a date, after *N* participant views, or never. Optional passcode (stored as a bcrypt hash). Regenerate the link to kill old copies. |
| **Dashboard** (`/dashboard`) | Table or grid view with status badges (Active / Expired / Hidden), a live expiry countdown, view counts and owner. Quick actions: copy link, show/hide, edit, preview, delete. |
| **Participant view** (`/test/[shareId]`) | Access gate, a branded “unavailable” screen, an intro, a full-viewport sandboxed prototype, and a collapsible task bar you can dock to any corner. Answers autosave. |
| **Responses** | Each study’s edit page lists participant sessions with completed tasks, answers, notes and final comments. |

### Role permissions

| | Owner | Admin | Researcher | Viewer |
| --- | :---: | :---: | :---: | :---: |
| View studies & responses | ✅ | ✅ | ✅ | ✅ |
| Create studies | ✅ | ✅ | ✅ | — |
| Edit / delete **own** studies | ✅ | ✅ | ✅ | — |
| Edit / delete **any** study, reassign owner | ✅ | ✅ | — | — |
| Invite people, change Researcher/Viewer roles | ✅ | ✅ | — | — |
| Grant the Admin role, change or remove Admins | ✅ | — | — | — |

The **first person to sign up becomes the Owner**. After that, **anyone with a confirmed `@eeze.com` email gets in automatically as a Researcher**, with no invite needed. People on other domains need an invite from an Owner or Admin; until then they see a “You don’t have access yet” screen.

To change the allowed domains or the default role, edit `allowed_signup_domains()` / `domain_default_role()` in `supabase/schema.sql` and run the file again.

---

## 1. Set up Supabase

1. Create a free project at [supabase.com](https://supabase.com) → **New project**. Save the database password somewhere safe.
2. When it’s ready, open **SQL Editor → New query**. Paste the whole of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. This creates:
   - the tables `users_access`, `studies`, `study_secrets`, `study_tasks` and `participant_sessions`
   - Row Level Security policies, triggers and helper functions
   - a **private** Storage bucket called `prototypes`, with its access policies

   You can safely run the file again later.
3. Go to **Project Settings → API** and copy these three values (you’ll need them in steps 2 and 4):
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon / public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** key → `SUPABASE_SERVICE_ROLE_KEY` ⚠️ This key is secret. Never share it or commit it to Git.
4. **Google sign-in (optional):**
   1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an **OAuth client ID** of type *Web application*.
   2. Under **Authorized redirect URIs**, add `https://<your-project-ref>.supabase.co/auth/v1/callback`.
   3. In Supabase, go to **Authentication → Sign In / Providers → Google**, turn it on, and paste the Client ID and Client Secret.
5. **Email (recommended for production):** Supabase’s built-in email sender is heavily rate-limited. For invites and password resets your team can rely on, add an SMTP provider under **Authentication → Emails → SMTP Settings** (Resend, Postmark, SendGrid and others work).

> **Tip:** For a closed internal tool, you can turn off **Confirm email** under *Authentication → Sign In / Providers → Email*. Invited people can then sign in as soon as they create their account.

---

## 2. Run locally (optional)

You need [Node.js 18.18 or newer](https://nodejs.org).

```bash
npm install
cp .env.example .env.local      # then fill in the values
npm run dev
```

Open http://localhost:3000, click **Create an account**, and sign up. As the first user, you’ll become the **Owner**.

Your `.env.local` file should contain:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
EEZELAB_SIGNING_SECRET=<output of: openssl rand -base64 32>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

For local sign-in, add `http://localhost:3000/**` to the Supabase redirect URLs (see [step 5](#5-finish-auth-settings-after-deploy)).

---

## 3. Push to GitHub

**Using the GitHub website (no terminal):**

1. Go to [github.com/new](https://github.com/new) and create a **private** repository called `eezelab`. Don’t add a README.
2. On the empty repo page, click **uploading an existing file**.
3. Drag in **everything inside** the `eezelab` folder: `app`, `components`, `lib`, `public`, `styles`, `supabase`, and all the files at the top level, including `.gitignore`, `.env.example` and `.eslintrc.json`.
   - Do **not** upload `node_modules`, `.next` or any `.env.local` file.
   - Files whose names start with a dot are hidden on macOS by default. Press **⌘ + Shift + .** in Finder to show them.
4. Click **Commit changes**.

**Using the terminal:**

```bash
git init
git add .
git commit -m "EezeLab initial commit"
git branch -M main
git remote add origin https://github.com/<you>/eezelab.git
git push -u origin main
```

---

## 4. Deploy on Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and import your `eezelab` GitHub repository. Vercel detects Next.js automatically, so you don’t need to change any build settings.
2. Before you click Deploy, open **Environment Variables** and add:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | from Supabase |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` *or* `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from Supabase |
   | `SUPABASE_SECRET_KEY` *or* `SUPABASE_SERVICE_ROLE_KEY` | from Supabase (secret) |
   | `EEZELAB_SIGNING_SECRET` | a long random string, e.g. from `openssl rand -base64 32` or a password generator |
   | `NEXT_PUBLIC_SITE_URL` | your production URL, e.g. `https://eeze-lab.vercel.app` (optional on Vercel) |

   > If you connected Supabase through the **Supabase ↔ Vercel integration**, the Supabase variables are added automatically. You only need to add `EEZELAB_SIGNING_SECRET` and `NEXT_PUBLIC_SITE_URL`.
   >
   > **Changed a variable? Redeploy.** Values starting with `NEXT_PUBLIC_` are baked in when the site is built, so a change only takes effect after a new deployment. Until the Supabase variables are set, the site shows a “Finish connecting Supabase” screen that lists what’s missing.

3. Click **Deploy**. From now on, every push to `main` redeploys automatically.

---

## 5. Finish auth settings (after deploy)

In Supabase, go to **Authentication → URL Configuration**:

- **Site URL:** `https://your-app.vercel.app`
- **Redirect URLs:** add
  - `https://your-app.vercel.app/**`
  - `http://localhost:3000/**` (only if you run locally)

Then open your Vercel URL and sign up. The first account becomes the Owner. Go to **Team** to invite everyone else.

---

## Applying Eeze branding

All visual identity lives in **one file**: [`styles/brand-tokens.css`](styles/brand-tokens.css). Every colour, font, corner radius and shadow in the app reads from these CSS variables through Tailwind (`bg-brand`, `text-ink`, `border-line` and so on).

1. **Colours.** Replace each value marked `PLACEHOLDER` with the matching Eeze token from `eeze-skills/plugins/eeze-branding/README.md`. Write colours as RGB channels: `#635BFF` becomes `99 91 255`.
2. **Typography.** Change `--font-brand` / `--font-display` to the Eeze typefaces, and swap the Google Fonts `@import` at the top of `app/globals.css` for the official font CSS (or self-hosted `@font-face` rules).
3. **Logo.** Replace `public/brand/eeze-logo.svg` (wordmark) and `public/brand/eeze-mark.svg` (square mark, also used as the favicon and in the task bar) with the official files. Keep the same file names.

No component code needs to change.

---

## How it works

### Upload & storage
Files upload straight from the browser to the private Supabase Storage bucket `prototypes`, at `<study-id>/v<timestamp>/…`. This avoids Vercel’s request-size limits. A `.zip` is unpacked in the browser: a single shared top-level folder is stripped, and the entry page is the shallowest `index.html` (or the only HTML file). When you replace a file, the new version uploads first and the old one is deleted afterwards.

### Participant access gate
`/test/[shareId]` checks, in this order: the link exists → status is **Active** → a prototype is attached → it’s not past its expiry date → the view limit hasn’t been reached → the passcode is correct (if one is set). When the participant clicks **Start**, the Postgres function `start_participant_session` re-checks everything inside a row lock. It then increments `view_count` and creates a `participant_sessions` row, so two people can never take the last slot at the same time. Reloading the page resumes the same session without counting another view.

### Secure rendering
- The prototype loads from `/api/render/[shareId]?t=<token>`. The token is a short-lived HMAC-signed capability, issued only after the participant passes the gate (or to a signed-in team member for **Preview**). The route re-checks the study’s status and expiry on every request, then streams the file from private storage with `Content-Type: text/html`.
- The iframe is sandboxed **without** `allow-same-origin`. The route also sends `Content-Security-Policy: sandbox …; frame-ancestors 'self'`, so uploaded HTML can never read EezeLab cookies, sessions or APIs, even if someone opens the URL directly.
- In that sandbox, `localStorage`, `sessionStorage` and `document.cookie` would normally throw errors, so EezeLab injects a small in-memory replacement. `localStorage` also survives navigation between pages inside multi-page prototypes.
- Relative assets in zipped bundles (CSS, JS, images, extra pages) resolve through `/api/render/[shareId]/f/[token]/…` with the same checks.

### Security notes
- Every table uses Row Level Security. Team-management writes go through `/api/users`, which uses the service role key after checking your role on the server.
- Passcodes are bcrypt-hashed (`pgcrypto`) in `study_secrets`, a table with no client policies.
- A database trigger stops clients from changing `view_count`, `has_passcode`, `share_id` or `created_by` directly.
- Wrong passcodes get an artificial delay. For high-security studies, also add a rate limit (e.g. the Vercel Firewall) on `/api/test/*/verify`.

---

## Project structure

```
app/
  layout.jsx, globals.css, page.jsx, not-found.jsx
  login/page.jsx                          sign in / sign up / reset
  auth/callback/route.js                  OAuth + email-link handler
  auth/set-password/page.jsx              invite & reset landing
  auth/signout/route.js
  dashboard/layout.jsx                    auth + role gate, navbar
  dashboard/page.jsx                      studies table/grid
  dashboard/new/page.jsx                  create study
  dashboard/edit/[id]/page.jsx            edit, share link, responses
  dashboard/users/page.jsx                team & roles
  test/[shareId]/page.jsx                 participant view
  api/render/[shareId]/route.js           serves entry HTML
  api/render/[shareId]/f/[token]/[...path]/route.js   serves bundle assets
  api/test/[shareId]/verify/route.js      passcode check
  api/test/[shareId]/session/route.js     start/resume + autosave
  api/users/route.js                      invite / role / revoke
components/
  Navbar, TaskOverlay, StudyForm, TestWorkspace, PasscodeGate,
  UnavailableScreen, StatusBadge, Logo, AccessProvider, ui
lib/
  supabase/client.js, supabase/server.js, supabase/middleware.js
  availability.js, signing.js, serve-prototype.js, render-html.js,
  prototype-upload.js, mime.js, sandbox.js, format.js, storage-constants.js
styles/brand-tokens.css                   ← Eeze brand tokens
supabase/schema.sql                       ← run once in Supabase
middleware.js                             session refresh + route guard
```

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| **“You don’t have access yet” after signing up** | Your email isn’t on the team. Ask an Owner or Admin to invite that exact address. If you’re setting up a brand-new project and this happens to the first user, make sure you ran `schema.sql` *before* signing up. Running it again backfills the Owner. |
| **Google sign-in returns to `/login` with an error** | Check that the Google redirect URI is `https://<ref>.supabase.co/auth/v1/callback`, and that your Vercel URL is in Supabase **Redirect URLs**. |
| **Invite email never arrives** | The built-in Supabase mailer is rate-limited, so set up custom SMTP. Invitees can also just go to `/login` → **Create an account** with the invited email. |
| **Upload fails with “row-level security”** | Your role is Viewer, or you’re editing someone else’s study as a Researcher. |
| **Prototype looks unstyled (zip uploads)** | Make sure assets use *relative* paths (`css/app.css`, not `/css/app.css`). Paths that start with `/` point at the EezeLab site root, not your bundle. |
| **“Link expired” inside the prototype** | Render tokens last 12 hours. Reloading the study page issues a fresh one, and the participant keeps their session. |
| **Build fails on Vercel with a Supabase error** | One of the environment variables is missing. Add it in **Vercel → Settings → Environment Variables**, then redeploy. |
