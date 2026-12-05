# ScriptsForExe.net

A dark, responsive Roblox Lua script library and creator-community frontend built with React, Vite, TypeScript, and Supabase.

## Run locally

```powershell
npm install
npm run dev
```

Vite serves separate pages at `/index.html`, `/login.html`, `/profile.html`, `/upload.html`, `/script.html?id=<script-id>`, `/admin.html`, `/ban.html`, `/warn.html`, `/lockdown.html`, `/rules.html`, `/terms.html`, and `/privacy.html`. Script detail URLs use a shared HTML entry with a unique script ID; new uploads redirect to their own detail URL. There is no bundled or fabricated script content. Until Supabase is configured, the library shows an empty state and explains what is needed to load real public scripts.

## Connect Supabase

1. Create a Supabase project.
2. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL editor. It is safe to rerun to reapply policies and API-role grants.
3. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Restart the Vite server.

If your project already had the earlier schema installed, run [`supabase/upgrade-community-features.sql`](./supabase/upgrade-community-features.sql) in the SQL editor to add the profile banner column, feedback table, and profile image bucket/policies without rebuilding existing tables.

For an existing project, run [`supabase/upgrade-admin-moderation.sql`](./supabase/upgrade-admin-moderation.sql) in the SQL editor to install moderation fields, private positive messages, warning-removal requests, site lockdown controls, script visibility controls, and RLS protections. New projects get these from `supabase/schema.sql`.

If the schema has already been created and Supabase reports `permission denied for table ...`, either rerun the full schema or run [`supabase/grant-api-table-permissions.sql`](./supabase/grant-api-table-permissions.sql) in the SQL editor. These grants allow the client API roles to reach the tables; RLS policies continue to control which rows and operations each user can access.

Email confirmations redirect to the current site's `/login.html`. In Supabase Authentication URL Configuration, set the production Site URL and allow the deployed site's `/login.html` redirect URL (and your local development URL if needed).

With valid credentials, the app loads public scripts and enables Supabase email/password authentication, publishing, comments, likes/dislikes, favorites, working-status polls, profile icon/banner uploads, owner-only script deletion, script and comment reports, and role-protected admin pages. Submitted reports appear in the admin dashboard for review. Account bans are enforced by the site session guard and RLS. Admins can send a warning, a private positive message, or both, review warning-removal requests, and enable a custom-message site lockdown; positive messages never appear on profiles. Lockdown blocks non-admin site access while preserving admin access to disable it. No Edge Function or browser service-role key is required. The SQL schema enables RLS and protects moderation fields from client-side changes. After the designated account signs up, run [`supabase/grant-initial-admin.sql`](./supabase/grant-initial-admin.sql) in the Supabase SQL editor to create its profile if needed and grant administrator access. Never expose a service-role key in frontend code or `.env` variables prefixed with `VITE_`.

## Scope and moderation

This project is intended for original, readable Roblox Lua examples and learning resources. It does not provide executor or exploit distribution. Supabase credentials and project configuration are required for script browsing and persistent account and community actions.

Readable code is required: obfuscated, packed, encoded, or intentionally unreadable scripts are not allowed. Site graphics live in `public/assets/`; replace `brand-icon.svg` with your provided brand icon when ready.

The SQL schema includes profiles, categories, scripts, likes, working-status feedback, saved scripts, comments, comment likes, reports, and notifications. User-uploaded profile images are restricted by file type, size, bucket, and per-user storage path.

Script uploads can include an optional JPG, PNG, WebP, or GIF cover image up to 5 MB. Images are stored under the uploader's profile-media path and displayed on public library cards.
