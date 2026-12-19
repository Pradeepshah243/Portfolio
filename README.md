# Pradeep Kumar Raut · Portfolio V5

A lightweight, mobile-first personal brand and project portfolio with a protected owner CMS. This is a replacement for the old public UI; the existing Supabase key-value store and travel albums are retained. The old source remains in Git history. The new branch must be reviewed before any production deploy.

## Local demo (no Supabase account needed)

Requires Node.js 20+. No third-party frontend runtime dependencies.

```sh
npm run dev
```

Open http://127.0.0.1:4173/admin.html and click **Open Demo Dashboard**. No email or password is required. The public local preview is http://127.0.0.1:4173/. Draft, local publish, uploads and album changes stay in the ignored `.portfolio-demo/` directory on your computer. Existing local demo data is migrated once to include the five new project entries without replacing edited entries, local drafts, or albums. The demo server binds to loopback only and never connects to Supabase. The demo build is kept in `dist-demo/`; **never deploy that directory**.

## Production build and secure owner preview

```sh
npm test
npm run check
npm run build
npm run preview
```

The production artifact is `dist/`, including the static SEO homepage, media assets, robots.txt, sitemap and CNAME. The owner dashboard is /admin.html and requires the real Supabase owner account. The production build excludes the mock API, demo banner and demo login. The live custom domain was verified serving from Netlify on 2026-12-19. The provided netlify.toml specifies the production build and dist publish directory. Confirm the existing Netlify project and linked Git repository before promoting this branch. The static homepage works even if JavaScript or the content service fails.

## What is included

- Approved V5 editorial homepage, original grayscale-to-color portrait, project spotlight and filters, circular Travel Highlights with full-size media gallery, and publishing-desk overview.
- Original technical notes with working dialogs, credentials, official profile links, accessible travel gallery with empty/error states, and direct email contact.
- Static default content, sanitized remote content, private draft and publication, admin CRUD/reordering, media upload and legacy album editing.
- Safe-by-default backend requiring a valid Supabase user and explicit owner allowlist for every mutation and admin read. The browser contains only the existing public anon key, not an owner password.
- Legacy travel object paths are preserved and existing stored media URLs may be refreshed for albums on reads. Removing an album retains its data snapshot and media objects.

## IMPORTANT — deployment order, not yet live

The approved V5 layout is connected to this project’s real Supabase API client, not to the private design-review site. Demo saves are isolated. Travel covers are assigned through existing stored-image URLs and storage paths; no album migration or overwrite is required.

The new UI alone does **not** fix the already deployed old backend. Do not deploy the frontend while leaving the old privileged write routes exposed. All backend operations in the following checklist require the owner's existing Supabase project access. Do not place an owner password, service role key or access token into this repository.

1. Back up the existing key-value table, Storage and Edge Function. Review the database migration in `supabase/migrations/202612170001_portfolio_v2.sql` before applying it. It retains all existing albums/content and blocks direct non-service writes to the portfolio's two media buckets.
2. Revoke/change the previously hardcoded admin password if it was used anywhere, including other accounts. Removing it from the branch does not erase Git history or already deployed bundles.
3. In Supabase Authentication, create or confirm the owner's email/password user (do not enable public signups just to use the CMS). Copy that user's UUID, not the password.
4. Set `PORTFOLIO_ADMIN_USER_IDS` in Edge Function secrets to that UUID (multiple UUIDs can be comma-separated). Optionally set `PORTFOLIO_EXTRA_ORIGINS` for approved test origins, such as `http://127.0.0.1:4173`. An empty allowlist denies admin access.
5. Apply the SQL migration after review and backup. Check that the existing travel bucket is private. The new `portfolio-public-assets` bucket is deliberately public-read for published profile/project images, owner-only writes via the authenticated Edge Function. Do not upload private documents to it.
6. Confirm `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_ANON_KEY` exist as server-only Supabase secrets. Stage the function:

```sh
npm run stage:function
supabase link --project-ref qzwtqkbxcsaextdbbmrd
supabase functions deploy make-server-b0d9ba53
```

Use the Supabase CLI installed and authenticated by the owner. Keep platform JWT verification enabled for this legacy anon-key setup and independently verify the user/owner role inside the handler. Deploy **over the existing function**, then check there are no other legacy privileged routes or deployments still serving writes.

7. Verify in a safe test context: anonymous public reads work; anonymous and ordinary authenticated users get 401/403 for administrative reads, drafts, publish, uploads, updates and deletes. Owner can sign in, save draft, publish after confirming, and upload a small test image. Verify existing albums and known media load. Inspect policies/headers and logs; do not modify genuine records for testing.
8. Build and publish the frontend only after the above tests pass. Publish all contents of `dist/` (no private server code) to the existing Netlify project after confirming the domain and linked repository. Preserve DNS and the custom domain. The GitHub source repo is not assumed to be the connected build repository until verified.
9. Check desktop/mobile and Lighthouse, resume/certificate permissions, Cloudflare HTTPS/canonical redirects, cache rules and headers. Review SEO metadata if changing the public name, location or domain.

### Draft save feedback

The editor displays immediate Saving/Publishing feedback, an explicit saved button state, visible errors, and restores your last private draft after signing in. Changes made during an in-flight save remain unsaved rather than being overwritten.

### Browser smoke tests

With a working Python Playwright Chromium installation and the preview server listening on port 4173, run `python tests/browser_smoke.py`. It intercepts API requests and uses mock album data and mock owner responses; it does not access the production database. Run `python tests/admin_feedback.py` for the focused publishing-desk regression test, also using only mock HTTP responses.

### Notes

The profile uses the actual existing photograph, converted to a small WebP without changing the subject. Project cards lacking screenshots use clearly labelled custom typographic covers rather than stock photos or imitation screenshots. Upload real screenshots later through the CMS. Five recent projects are included with public-project, in-development, prototype or concept-prototype status. Private repositories and unverified demo URLs are not exposed; unsupported performance and satisfaction claims are omitted. If production CMS content has already been published, add the new projects through the owner dashboard rather than overwriting the published record. Profession dates are carried over from the existing public portfolio where appropriate; the exact start month and school passing year should be verified by the owner. The note content is generic technical material authored for this upgrade, not evidence of past publication.

The contact link opens an email draft. The website does not collect visitor location. The owner CMS uses an in-memory short-lived auth token and asks the owner to sign in again after a reload; it never stores passwords. Google Drive authorization opens a separate window so the dashboard session can remain active. If a browser blocks the popup, same-tab authorization falls back to signing in again. A public image upload is immediately public, regardless of draft state. Use only approved public portfolio images. Do not deploy the old React password prompt or legacy unprotected travel function.

## Multi-account Google Drive media (requires OAuth setup)

This upgrade is staged separately from the production rollout. Old Supabase travel
albums, cover photos and stored files do not need migration. The owner can choose
Supabase or any of up to 20 connected Google accounts for each upload batch.
Google Drive holds the photos/videos; the portfolio stores the album references.
Files up to 2 GiB are supported by this uploader, using 8 MiB resumable chunks.
Retries resume within the current page session, not after closing/reloading it.
A public Drive file link can also be added manually. Drive previews depend on
Google's processing, sharing policy and playback limits.

1. Create a separate Google Cloud project named **Pradeep Portfolio Media**.
   Enable Google Drive API. In Google Auth Platform, configure branding, External
   audience and test users (each Gmail account you will connect). Use only the
   `https://www.googleapis.com/auth/drive.file` scope. External Testing refresh
   tokens for this scope expire after seven days; use appropriate production
   publishing and verification for lasting access.
2. Create an OAuth client of type Web application. Authorized JavaScript origin:
   `https://www.rautpradeep.com.np`. Authorized redirect URI:
   `https://www.rautpradeep.com.np/admin.html` (exactly).
3. Set these Edge Function secrets in the existing portfolio Supabase project:
   `PORTFOLIO_GOOGLE_CLIENT_ID`, `PORTFOLIO_GOOGLE_CLIENT_SECRET`,
   `PORTFOLIO_DRIVE_TOKEN_KEY` (a cryptographically random secret, at least 32
   characters; keep a secure backup). Never put credentials in Git, frontend
   files, or chat. Losing the encryption key requires reconnecting accounts.
4. Review the staged server and frontend, back up the existing production
   function and content, then coordinate the deployment and real Google OAuth
   validation before relying on Drive for uploads. Local mocked tests are not
   proof of Google's live OAuth, browser CORS, public preview, or quota behavior.
5. In Owner dashboard > Media storage, connect two accounts; confirm their distinct
   quotas. In Travel gallery, add a non-sensitive test photo and MOV/MP4 to each
   account. Check progress, interrupted-upload retry, public preview in a signed-out
   browser, and album save. Check old albums and Supabase media still work.

The server uses owner-authenticated routes, single-use PKCE state, and AES-GCM
encrypted refresh tokens and upload sessions. The app creates a separate private
folder in each Drive. Only a verified uploaded file is shared as anyone-with-link
viewer after explicit consent; uploads may be publicly accessible before album
save. Do not use this public website for private photos or videos. Disconnecting
an account revokes app access without deleting previous files or changing their
existing sharing permissions. Remove or unshare media in Google Drive explicitly
if needed. Free storage is shared with Gmail and Google Photos, while quotas,
sharing restrictions, and video streaming remain subject to Google limits.

To test the popup and blocked-popup callback in a local Chromium browser with mock OAuth and API responses, run the preview server on port 4173 and then `python tests/drive_oauth_browser.py` (set CHROMIUM_PATH to a working Chromium executable). No real account or database is needed.
