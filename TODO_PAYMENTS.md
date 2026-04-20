# Stripe payments — go-live checklist

The current integration runs in **Stripe test mode**. Everything below must be done before flipping to live keys.

## Stripe account

- [ ] Activate the Stripe account in production (business profile + Romanian bank account + tax/fiscal data).
- [ ] Switch all GitHub Secrets from `sk_test_…` / `pk_test_…` / `whsec_…` (test) to live equivalents:
  - `STRIPE_SECRET_KEY`
  - `STRIPE_PUBLISHABLE_KEY`
  - `STRIPE_WEBHOOK_SECRET`
- [ ] Recreate the webhook endpoint in **live** mode at `https://radu194.go.ro/api/v1/payments/webhook` with events:
  - `payment_intent.succeeded`
  - `payment_intent.payment_failed`
  - `payment_intent.canceled`
- [ ] Copy the **live** webhook signing secret into `STRIPE_WEBHOOK_SECRET`.

## Legal — required by Stripe to leave test mode

- [ ] Publish a **Privacy Policy** at a stable URL (must cover what data is sent to Stripe, retention, data subject rights under GDPR, contact for the data controller).
- [ ] Publish **Terms & Conditions** (refund policy, pickup window, cancellation rules, minimum age, applicable law = Romania).
- [ ] Add links to both in the mobile app footer / profile screen and in the dashboard footer.
- [ ] Submit both URLs in Stripe Dashboard → Settings → Public business information.
- [ ] If we eventually accept Apple Pay / Google Pay, complete **domain verification** in Stripe (host the verification file under `radu194.go.ro/.well-known/apple-developer-merchantid-domain-association`).

## Operational hardening

- [ ] Add **idempotency keys** to `PaymentService.create_payment_intent` so retries from a flaky network don't double-charge (use the order id).
- [ ] Auto-cancel orders stuck in `AWAITING_PAYMENT` after 15 minutes (background job — restore credit, notify user). Today the failure path only fires when Stripe sends `payment_intent.canceled`.
- [ ] Send the customer a Romanian-language receipt email after `payment_intent.succeeded` (Stripe can do this natively — enable in Dashboard once branding is set).
- [ ] Add Sentry / structured logs around webhook handling so a misconfigured signing secret is caught immediately, not via missing orders.
- [ ] Rate-limit the webhook endpoint at the nginx layer (Stripe IPs are documented).
- [ ] Owner-side **partial refund** UI (today only full refund is exposed).
- [ ] Soft-restore credit for cancelled-by-staff orders that were already paid (currently only the `/payments/refund/{id}` flow restores credit).

## Local dev — webhook tunneling

When developing payment changes locally, forward Stripe events to the local backend:

```bash
stripe listen --forward-to localhost:8000/api/v1/payments/webhook
```

The CLI prints a temporary signing secret. Paste it into `.env` as `STRIPE_WEBHOOK_SECRET` and restart `docker compose up -d backend`. Do **not** commit that secret.

## Verification before go-live

1. Run a real €0.50 test transaction with a live card on a single device.
2. Confirm the payout lands in the linked Romanian bank account within Stripe's stated payout window.
3. Issue a refund from the dashboard and confirm both the Stripe refund and the customer credit restoration.
4. Re-run the full automated suite (`pytest -v`) — Stripe stubs in tests must remain in place; no live calls in CI.
