-- مزرعتي: قاعدة بيانات Supabase مع عزل بيانات كل عميل عبر RLS.
-- نفّذ الملف في Supabase SQL Editor بعد إنشاء المشروع.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'owner' check (role in ('owner','worker','platform_admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_name text not null default 'شهري',
  starts_at date not null default current_date,
  ends_at date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.farms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  location text,
  created_at timestamptz not null default now()
);
create table if not exists public.farm_members (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_role text not null default 'worker' check(member_role in ('manager','worker','viewer')),
  created_at timestamptz not null default now(),
  unique(farm_id,user_id)
);
create table if not exists public.barns (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  name text not null,
  capacity integer not null check(capacity > 0),
  created_at timestamptz not null default now()
);
create table if not exists public.flocks (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references public.barns(id) on delete cascade,
  name text not null,
  initial_birds integer not null check(initial_birds > 0),
  start_date date not null,
  status text not null default 'نشطة',
  created_at timestamptz not null default now()
);
create table if not exists public.daily_records (
  id uuid primary key default gen_random_uuid(),
  flock_id uuid not null references public.flocks(id) on delete cascade,
  record_date date not null,
  age_days integer,
  deaths integer not null default 0 check(deaths >= 0),
  avg_weight_g numeric(10,2),
  temperature numeric(5,2),
  humidity numeric(5,2),
  water_liters numeric(12,2),
  feed_kg numeric(12,2),
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.feed_transactions (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  transaction_type text not null check(transaction_type in ('شراء','صرف')),
  feed_name text not null,
  quantity_kg numeric(12,2) not null check(quantity_kg > 0),
  unit_price numeric(12,2),
  transaction_date date not null,
  created_at timestamptz not null default now()
);
create table if not exists public.health_records (
  id uuid primary key default gen_random_uuid(),
  flock_id uuid not null references public.flocks(id) on delete cascade,
  record_date date not null,
  record_type text not null,
  product_name text not null,
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  transaction_type text not null check(transaction_type in ('مصروف','مبيعات')),
  description text not null,
  amount numeric(14,2) not null check(amount > 0),
  transaction_date date not null,
  party_name text,
  created_at timestamptz not null default now()
);

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='platform_admin') $$;

create or replace function public.has_active_subscription()
returns boolean language sql stable security definer set search_path=public
as $$ select public.is_platform_admin() or exists(
  select 1 from public.subscriptions s
  where s.user_id=auth.uid() and s.is_active=true
  and s.starts_at <= current_date and s.ends_at >= current_date
) $$;

create or replace function public.can_access_farm(fid uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.farms f where f.id=fid and f.owner_id=auth.uid())
or exists(select 1 from public.farm_members m where m.farm_id=fid and m.user_id=auth.uid())
or public.is_platform_admin() $$;

create or replace function public.can_manage_farm(fid uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.farms f where f.id=fid and f.owner_id=auth.uid())
or exists(select 1 from public.farm_members m where m.farm_id=fid and m.user_id=auth.uid() and m.member_role in ('manager','worker'))
or public.is_platform_admin() $$;

-- إنشاء ملف شخصي تلقائياً لكل مستخدم جديد.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public
as $$ begin
 insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''));
 return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

-- منع العميل من تغيير دوره أو الاشتراك بنفسه.
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.farms enable row level security;
alter table public.farm_members enable row level security;
alter table public.barns enable row level security;
alter table public.flocks enable row level security;
alter table public.daily_records enable row level security;
alter table public.feed_transactions enable row level security;
alter table public.health_records enable row level security;
alter table public.financial_transactions enable row level security;

drop policy if exists "profile read self admin" on public.profiles;
create policy "profile read self admin" on public.profiles for select using(id=auth.uid() or public.is_platform_admin());
drop policy if exists "profile update self name" on public.profiles;
create policy "profile update self name" on public.profiles for update using(id=auth.uid()) with check(id=auth.uid() and role='owner');
drop policy if exists "subscription read own admin" on public.subscriptions;
create policy "subscription read own admin" on public.subscriptions for select using(user_id=auth.uid() or public.is_platform_admin());

drop policy if exists "farms select" on public.farms;
create policy "farms select" on public.farms for select using(public.can_access_farm(id));
drop policy if exists "farms insert owner" on public.farms;
create policy "farms insert owner" on public.farms for insert with check(owner_id=auth.uid() and public.has_active_subscription());
drop policy if exists "farms update owner" on public.farms;
create policy "farms update owner" on public.farms for update using(owner_id=auth.uid() or public.is_platform_admin()) with check(owner_id=auth.uid() or public.is_platform_admin());
drop policy if exists "farms delete owner" on public.farms;
create policy "farms delete owner" on public.farms for delete using(owner_id=auth.uid() or public.is_platform_admin());

drop policy if exists "members select" on public.farm_members;
create policy "members select" on public.farm_members for select using(public.can_access_farm(farm_id));
drop policy if exists "members manage" on public.farm_members;
create policy "members manage" on public.farm_members for all using(public.can_manage_farm(farm_id)) with check(public.can_manage_farm(farm_id));

drop policy if exists "barns access" on public.barns;
create policy "barns access" on public.barns for all using(public.can_access_farm(farm_id)) with check(public.can_manage_farm(farm_id) and public.has_active_subscription());
drop policy if exists "flocks access" on public.flocks;
create policy "flocks access" on public.flocks for all using(exists(select 1 from public.barns b where b.id=barn_id and public.can_access_farm(b.farm_id))) with check(exists(select 1 from public.barns b where b.id=barn_id and public.can_manage_farm(b.farm_id) and public.has_active_subscription()));
drop policy if exists "daily access" on public.daily_records;
create policy "daily access" on public.daily_records for all using(exists(select 1 from public.flocks fl join public.barns b on b.id=fl.barn_id where fl.id=flock_id and public.can_access_farm(b.farm_id))) with check(exists(select 1 from public.flocks fl join public.barns b on b.id=fl.barn_id where fl.id=flock_id and public.can_manage_farm(b.farm_id) and public.has_active_subscription()));
drop policy if exists "feed access" on public.feed_transactions;
create policy "feed access" on public.feed_transactions for all using(public.can_access_farm(farm_id)) with check(public.can_manage_farm(farm_id) and public.has_active_subscription());
drop policy if exists "health access" on public.health_records;
create policy "health access" on public.health_records for all using(exists(select 1 from public.flocks fl join public.barns b on b.id=fl.barn_id where fl.id=flock_id and public.can_access_farm(b.farm_id))) with check(exists(select 1 from public.flocks fl join public.barns b on b.id=fl.barn_id where fl.id=flock_id and public.can_manage_farm(b.farm_id) and public.has_active_subscription()));
drop policy if exists "finance access" on public.financial_transactions;
create policy "finance access" on public.financial_transactions for all using(public.can_access_farm(farm_id)) with check(public.can_manage_farm(farm_id) and public.has_active_subscription());

create or replace view public.my_subscription_status as
select s.is_active and s.starts_at<=current_date and s.ends_at>=current_date as is_active,
       s.ends_at, s.plan_name
from public.subscriptions s where s.user_id=auth.uid()
order by s.created_at desc limit 1;

-- مهم: بعد أول تسجيل لحسابك، غيّر دور حسابك إلى platform_admin من SQL Editor
-- استبدل البريد ببريدك الحقيقي:
-- update public.profiles set role='platform_admin' where id=(select id from auth.users where email='YOUR_EMAIL_HERE');
-- ثم أضف اشتراكك الأول:
-- insert into public.subscriptions(user_id,plan_name,starts_at,ends_at,is_active)
-- select id,'مالك النظام',current_date,current_date+3650,true from auth.users where email='YOUR_EMAIL_HERE';
