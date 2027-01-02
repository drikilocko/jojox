begin;

alter table public.vip_payments
    add column if not exists duration_months integer not null default 1;

alter table public.vip_payments
    drop constraint if exists vip_payments_duration_months_check;
alter table public.vip_payments
    add constraint vip_payments_duration_months_check
    check (duration_months between 1 and 100);

drop function if exists public.register_vip_payment(text, uuid);

create or replace function public.register_vip_payment(
    p_order_id text,
    p_user_id uuid,
    p_create boolean,
    p_months integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    pay public.vip_payments%rowtype;
    order_plan text;
begin
    if p_order_id is null or p_order_id !~ '^(PASS|PREM)-[0-9]{1,20}$' then
        raise exception 'Invalid subscription order id' using errcode = '22023';
    end if;
    if p_user_id is null then
        raise exception 'Sign-in required' using errcode = '42501';
    end if;
    if p_months is null or p_months < 1 or p_months > 100 then
        raise exception 'Subscription duration must be between 1 and 100 months' using errcode = '22023';
    end if;
    order_plan := case when p_order_id like 'PREM-%' then 'premium' else 'standard' end;

    if p_create then
        insert into public.vip_payments (order_id, user_id, plan, amount_xof, duration_months)
        values (
            p_order_id,
            p_user_id,
            order_plan,
            (case when order_plan = 'premium' then 50000 else 30000 end) * p_months,
            p_months
        )
        on conflict (order_id) do nothing;
    end if;

    select * into pay from public.vip_payments where order_id = p_order_id;
    if not found then
        return null;
    end if;
    return jsonb_build_object(
        'orderId', pay.order_id,
        'userId', pay.user_id,
        'plan', pay.plan,
        'amountXof', pay.amount_xof,
        'durationMonths', pay.duration_months,
        'status', pay.status
    );
end;
$$;

create or replace function public.register_vip_payment(
    p_order_id text,
    p_user_id uuid,
    p_create boolean default true
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
    select public.register_vip_payment(p_order_id, p_user_id, p_create, 1);
$$;

revoke all on function public.register_vip_payment(text, uuid, boolean)
    from public, anon, authenticated;
grant execute on function public.register_vip_payment(text, uuid, boolean)
    to service_role;
revoke all on function public.register_vip_payment(text, uuid, boolean, integer)
    from public, anon, authenticated;
grant execute on function public.register_vip_payment(text, uuid, boolean, integer)
    to service_role;

create or replace function public.activate_vip_subscription(p_order_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    pay public.vip_payments%rowtype;
    sub public.vip_subscriptions%rowtype;
begin
    select * into pay from public.vip_payments where order_id = p_order_id for update;
    if not found then
        raise exception 'Unknown subscription order' using errcode = 'P0002';
    end if;

    if pay.status = 'completed' then
        select * into sub from public.vip_subscriptions where user_id = pay.user_id;
        return jsonb_build_object('plan', coalesce(sub.plan, pay.plan), 'expiresAt', sub.expires_at);
    end if;

    update public.vip_payments
    set status = 'completed', completed_at = pg_catalog.now()
    where order_id = p_order_id;

    insert into public.vip_subscriptions as s (user_id, plan, expires_at, updated_at)
    values (
        pay.user_id,
        pay.plan,
        pg_catalog.now() + interval '30 days' * pay.duration_months,
        pg_catalog.now()
    )
    on conflict (user_id) do update
    set expires_at = case
            when s.plan = excluded.plan and s.expires_at > pg_catalog.now()
                then s.expires_at + interval '30 days' * pay.duration_months
            else pg_catalog.now() + interval '30 days' * pay.duration_months
        end,
        plan = excluded.plan,
        updated_at = pg_catalog.now()
    returning * into sub;

    return jsonb_build_object('plan', sub.plan, 'expiresAt', sub.expires_at);
end;
$$;

revoke all on function public.activate_vip_subscription(text)
    from public, anon, authenticated;
grant execute on function public.activate_vip_subscription(text)
    to service_role;

create or replace function public.vip_admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    price_xof constant integer := 30000;
    premium_xof constant integer := 50000;
    month_start timestamptz := pg_catalog.date_trunc('month', pg_catalog.now());
    result jsonb;
begin
    perform public.vip_require_admin();

    select jsonb_build_object(
        'priceXof', price_xof,
        'premiumPriceXof', premium_xof,
        'members', (select count(*) from public.profiles p where p.role <> 'admin'),
        'activePremium', (select count(*) from public.vip_subscriptions s
                          where s.plan = 'premium' and s.expires_at > pg_catalog.now()),
        'openRequests', (select count(*) from public.vip_custom_requests q where not q.handled),
        'activeSubscribers', (select count(*) from public.vip_subscriptions s where s.expires_at > pg_catalog.now()),
        'activePaid', (select count(*) from public.vip_subscriptions s where s.expires_at > pg_catalog.now()),
        'activeCodes', 0,
        'paidTotal', count(*),
        'paidThisMonth', count(*) filter (where pay.completed_at >= month_start),
        'paidLast7Days', count(*) filter (where pay.completed_at >= pg_catalog.now() - interval '7 days'),
        'revenueTotalXof', coalesce(sum(pay.amount_xof), 0),
        'revenueThisMonthXof', coalesce(sum(pay.amount_xof) filter (where pay.completed_at >= month_start), 0),
        'codesUnused', 0,
        'codesUsed', 0,
        'recentPayments', coalesce((
            select jsonb_agg(jsonb_build_object(
                'orderId', r.order_id,
                'paidAt', r.completed_at,
                'expiresAt', r.expires_at,
                'active', coalesce(r.expires_at > pg_catalog.now(), false),
                'plan', r.plan,
                'amountXof', r.amount_xof,
                'username', r.username,
                'email', r.email
            ) order by r.completed_at desc)
            from (
                select x.order_id, x.completed_at, x.plan, x.amount_xof, s.expires_at, p.username, u.email
                from public.vip_payments x
                left join public.vip_subscriptions s on s.user_id = x.user_id
                left join public.profiles p on p.id = x.user_id
                left join auth.users u on u.id = x.user_id
                where x.status = 'completed'
                order by x.completed_at desc
                limit 10
            ) r
        ), '[]'::jsonb)
    )
    into result
    from public.vip_payments pay
    where pay.status = 'completed';

    return result;
end;
$$;

revoke all on function public.vip_admin_stats() from public, anon;
grant execute on function public.vip_admin_stats() to authenticated;

commit;
