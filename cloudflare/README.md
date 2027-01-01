# Stride Virtual Support — Cloudflare deployment

Public site + private team operations tracker. The source has been deployed to the Stride Cloudflare account. The live discovery form and D1 connection were tested successfully using a fictional inquiry, which was removed. Private workspace authentication is still to be activated. Keep the workspace restricted until sign-in is verified. No client information is stored in the public GitHub repository. Never commit real inquiries, D1 exports, shared passwords or API secrets.

## URLs after deployment

- Public website: https://stride-virtual-support.stridevirtualsupport.workers.dev/
- Discovery requests: https://stride-virtual-support.stridevirtualsupport.workers.dev/discovery.html (secure form with direct email/WhatsApp fallback).
- Private workspace: https://stride-virtual-support.stridevirtualsupport.workers.dev/workspace/ (requires team authentication configuration).
- Private team API: `/api/team/*`.

The GitHub Pages discovery form now forwards visitors to the Cloudflare deployment. Email/WhatsApp messages are only received if the client presses Send and must be added manually to the tracker. The Cloudflare-hosted form submits directly to D1 after verification. Its response includes a reference only after a successful database write.

## Deploy in your Cloudflare account

1. Clone this repository, then open `cloudflare/`. Run `npm install` and `npx wrangler login` (log in in your own Cloudflare account). Run `npx wrangler d1 create stride-operations`. Copy the returned database ID into `wrangler.jsonc`, replacing only its placeholder. No client data is needed for setup.
2. Apply schema: `npx wrangler d1 migrations apply stride-operations --remote`. Run `npm test` with Node 22+ (uses the built-in SQLite test adapter), then `npm run build`. The build copies only the site's intended public files and the dashboard interface to `dist/`. Run `npx wrangler deploy` to obtain the actual Worker URL.
3. In Cloudflare Zero Trust, enable Access and choose your team domain. Set up a self-hosted application protecting both `<your-worker-host>/workspace*` and `<your-worker-host>/api/team*` (same application audience; use separately listed public hostnames/paths as offered by Access). Allow just the authorized email(s); enable One-time PIN or your approved identity provider. Do **not** apply an allow-everyone or bypass policy. The backend independently verifies signed RS256 Access application JWTs (issuer, audience, expiration, email allowlist, signature). It rejects access until the application is properly configured. If Access for the workers.dev hostname is not supported using your account configuration, use a Cloudflare-managed domain you own and configure the same two protected paths before accepting real client data.
4. In `wrangler.jsonc` set `ACCESS_TEAM_URL` to the actual `https://<team>.cloudflareaccess.com` URL, `ACCESS_AUD` to the Access application's audience, and `TEAM_EMAILS` to your approved existing Gmail. Current shared login: stridevirtualsupport@gmail.com. This is one shared identity, so it cannot identify which founder changed a record; tasks and leads are separately assigned to Aydelore Abaquita or Jayson Alcayde. To migrate to separate identities later, add precisely two emails in founder order (Aydelore, Jayson) to the Access policy **and** the comma-separated configuration.
5. Create a managed Cloudflare Turnstile widget for the public Worker hostname. Replace the placeholder `TURNSTILE_SITE_KEY` with its public site key. Set its private secret using `npx wrangler secret put TURNSTILE_SECRET` (do not put the secret in the repository). Redeploy with `npx wrangler deploy`. Test using a fictional business. Turnstile is server-verified with hostname matching. Confirm you can open the tracker as the authorized account, a fresh browser without login cannot retrieve or edit records, and the test inquiry appears.
6. Replace the old public site's delivery link with the verified Cloudflare deployment URL (or add the actual submitted form URL in your public site's setup). Check the public site, private Access paths and each route before accepting real inquiries. Keep the GitHub Pages copy as a fallback.
7. Domain: purchase a short available domain you control, attach it to the Worker using Cloudflare's custom-domain setup, add it to the Access applications and allowed Turnstile hostnames, verify HTTPS and repeat the login and form tests. Keep the existing Gmail until a mailbox provider has actually provisioned and verified the new business addresses.

## How the tracker works

- Website submission → D1 → new inquiry with business, contact, email, phone, description, request, selected program and timestamp.
- Assign inquiries to Aydelore or Jayson, move through New → Contacted → Discovery booked → Proposal sent → Active client, On hold or Closed; edit notes.
- Create linked deliverables, follow-ups, reminders, discovery calls and live test runs. Assign an owner, due date and status. The dashboard computes overdue, today and next-seven-day reminders in Philippine time. Reminders are in-app, not scheduled push/email notifications.
- Manually add inquiries received by email or WhatsApp. Delete a lead only when permitted (it also deletes linked tasks).
- No sample data is automatically inserted. Configure data-handling and customer consent, retention and backups according to your agreed policies. Limit the Access policy to team accounts, use separate logins when possible and secure the Gmail account with MFA.

Official docs:
- https://developers.cloudflare.com/workers/static-assets/
- https://developers.cloudflare.com/d1/get-started/
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
- https://developers.cloudflare.com/turnstile/get-started/
