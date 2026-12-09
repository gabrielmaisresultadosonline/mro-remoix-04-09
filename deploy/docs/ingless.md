# Ingless — VPS activation

- Public page: `/ingless`; separate administration: `/ingless/admin`.
- The panel authenticates via the existing `lovablack-api` server login and sends the signed main-admin session as `x-admin-token`. No client password or local flag authorizes data access.
- Apply the usual VPS update (`./atualizar.sh --rapido`). Its existing migration runner applies `server/migrations/035_ingless.sql` additively. No existing table, credential or uploaded file is removed.
- Native routes: `/functions/v1/ingless-api` and `/functions/v1/stripe-ingless-webhook`. Data is only in VPS PostgreSQL; English video files use the existing video-server.
- Uses the existing server `STRIPE_SECRET_KEY` and `META_CONVERSIONS_API_TOKEN`; do not replace either.
- Register `https://maisresultadosonline.com.br/functions/v1/stripe-ingless-webhook` in the existing Stripe account for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `invoice.paid`. The handler independently retrieves the session/invoice from Stripe; event body amounts cannot authorize fulfillment.
- Monthly: USD 67 subscription, one Instagram account. Stripe monthly billing periods are authoritative on renewals; first access without invoice period data defaults to 30 days. Cancellation stops future invoices; it does not revoke already-paid access.
- Annual: USD 397 one-time payment, four Instagram accounts, 365 days (same annual checkout model as Euro).
- Every verified payment locks the username and inserts one unique payment key in a transaction with provisioning. Invoice IDs deduplicate the checkout and renewal webhook paths. Meta Purchase uses that same payment key as its browser/server event ID. If Meta delivery fails, access remains committed and the webhook returns a retryable status.
- PageView, Lead, CompleteRegistration and InitiateCheckout use the existing Meta Pixel in USD. Purchase is sent by the native server after verified payment; the return page mirrors the deterministic event to the browser Pixel.
- Visits are keyed per page load, IP comes from the server, visible-page heartbeats run every 20 seconds, and the panel refreshes every 10 seconds. “Active” means a last-seen heartbeat within five minutes, not a guaranteed live connection.
- Video retention uses merged played intervals, excludes skipped content and repeated playback, and stores presentation/content/video-source separately. Server clamps watched time to duration and visit elapsed time. It is browser playback telemetry, not proof of attention; missing readings remain separate from zero.
- Countries and regions are approximate IP geolocation. Counts include all saved visits; the visitor/order lists show the latest 300 records. No automatic data deletion was added.
- Two English videos are configured independently. Upload MP4 in chunks under 100 MB, inspect actual job status and save HLS/direct URLs. Until supplied, the English page displays an honest unavailable/coming-soon state rather than Portuguese videos.

## Production checks after update
1. Sign in to `/ingless/admin` with the existing admin account; upload and save both English videos.
2. Open `/ingless` in a new browser, play each video and confirm the same visit/IP, approximate region, timestamps and watched seconds appear in the panel.
3. Make a Stripe test-mode purchase when the existing environment is in test mode; check USD amount, exact account count, access expiry, and deduplicated Purchase.
4. Retry the same webhook and then verify the same session; neither must extend access twice. Check a monthly renewal invoice separately.

No production purchase or VPS migration was executed from the development sandbox.
