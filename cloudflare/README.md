# Stride Virtual Support — Cloudflare deployment

Public site + private team operations tracker. The source has been deployed to the Stride Cloudflare account. The live discovery form and D1 connection were tested successfully using a fictional inquiry, which was removed. Private workspace authentication supports individual username/password enrollment and requires encrypted production configuration. Keep the workspace restricted until sign-in is verified. No client information is stored in the public GitHub repository. Never commit real inquiries, D1 exports, personal passwords or API secrets.

## URLs after deployment

- Public website: https://stride-virtual-support.stridevirtualsupport.workers.dev/
- Discovery requests: https://stride-virtual-support.stridevirtualsupport.workers.dev/discovery.html (secure form with direct email/WhatsApp fallback).
- Private workspace: https://stride-virtual-support.stridevirtualsupport.workers.dev/workspace/ (requires team authentication configuration).
- Private team API: `/api/team/*`.

The GitHub Pages discovery form now forwards visitors to the Cloudflare deployment. Email/WhatsApp messages are only received if the client presses Send and must be added manually to the tracker. The Cloudflare-hosted form submits directly to D1 after verification. Its response includes a reference only after a successful database write.

## Deploy in your Cloudflare account

1. Clone this repository, then open `cloudflare/`. Run `npm install` and `npx wrangler login` (log in in your own Cloudflare account). Run `npx wrangler d1 create stride-operations`. Copy the returned database ID into `wrangler.jsonc`, replacing only its placeholder. No client data is needed for setup.
2. Apply schema: `npx wrangler d1 migrations apply stride-operations --remote`. Run `npm test` with Node 22+ (uses the built-in SQLite test adapter), then `npm run build`. The build copies only the site's intended public files and the dashboard interface to `dist/`. Run `npx wrangler deploy` to obtain the actual Worker URL.
3. For the two founder accounts, open the production Worker in Cloudflare → Settings → Variables and Secrets. Configure four encrypted **Secret** values (never put them in the repository):
   - `PORTAL_INITIAL_PASSWORD`: the agreed temporary password. This is not enough to access the workspace.
   - `PORTAL_ACTIVATION_AYDELOREA` and `PORTAL_ACTIVATION_JAYSONA`: independently generated, high-entropy private single-use activation codes, each at least 32 characters. Give each founder only their own code via a secure channel.
   - `PORTAL_AUTH_PEPPER`: an independently generated, random 32-byte or longer secret. Keep it stable and backed up securely; it protects stored password verifiers. Do not use the Sheets sync token or invite codes.
   At `/workspace/login.html`, each founder enters their username (`aydelorea` or `jaysona`) and temporary password, opens **First time signing in?**, and enters their activation code. They are redirected to choose a unique personal password (16–128 characters). Only a successful password change creates a normal private-workspace session. The one-time temporary credential and activation code stop working for that founder. The database stores only a salted PBKDF2 verifier protected by a server-side pepper, not the personal password. Existing individually configured legacy Worker passwords, if any, can initiate the same migration; old sessions are invalidated once enrolled. Remove the initial password and activation codes after both founders enroll; retain the pepper. If recovery is needed contact the administrator; do not reset account records without securely issuing a fresh activation code and revoking old sessions. Never publish real credentials.
4. Optionally, if migrating to Cloudflare Access later, configure a self-hosted application with a verified JWT audience and issuer, protecting both `/workspace*` and `/api/team*`. Use exactly two distinct approved email addresses in founder order (Aydelore, Jayson); set `ACCESS_TEAM_URL`, `ACCESS_AUD` and `TEAM_EMAILS` accordingly. A shared email alone cannot authenticate. The current username-based login does not require Access.
5. Create a managed Cloudflare Turnstile widget for the public Worker hostname. Replace the placeholder `TURNSTILE_SITE_KEY` with its public site key. Set its private secret using `npx wrangler secret put TURNSTILE_SECRET` (do not put the secret in the repository). Redeploy with `npx wrangler deploy`. Test using a fictional business. Turnstile is server-verified with hostname matching. Confirm you can open the tracker as the authorized account, a fresh browser without login cannot retrieve or edit records, and the test inquiry appears.
6. Replace the old public site's delivery link with the verified Cloudflare deployment URL (or add the actual submitted form URL in your public site's setup). Check the public site, private dashboard paths and each route before accepting real inquiries. Keep the GitHub Pages copy as a fallback.
7. Domain: purchase a short available domain you control, attach it to the Worker using Cloudflare's custom-domain setup, add it to the Access applications and allowed Turnstile hostnames, verify HTTPS and repeat the login and form tests. Keep the existing Gmail until a mailbox provider has actually provisioned and verified the new business addresses.

## How the tracker works

- Website submission → D1 → new inquiry with business, contact, email, phone, description, request, selected program and timestamp.
- Assign inquiries to Aydelore or Jayson, move through New → Contacted → Discovery booked → Proposal sent → Active client, On hold or Closed; edit notes.
- Create client delivery plans by selecting a saved client, program, start date, and founder owner. Each program creates 8, 12, 12, 20, 24 or 28 dated milestones, respectively, including four final live-test milestones. The last milestone falls at the end of the full calendar month of pilot operation. Weekly due dates are editable and generated plans do not alter existing records. One template can be applied per client record to prevent duplicate task creation; milestones appear in the shared tracker and the existing Google Sheets sync.
- Create linked deliverables, follow-ups, reminders, discovery calls and live test runs. Assign an owner, due date and status. The dashboard computes overdue, today and next-seven-day reminders in Philippine time. Reminders are in-app, not scheduled push/email notifications.
- Manually add inquiries received by email or WhatsApp. Delete a lead only when permitted (it also deletes linked tasks).
- No sample data is automatically inserted. Configure data-handling and customer consent, retention and backups according to your agreed policies. Only the two approved founders should sign in; secure the business Gmail account with MFA. Both founders can access the same records; ownership assignments are not a complete edit audit log.

Official docs:
- https://developers.cloudflare.com/workers/static-assets/
- https://developers.cloudflare.com/d1/get-started/
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
- https://developers.cloudflare.com/turnstile/get-started/
