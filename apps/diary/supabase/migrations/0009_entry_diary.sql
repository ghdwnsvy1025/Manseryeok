-- 사주카우 일기 — 일기 창 (2026-12-17, 명세 77 · 주인 "일기 쓰는 것을 더 강조하고싶어")
--
-- diary: 쓰기 화면의 "일기 쓰기" 버튼으로 여는 큰 창에 길게 쓴 일기 한 편(5,000자까지, 이모티콘 포함).
--   note는 그대로 두고 뜻만 "오늘의 한마디"(짧게)로 바뀐다. 지난 기록의 note는 그대로 남는다.
--   일기 글은 운세(AI) 글감에도 이용 통계에도 가지 않는다 — 본인 화면에만.
-- 여러 번 실행해도 안전하다. 적용: Supabase Dashboard → SQL Editor에 붙여 넣고 Run.
-- 코드는 이 열이 없어도 읽기는 된다(열 없음 오류면 diary 없이 다시 읽는다). 다만 일기를 적어 저장하면
-- 일기를 버리지 않으려고 저장을 실패로 돌린다 — 웹을 올리기 전에 이 파일을 먼저 적용한다.

begin;

alter table public.night_entries
  add column if not exists diary text check (char_length(diary) <= 5000);

commit;
