# Supabase setup

1. Open the project's SQL Editor and run `schema.sql`.
2. The admin account is created in **Authentication → Users** (see *VIP video library and admin* below). To grant admin access to another existing account, run this query with that account's email:

   ```sql
   update public.profiles
   set role = 'admin'
   where id = (select id from auth.users where email = 'admin@example.com');
   ```

The local app configuration is in `.env.local`; `.env.example` shows the required variable names. The publishable key is intended for client use. Never put a Supabase secret/service-role key in the app.

Email/password authentication is ready. To use Google sign-in, enable the Google provider in Supabase Authentication and configure its OAuth credentials. In **Authentication → URL Configuration → Redirect URLs**, allow the production URL where this app is hosted and the local `localhost` origin used during development.

## SQL run order

Run these files in the Supabase SQL Editor, in this order. Each one is safe to run again.

1. `schema.sql` — profiles, shop tables, sign-up trigger.
2. `video-library.sql` — videos table, private `vip-videos` bucket, admin role for `jojo@gmail.com` (create that Auth user first).
3. `plans.sql` — Premium audience and custom ("sur mesure") requests.
4. `admin-dashboard.sql` — older dashboard function (replaced by step 5; do not rerun it after step 5).
5. `social.sql` — accounts and the social layer: `username` / `bio` / `is_blocked` on profiles, `vip_subscriptions`, `vip_payments`, likes, saves, views, comments, the public `avatars` bucket, all user and admin RPCs, the account-based `vip_admin_stats()`, and the admin username `jojo`.
6. `chat.sql` — private messages between members and Jojo (`vip_messages`), deleted after 24 hours by an hourly `pg_cron` job (`purge-vip-messages`) and ignored by every read after 24 hours.

7. `media.sql` — photo posts (`vip_videos.media_type`, PNG allowed in `vip-videos`) and 24-hour stories (`vip_stories`, views, admin RPCs, hourly `pg_cron` job `purge-vip-stories`). Rerun it after rerunning `social.sql` or `video-library.sql`, which would undo its changes to the feed and the bucket. Files of expired or deleted stories are removed by the `video-library` function on the next feed request.

`access-codes.sql` is obsolete: accounts replaced access codes, so it no longer needs to be run.

Apply steps 5 to 7 **before** deploying the updated edge functions: `video-library` calls `vip_feed_for` and `saspay-checkout` calls `register_vip_payment` and `activate_vip_subscription`.

```sh
supabase functions deploy video-library --no-verify-jwt
supabase functions deploy saspay-checkout --no-verify-jwt
```

Both functions verify the caller's user token themselves (`GET /auth/v1/user`). `saspay-checkout` requires a signed-in account for every action except `list-countries`; each order (`PASS-<digits>` Standard, `PREM-<digits>` Premium) is recorded for that account in `vip_payments`, another account's order is refused (403), and once SasPay confirms the payment the account's subscription is activated for 30 days (a renewal of the same active plan adds 30 days; a plan change starts a new 30 days). The response is `{status: 'completed', plan, expiresAt}`. `video-library` accepts `{"action": "feed"}` (alias `"public"`, used by the keepalive) with an optional user token.

## SasPay for the VIP pass

The VIP screen loads the active country list through the `saspay-checkout` Edge Function and uses the selected country to preselect the hosted checkout. For the six countries with a direct Mobile Money integration, customers can choose a supported operator and enter their phone number, or select other payment methods. Other countries go directly to hosted checkout, where the available methods and country-specific fields are shown. The signed-in account's username and email are sent automatically; no extra name or email form is needed. Both flows verify payment server-side before activating the account's subscription. The secret key is never sent to the app.

1. In the SasPay dashboard (https://app.saspay.me → Développeur), create a secret API key with the `PAYIN` (or `BOTH`) scope.
2. In the Supabase Dashboard, open **Edge Functions → Secrets** and set `SASPAY_SECRET_KEY` to that key (`sk_live_...`). Never use an `EXPO_PUBLIC_` prefix for it and never put it in the app.
3. Optional secrets:
   - `SASPAY_API_BASE_URL`: defaults to `https://api.saspay.me/api/v1`. For tests, use `https://sandbox-api.saspay.me/api/v1` with a sandbox `sk_test_...` key. Never use a test key against the live URL.
   - `SASPAY_CUSTOMER_EMAIL`: receipt email supplied to SasPay; defaults to `vip@zonedepapy.com`.
4. Production values are listed in `saspay.env.example`; add them under **Supabase → Edge Functions → Secrets**. Keep `SASPAY_SECRET_KEY` out of the app's `.env.local`.
5. Apply `update-vip-pricing-duration.sql` to the linked production database before deploying the duration-aware function:

   ```sh
   supabase db query --remote --file supabase/update-vip-pricing-duration.sql
   ```

6. Deploy from the project root:

   ```sh
   supabase functions deploy saspay-checkout --use-api --no-verify-jwt
   ```

Members sign up with an email, a password and a username, then pay with SasPay to activate a Standard or Premium subscription on their account. Access codes are no longer used.

Standard costs 30,000 XOF per 30-day period and Premium costs 50,000 XOF per period. Members choose 1–100 periods; the server calculates the exact total from the plan price and duration, and activates 30 days per period. The site adds no payment fee. The function validates the amount, currency, description, and order reference for direct Softpay payments; for hosted checkout, it also verifies the session is `PAID`, its transaction is `SUCCESS`, and the session details match the order. It then calls `activate_vip_subscription` with Supabase's server-side `SUPABASE_SERVICE_ROLE_KEY`. Never expose the service-role key in the app.

The checkout country list and server-side checkout validation are restricted to the active SasPay countries in `../src/lib/saspayCountries.ts`. Crypto and International are not country codes and are not supported by the current country-based XOF checkout request.

## VIP video library and admin

1. Create the Supabase Auth user `jojo@gmail.com` in **Authentication → Users** and set its password there. Supabase hashes Auth passwords; do not put the password or its hash in the app.
2. Run `video-library.sql` in the same project's SQL Editor after `schema.sql`. It grants that account the admin role, creates a private `vip-videos` Storage bucket, and installs the row/storage policies. If the video table already exists, rerun the script to add the `cover_path` column and allow JPEG and WebP covers.
3. Deploy the public/member video feed with `supabase functions deploy video-library --no-verify-jwt`. The preview feed returns playable URLs only for public videos. Private videos appear as locked cards with blurred covers; no private video URL or title is returned to preview visitors. For member and Premium videos, the function checks the signed-in account's subscription before creating short-lived signed URLs.
4. Open `/admin` and sign in with `jojo@gmail.com`. The admin space is Jojo's profile page: profile header (photo, username, bio, counts), a 3-column grid of posts, archive, members (search, plan, block/unblock), messages, and statistics with custom requests. "New post" uploads a video (MP4, WebM or QuickTime, 100 MiB max), makes a blurred cover (from a chosen frame or a picture), then takes a caption and an audience (Public, Members, Premium). Each post can be edited, pinned, archived, have its comments turned off, or be deleted; the admin sees who liked it and its views, and can reply to, hide or delete any comment. In development, `http://localhost:8081/admin?demo=fr` (or `?demo=en`) shows the admin space with sample data and no network access.

The home screen's “Try for free” button lists only public videos. Admin password changes are managed through Supabase Auth, not source code or SQL.

The order table's `payment_method` constraint must allow `tmoney` and `flooz`; this is included in `schema.sql`. For an existing database, update the constraint in the SQL Editor:

```sql
alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
    check (payment_method in ('card', 'apple-pay', 'paypal', 'cod', 'tmoney', 'flooz'));
```
