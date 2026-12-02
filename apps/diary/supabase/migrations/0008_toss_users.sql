-- 사주카우 일기 — 앱인토스 사용자 (2026-12-02, src/lib/toss/identity.ts)
--
-- 토스가 준 사용자 식별키(toss_key)와 우리 사용자(auth.users)를 잇는다. 한 식별키 = 한 사용자, 한 사용자 = 한 식별키.
-- 계정을 지우면(auth.users 삭제) 이 행도 같이 사라진다(on delete cascade).
-- RLS를 켜고 정책을 두지 않는다 = 사용자 클라이언트(anon·authenticated)는 읽지도 쓰지도 못하고, 서버의 service role만 다룬다.
-- 여러 번 실행해도 안전하다. 적용: Supabase Dashboard → SQL Editor에 붙여 넣고 Run.
-- 적용 전에는 /api/toss/session과 그 뒤의 모든 /api/toss/* 창구가 500·401을 낸다 (기존 웹은 이 표를 쓰지 않는다).

begin;

create table if not exists public.night_toss_users (
  toss_key    text primary key,
  user_id     uuid not null unique references auth.users(id) on delete cascade,
  created_at  timestamptz default now()
);

alter table public.night_toss_users enable row level security;

-- 정책 없음(일부러). 혹시 남아 있을 기본 권한도 거둔다 — service role은 RLS를 우회하므로 영향이 없다
revoke all on table public.night_toss_users from anon, authenticated;

commit;
