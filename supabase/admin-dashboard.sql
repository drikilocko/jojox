-- VIP admin dashboard: subscriber counts and revenue (access-code version).
-- Run in the Supabase SQL Editor after schema.sql and plans.sql. Safe to run again.
--
-- SUPERSEDED: supabase/social.sql redefines vip_admin_stats() from
-- vip_payments + vip_subscriptions (accounts instead of codes). Run this file
-- only before social.sql; rerunning it afterwards brings back the old figures
-- (then run social.sql again).
--
-- A paid subscription is a vip_access_codes row with a payment_order_id: the
-- saspay-checkout function issues one only after SasPay reports SUCCESS for
-- the exact price of its plan (Standard 30,500 XOF, Premium 50,000 XOF).
-- Rows without payment_order_id are manual access codes.
-- Revenue is the gross amount paid by customers, before SasPay fees.

create or replace function public.vip_admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    price_xof constant integer := 30500;
    premium_xof constant integer := 50000;
    month_start timestamptz := pg_catalog.date_trunc('month', pg_catalog.now());
    result jsonb;
begin
    if not exists (
        select 1 from public.profiles
        where profiles.id = (select auth.uid()) and profiles.role = 'admin'
    ) then
        raise exception 'Admin access required' using errcode = '42501';
    end if;

    select jsonb_build_object(
        'priceXof', price_xof,
        'premiumPriceXof', premium_xof,
        'activePremium', count(*) filter (where c.plan = 'premium' and c.expires_at > pg_catalog.now() and (c.payment_order_id is not null or c.redeemed_at is not null)),
        'openRequests', (select count(*) from public.vip_custom_requests q where not q.handled),
        'activeSubscribers', count(*) filter (where c.expires_at > pg_catalog.now() and (c.payment_order_id is not null or c.redeemed_at is not null)),
        'activePaid', count(*) filter (where c.payment_order_id is not null and c.expires_at > pg_catalog.now()),
        'activeCodes', count(*) filter (where c.payment_order_id is null and c.redeemed_at is not null and c.expires_at > pg_catalog.now()),
        'paidTotal', count(*) filter (where c.payment_order_id is not null),
        'paidThisMonth', count(*) filter (where c.payment_order_id is not null and c.created_at >= month_start),
        'paidLast7Days', count(*) filter (where c.payment_order_id is not null and c.created_at >= pg_catalog.now() - interval '7 days'),
        'revenueTotalXof', coalesce(sum(case when c.plan = 'premium' then premium_xof else price_xof end) filter (where c.payment_order_id is not null), 0),
        'revenueThisMonthXof', coalesce(sum(case when c.plan = 'premium' then premium_xof else price_xof end) filter (where c.payment_order_id is not null and c.created_at >= month_start), 0),
        'codesUnused', count(*) filter (where c.payment_order_id is null and c.redeemed_at is null),
        'codesUsed', count(*) filter (where c.payment_order_id is null and c.redeemed_at is not null),
        'recentPayments', coalesce((
            select jsonb_agg(jsonb_build_object(
                'orderId', r.payment_order_id,
                'paidAt', r.created_at,
                'expiresAt', r.expires_at,
                'active', r.expires_at > pg_catalog.now(),
                'plan', r.plan,
                'amountXof', case when r.plan = 'premium' then premium_xof else price_xof end
            ) order by r.created_at desc)
            from (
                select payment_order_id, created_at, expires_at, plan
                from public.vip_access_codes
                where payment_order_id is not null
                order by created_at desc
                limit 10
            ) r
        ), '[]'::jsonb)
    )
    into result
    from public.vip_access_codes c;

    return result;
end;
$$;

revoke all on function public.vip_admin_stats() from public, anon;
grant execute on function public.vip_admin_stats() to authenticated;
