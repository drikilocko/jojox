# Supabase setup

1. Open the project's SQL Editor and run `schema.sql`.
2. Run `seed.sql` to replace non-electronics catalog entries and load the eight electronics sample products. Back up the `products` table first if it contains custom products, since rows outside the listed electronics categories are removed.
3. Create a customer account in the app. To grant it admin access, run this query with that account's email:

   ```sql
   update public.profiles
   set role = 'admin'
   where id = (select id from auth.users where email = 'admin@example.com');
   ```

The local app configuration is in `.env.local`; `.env.example` shows the required variable names. The publishable key is intended for client use. Never put a Supabase secret/service-role key in the app.

Email/password authentication is ready. To use Google sign-in, enable the Google provider in Supabase Authentication and configure its OAuth credentials. Add `https://www.dreamyyspace.com/` to **Authentication → URL Configuration → Redirect URLs** in Supabase. Local web development uses the current `localhost` origin, which must also be allowed.

## SasPay mobile-money checkout

The app calls the `saspay-checkout` Edge Function; SasPay is never called from the app. The function starts a Mobile Money payment for the 30,500 XOF VIP pass with SasPay Softpay (`POST /payments/softpay/`) and checks it with `GET /payments/{id}/verify/`. The customer usually confirms the payment on their phone. Some networks, such as Wave, instead return a `checkout_url` that the app opens. Orange Money Côte d'Ivoire and Burkina Faso need a payment code that the customer generates by USSD first; the app asks for it. API documentation: https://docs.saspay.me

1. In the SasPay dashboard (https://app.saspay.me → Développeur), create a secret API key with the `PAYIN` (or `BOTH`) scope.
2. In the Supabase Dashboard, open **Edge Functions → Secrets** and set `SASPAY_SECRET_KEY` to that key (`sk_live_...`). Never use an `EXPO_PUBLIC_` prefix for it and never put it in the app.
3. Optional secrets:
   - `SASPAY_API_BASE_URL`: defaults to `https://api.saspay.me/api/v1`. For tests, set `https://sandbox-api.saspay.me/api/v1` with a sandbox `sk_test_...` key. An `sk_test_` key used against the live URL is live. In the sandbox, the last digit of the phone number sets the outcome: 0 success, 1 failure, 2 insufficient balance, 9 stays pending.
   - `SASPAY_CUSTOMER_EMAIL`: email sent to SasPay as the customer email (SasPay requires one). Defaults to `vip@zonedepapy.com`.
   - Production values are listed in `saspay.env.example`; add them under **Supabase → Edge Functions → Secrets**. Keep `SASPAY_SECRET_KEY` out of the app's `.env.local`.
4. Deploy from the project root:

   ```sh
   supabase functions deploy saspay-checkout --no-verify-jwt
   ```

5. Delete the old function and its secrets: `supabase functions delete paydunya-checkout`, then remove `PAYDUNYA_MASTER_KEY`, `PAYDUNYA_TOKEN` and `PAYDUNYA_PRIVATE_KEY` from the secrets.

VIP access can be activated with an access code or by paying for a subscription. Codes are stored as hashes in `access-codes.sql`; run that file in the Supabase SQL Editor after `schema.sql`. It is safe to run again when adding codes. Seeded codes grant 30 days from first activation and are locked to the first app installation that redeems them. The VIP session locks again after 10 minutes without interaction; active video playback counts as activity. During the code's 30-day validity, the member can re-enter it on the same installation to unlock again. Keep using the same site origin and don't clear that browser's site data, because a different installation cannot redeem a device-locked code.

After SasPay reports a payment as `SUCCESS`, the function checks that its amount is 30,500 XOF and that its description carries the app's order reference, so one payment can only produce one code. It then calls `issue_vip_access_code` with the server-side `SUPABASE_SERVICE_ROLE_KEY` that Supabase supplies to Edge Functions, and the app activates the new code on the current installation. The app displays the code with copy and download/share actions. Never expose the service-role key in the app.

## VIP video library and admin

1. Create the Supabase Auth user `jojo@gmail.com` in **Authentication → Users** and set its password there. Supabase hashes Auth passwords; do not put the password or its hash in the app.
2. Run `video-library.sql` in the same project's SQL Editor after `schema.sql`. It grants that account the admin role, creates a private `vip-videos` Storage bucket, and installs the row/storage policies. If the video table already exists, rerun the script to add the `cover_path` column and allow JPEG covers.
3. Deploy the public/member video feed with `supabase functions deploy video-library --no-verify-jwt`. The preview feed returns playable URLs only for public videos. Private videos appear as locked cards with blurred covers; no private video URL or title is returned to preview visitors. For member videos, the function validates the saved access code and installation ID before creating short-lived signed URLs.
4. Open `/admin` and sign in with `jojo@gmail.com`. Uploads are limited to 100 MiB and accepted formats are MP4, WebM, and QuickTime; the admin page creates a blurred cover from the video's first frame and shows combined upload progress in percent and MiB. The administrator can set each video to public or members-only.

The home screen's “Try for free” button lists only public videos. Admin password changes are managed through Supabase Auth, not source code or SQL.

The order table's `payment_method` constraint must allow `tmoney` and `flooz`; this is included in `schema.sql`. For an existing database, update the constraint in the SQL Editor:

```sql
alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
    check (payment_method in ('card', 'apple-pay', 'paypal', 'cod', 'tmoney', 'flooz'));
```
