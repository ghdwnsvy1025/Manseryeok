// POST /api/toss/vote — 운세 "맞아요/아니에요" (약속: src/lib/toss/contract.ts).
// fortuneVoteAction(src/app/actions.ts)과 같다: vote 1·-1은 저장(바꾸기), 0은 취소(그 날짜 행 삭제).
// 이유(reason): 보내지 않으면 건드리지 않는다, null이면 지운다, 목록 밖 값은 버린다(null).
// user_id로 거르는 것을 확인한 db 함수: saveFortuneVote(upsert — user_id 행만, onConflict user_id,fortune_date), deleteFortuneVote(.eq user_id).
import { VOTE_REASONS, deleteFortuneVote, saveFortuneVote, type VoteReason } from "@/lib/db";
import { parseYmd, todayKST } from "@/lib/time";
import { TossHttpError } from "@/lib/toss/errors";
import { authed, json, preflight, readJson } from "@/lib/toss/http";

export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const POST = authed(async ({ request, userId, admin }) => {
  const body = await readJson(request);
  const date = typeof body.date === "string" ? body.date : "";
  const vote = body.vote;
  // 2026-12-07 점검: 꼴만 보면 "2026-13-45"는 DB에서 500, 앞날도 저장됐다 — 있는 날짜이고 오늘(한국)을 넘지 않을 때만
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !parseYmd(date) || date > todayKST()) throw new TossHttpError(400, "날짜가 올바르지 않아요.", "date");
  if (vote !== 1 && vote !== -1 && vote !== 0) throw new TossHttpError(400, "투표 값이 올바르지 않아요.", "vote");
  const reason = body.reason === undefined ? undefined : (VOTE_REASONS as readonly string[]).includes(String(body.reason)) ? (String(body.reason) as VoteReason) : null;

  if (vote === 0) await deleteFortuneVote(admin, userId, date);
  else await saveFortuneVote(admin, userId, date, vote, reason);
  return json(request, { ok: true });
});
