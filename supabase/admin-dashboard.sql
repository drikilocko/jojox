-- VIP admin dashboard: subscriber counts and revenue.
-- Run in the Supabase SQL Editor after schema.sql. Safe to run again.
--
-- A paid subscription is a vip_access_codes row with a payment_order_id: the
-- saspay-checkout function issues one only after SasPay reports SUCCESS for
-- exactly 30,500 XOF. Rows without payment_order_id are manual access codes.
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
        'activeSubscribers', count(*) filter (where c.expires_at > pg_catalog.now() and (c.payment_order_id is not null or c.redeemed_at is not null)),
        'activePaid', count(*) filter (where c.payment_order_id is not null and c.expires_at > pg_catalog.now()),
        'activeCodes', count(*) filter (where c.payment_order_id is null and c.redeemed_at is not null and c.expires_at > pg_catalog.now()),
        'paidTotal', count(*) filter (where c.payment_order_id is not null),
        'paidThisMonth', count(*) filter (where c.payment_order_id is not null and c.created_at >= month_start),
        'paidLast7Days', count(*) filter (where c.payment_order_id is not null and c.created_at >= pg_catalog.now() - interval '7 days'),
        'revenueTotalXof', price_xof * count(*) filter (where c.payment_order_id is not null),
        'revenueThisMonthXof', price_xof * count(*) filter (where c.payment_order_id is not null and c.created_at >= month_start),
        'codesUnused', count(*) filter (where c.payment_order_id is null and c.redeemed_at is null),
        'codesUsed', count(*) filter (where c.payment_order_id is null and c.redeemed_at is not null),
        'recentPayments', coalesce((
            select jsonb_agg(jsonb_build_object(
                'orderId', r.payment_order_id,
                'paidAt', r.created_at,
                'expiresAt', r.expires_at,
                'active', r.expires_at > pg_catalog.now()
            ) order by r.created_at desc)
            from (
                select payment_order_id, created_at, expires_at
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
