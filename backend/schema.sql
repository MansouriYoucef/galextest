create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  phone text not null check (char_length(phone) between 7 and 40),
  email text not null check (char_length(email) between 3 and 254),
  service text not null check (char_length(service) between 1 and 120),
  message text not null default '' check (char_length(message) <= 3000),
  status text not null default 'new' check (status in ('new', 'in_progress', 'closed')),
  email_status text not null default 'pending' check (email_status in ('pending', 'sent', 'failed')),
  sms_status text not null default 'pending' check (sms_status in ('pending', 'sent', 'failed')),
  created_at timestamptz not null default now(),
  privacy_notice_acknowledged_at timestamptz
);

alter table public.submissions
  add column if not exists privacy_notice_acknowledged_at timestamptz;

alter table public.submissions enable row level security;
