# ScriptsForExe.net

A dark, responsive Roblox Lua script library and creator-community frontend built with React, Vite, TypeScript, and Supabase.

## Run locally

```powershell
npm install
npm run dev
```

Vite serves clean routes at `/` (or `/home`), `/explore`, `/creators`, `/executors`, `/obfuscator`, `/login`, `/completed`, `/info`, `/reset-password`, `/dashboard`, `/settings`, `/uploads`, `/analytics`, `/profile`, `/upload`, `/upload-key`, `/key?id=<key-id>`, `/script?id=<script-id>`, `/admin`, `/ban`, `/warn`, `/lockdown`, `/rules`, `/terms`, and `/privacy`. Legacy `.html` URLs normalize in the browser to their clean equivalents. For production static hosting, configure a fallback that serves `/index.html` for these extensionless routes. The home page shows 50 scripts, while Explore searches the larger library, ranked by admin-selected trending status and views. Creators lets users search public profiles and follow or unfollow creators. Executors displays third-party status information from WEAO, not a guarantee of safety. The obfuscator processes Lua locally in the browser using a reversible encoding; its output requires a runtime with `loadstring` support and is not encryption. The signed-in dashboard shows recent uploads and live totals, with shortcuts to `/uploads` (search, filter, edit, and delete your own scripts), `/analytics` (views and likes per script), `/settings` (profile, account security, and deletion), and the admin panel when authorized. Upload activity refreshes automatically while the page is visible and can also be refreshed manually; analytics show stored totals, not a historical chart. Script detail URLs use a shared route with a unique script ID; new uploads redirect to their own detail URL. There is no bundled or fabricated script content. Until Supabase is configured, the library shows an empty state and explains what is needed to load real public scripts.

Home and Explore feature a 2027 New Year greeting and animated fireworks. Visitors can pause or play the fireworks; a reduced-motion preference shows a static version instead.

`/executor` is the Sphere executor page, with its current version, latest-release download button, an Updates tab at `/executor#updates`, and an FAQ at `/executor#faq`. The interactive 3D preview shows Sphere's light and dark home screens, clients, accounts, and script hub. Drag to tilt a screenshot, use the arrows or thumbnails to switch images, and reset the angle at any time. The download warns that use is at your own risk. The separate `/executors` directory still displays third-party WEAO statuses, and `/executor?id=<executor-id>` still opens each WEAO entry's details.

## Sphere releases

The public version endpoint is `https://www.scriptsforexe.net/executor/version.json`. It returns only `{"version":"v.1.00.004"}` (the current release), with `Content-Type: application/json`, `Cache-Control: public, max-age=60`, and public CORS. The website and endpoint share the same origin; CORS also allows other origins to read it. For each release, update the `version` in [`src/sphere-release.ts`](./src/sphere-release.ts) and [`public/executor/version.json`](./public/executor/version.json) together, and set `downloadUrl` in `sphere-release.ts` to the official HTTPS download for that same release. The configured download is `https://scriptsforexe.net/executor/Sphere.exe`, served as a file attachment from [`public/executor/Sphere.exe`](./public/executor/Sphere.exe); replace that file when publishing a new release there. Set `downloadAvailable` to `false` only to temporarily disable the website button and remove its link. To update the preview screenshots, replace `m1.png` through `m5.png` in [`public/exeimages/`](./public/exeimages/) and update their width, height, title, and alternative text in [`src/sphere-executor-page.tsx`](./src/sphere-executor-page.tsx) if needed. The gallery can also be controlled with arrow keys to tilt, Home or Escape to reset, and Page Up / Page Down to change images. Add the release notes to `notes` in `sphere-release.ts` to show them in the Updates tab; if none are provided, the tab explicitly says so. The tests enforce matching versions and validate configured download URLs. The unrelated `public/portable.exe` is not used. Publishing is a repository/deployment action, not an admin-panel feature; the local admin.exe does not publish releases.

The separate Sphere/admin.exe source is not part of this repository. [`desktop/sphere_update.py`](./desktop/sphere_update.py) is a standalone integration module that can be copied into that project and called from its existing update-check action. It compares numeric version parts (including leading-zero minor versions), opens only the official `/executor` page when a newer release exists, and reports endpoint errors without claiming the app is up to date. It never downloads or runs an executable. The module uses only the Python standard library and can be wired to Tkinter notices, for example `check_for_update(installed_version, lambda message: messagebox.showinfo("Sphere update", message), lambda message: messagebox.showerror("Sphere update", message))`. Run its tests with `py -3 -m unittest discover -s tests -p test_sphere_update.py` on Windows, or `python3 -m unittest discover -s tests -p test_sphere_update.py`.

## Connect Supabase

1. Create a Supabase project.
2. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL editor. It is safe to rerun to reapply policies and API-role grants.
3. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_CLOUDFLARE_TURNSTILE_SITE_KEY`.
4. Restart the Vite server.

If your project already had the earlier schema installed, run [`supabase/upgrade-community-features.sql`](./supabase/upgrade-community-features.sql) in the SQL editor to add the profile banner column, feedback table, and profile image bucket/policies without rebuilding existing tables.

For an existing project, run [`supabase/upgrade-admin-moderation.sql`](./supabase/upgrade-admin-moderation.sql) in the SQL editor to install moderation fields, private positive messages, warning-removal requests, site lockdown controls, script visibility controls, and RLS protections. New projects get these from `supabase/schema.sql`.

Run [`supabase/upgrade-script-creator-notes.sql`](./supabase/upgrade-script-creator-notes.sql) after the admin moderation upgrade to enable private script notes. Admins can use **Send a script note** on `/admin` to message a creator by exact username, even if the script was already deleted; the script title is optional. The note is shown privately when the creator next visits while signed in and is not a warning. Deleting a script from the admin dashboard also sends a default polite note and removes the script in the same transaction. Creators deleting their own scripts do not receive a note.

For an existing project, run [`supabase/upgrade-ban-content-removal.sql`](./supabase/upgrade-ban-content-removal.sql) in the SQL editor to make account bans permanently remove the banned user’s scripts, comments, and likes/dislikes. Saved favorites remain unless their saved script is deleted.

For an existing project, run [`supabase/upgrade-script-discovery.sql`](./supabase/upgrade-script-discovery.sql) to add Roblox game metadata, key-system status, free/paid key labels, and secure script-view counting. Uploads default to “No key”; enable the key-system checkbox to choose free or paid. Admins can promote and demote other users in the dashboard and mark scripts as trending. The paid key label is informational and does not process payments.

For an existing project, run [`supabase/upgrade-script-video.sql`](./supabase/upgrade-script-video.sql) to add optional video links to scripts. Uploads accept YouTube and Vimeo URLs and embed supported videos on the script detail page.

For an existing project, run [`supabase/upgrade-universal-script-editing.sql`](./supabase/upgrade-universal-script-editing.sql) after the moderation upgrade and before deploying the updated `publish-script` function and frontend. Uploaders can mark a script as universal without selecting a game. Creators can edit their own scripts from their profile or the script page, including universal status, game, source, visibility, and cover image. Editing follows the existing posting restrictions; owners cannot change moderation or featured status.

For an existing project, run [`supabase/upgrade-profile-social-links.sql`](./supabase/upgrade-profile-social-links.sql) to add public profile social links and enforce case-insensitive username uniqueness. If the migration reports duplicate usernames (including names that differ only by capitalization), rename those profiles and run it again. Users can add HTTPS links for Discord, YouTube, X, Twitch, Facebook, Instagram, TikTok, and GitHub from dashboard settings.

For an existing project, run [`supabase/upgrade-creator-follows.sql`](./supabase/upgrade-creator-follows.sql) to enable creator follows, follower/following counts, and row-level access policies. New projects get these from `supabase/schema.sql`.

For an existing project, run [`supabase/upgrade-global-announcement.sql`](./supabase/upgrade-global-announcement.sql) to enable the admin-managed site-wide announcement banner. New projects get this from `supabase/schema.sql`.

For an existing project, run [`supabase/upgrade-email-confirmation-onboarding.sql`](./supabase/upgrade-email-confirmation-onboarding.sql) after the other schema upgrades. It delays profile creation until email confirmation, hides incomplete profiles from public creator listings, and enables the profile setup page.

For an existing project, run [`supabase/upgrade-key-uploads.sql`](./supabase/upgrade-key-uploads.sql), then [`supabase/upgrade-key-steps.sql`](./supabase/upgrade-key-steps.sql), and redeploy `publish-script` to enable key uploads. New projects get these from `supabase/schema.sql`. Signed-in users can upload a name, image (JPG, PNG, WebP, or GIF, up to 5 MB), key, and 1–5 HTTPS steps at `/upload-key`. Each visitor opens the steps in order and waits 10 seconds before continuing; the key is not returned until the steps are complete. The creator can preview it without completing steps. Existing keys without steps continue to work; owners can add steps when editing. The site does not verify that a visitor actually viewed the external page or integrate with Linkvertise; this is a similar link-and-countdown flow, not third-party verification. The key upload and detail pages have no site header or footer. Submitting generates `/key?id=<key-id>`. Keys default to **unlisted**: anyone with the link can complete the steps and copy the key, but it is excluded from discovery, search, public profiles, and search-engine indexing. **Private** keys are visible only to their owner while signed in. The owner can find, edit, or delete keys from `/upload-key`. Do not upload passwords or secrets that must remain confidential; unlisted is not access control.

If live executor tracking was previously installed, [`supabase/upgrade-remove-live-executors.sql`](./supabase/upgrade-remove-live-executors.sql) removes its session table and all stored session data. Delete the `script-live` Edge Function from the Supabase dashboard or with `supabase functions delete script-live` if it was deployed. Previously copied scripts are not changed automatically.

Deploy the Edge Functions from a Supabase CLI session linked to your project:

```powershell
supabase functions deploy roblox-game
supabase functions deploy delete-account
supabase functions deploy publish-script
supabase functions deploy admin-send-email
supabase functions deploy weao-executors --no-verify-jwt
supabase functions deploy weao-versions --no-verify-jwt
supabase secrets set RESEND_API_KEY=<your-resend-api-key>
```

The public `weao-executors` function fetches the WEAO status API server-side with its required user agent. Each directory entry links to `/executor?id=<executor-id>`, which shows WEAO's available description, features, statuses, and external links. It does not collect executor usage or send visitor details to WEAO. WEAO may rate-limit requests; the page shows errors and allows a manual retry. Redeploy the function when updating its returned fields.

The public `weao-versions` function supplies current Roblox versions at the top of the Executors page. Results are cached for five minutes in the browser tab and on a warm Edge Function instance. It requires the same WEAO access and displays an error if versions cannot be loaded.

The Roblox lookup uses public endpoints; account deletion and admin email use server-side credentials only. The admin dashboard can send a plain-text email to one of the 50 most recently registered accounts at a time; the Edge Function verifies the caller's admin role, retrieves the recipient's auth email, and sends from `no-reply@scriptsforexe.net` through Resend. Set `RESEND_API_KEY` as a Supabase Edge Function secret; never expose it or the Supabase service-role key in browser code or `VITE_` variables. Account deletion permanently removes the user's account data and profile-media files.

Create a Cloudflare Turnstile widget for the site's hostnames and configure its site key in `VITE_CLOUDFLARE_TURNSTILE_SITE_KEY`. In Supabase Authentication's CAPTCHA settings, select Cloudflare Turnstile and configure the same site key and secret key to protect login and signup. Add the Turnstile secret to the linked Supabase project for server-side script-publish verification:

```powershell
supabase secrets set TURNSTILE_SECRET_KEY=<your-turnstile-secret-key>
```

For existing projects, run [`supabase/upgrade-cloudflare-turnstile.sql`](./supabase/upgrade-cloudflare-turnstile.sql) after deploying `publish-script`. It removes direct script-insert access and grants the server role the insert permission needed by the Edge Function, so publishing must pass server-side Turnstile verification; `publish-script` also checks the user's session and posting eligibility. New projects likewise omit the direct-insert policy in `supabase/schema.sql`. Turnstile is required for login, signup, and script publishing; ordinary site startup is not challenged.

If the schema has already been created and Supabase reports `permission denied for table ...`, either rerun the full schema or run [`supabase/grant-api-table-permissions.sql`](./supabase/grant-api-table-permissions.sql) in the SQL editor. These grants allow the client API roles to reach the tables; RLS policies continue to control which rows and operations each user can access.

Email confirmations redirect to `/completed.html`, then send users to `/info` to set their profile name, optional bio, avatar, and banner. Password reset links redirect to `/reset-password`. In Supabase Authentication URL Configuration, set the production Site URL and allow the deployed site's `/completed.html`, `/info`, and `/reset-password` redirect URLs (and your local development URLs if needed).

## Google AdSense

The cookie consent popup lets visitors accept, reject, or manage optional categories; Cookie Settings in the footer reopens those choices. The privacy policy remains readable before a choice is made. The AdSense Auto ads loader is present in the HTML of the Home, Explore, Creators, and script-detail pages as an inert template and runs only after advertising consent; account, upload, admin, and legal pages are excluded. These public pages also include Google's account-verification meta tag. Withdrawing advertising consent attempts to clear known first-party AdSense cookies and reloads the page if ads have already loaded; third-party cookies cannot be deleted by the site. No analytics provider is bundled; any added analytics or advertising integrations must also honor the corresponding consent choice. This popup is not a Google-certified CMP and does not by itself establish legal compliance. Configure Google's consent messaging or another Google-certified CMP for visitors in the EEA, UK, or Switzerland as required by AdSense.

Enable Auto ads and complete site approval in AdSense before expecting ads to appear. The `public/ads.txt` file declares the publisher relationship; deploy it so it is available at `/ads.txt`. The explicit 728×90 display ad placement uses slot `6521082710` on Home, Explore, Creators, and public script pages when there is room for it (at least 820px wide); smaller screens rely on Auto ads if enabled. `VITE_ADSENSE_SLOT_ID` can override the default in `.env` locally or in your hosting provider's environment variables (for example, Vercel); redeploy after changing it. The publisher/client ID is separate from the ad-slot ID. Google controls whether an eligible ad is actually served, and new accounts or sites can take time to be approved.

With valid credentials, the app loads public scripts and enables Supabase email/password authentication, publishing, comments, likes/dislikes, favorites, working-status polls, profile icon/banner uploads, owner-only script deletion, script and comment reports, and role-protected admin pages. Submitted reports appear in the admin dashboard for review. The admin Scripts section shows each script's Public or Private visibility and separately marks scripts hidden by moderation. Administrators can open private scripts directly from this section, including those hidden by moderation. Account bans are enforced by the site session guard and RLS. Admins can send a warning, a private positive message, or both, review warning-removal requests, and enable a custom-message site lockdown; positive messages never appear on profiles. Lockdown blocks non-admin site access while preserving admin access to disable it. The Roblox game preview and account deletion use Supabase Edge Functions; no browser service-role key is required. The SQL schema enables RLS and protects moderation fields from client-side changes. After the designated account signs up, run [`supabase/grant-initial-admin.sql`](./supabase/grant-initial-admin.sql) in the Supabase SQL editor to create its profile if needed and grant administrator access. Never expose a service-role key in frontend code or `.env` variables prefixed with `VITE_`.

## Scope and moderation

This project is intended for original Roblox Lua examples and learning resources. It does not provide third-party executor or exploit distribution; Sphere has its own official release link when configured. Supabase credentials and project configuration are required for script browsing and persistent account and community actions. Site graphics live in `public/assets/`; replace `brand-icon.svg` with your provided brand icon when ready.

The SQL schema includes profiles, categories, scripts, likes, working-status feedback, saved scripts, comments, comment likes, reports, and notifications. User-uploaded profile images are restricted by file type, size, bucket, and per-user storage path.

Script uploads can include an optional JPG, PNG, WebP, or GIF cover image up to 5 MB. Images are stored under the uploader's profile-media path and displayed on public library cards. Key uploads use that same public image bucket; a private key's value is only returned to its owner, but its image URL is not access-controlled. Roblox game links are resolved to the experience name, place ID, and game icon during upload.
