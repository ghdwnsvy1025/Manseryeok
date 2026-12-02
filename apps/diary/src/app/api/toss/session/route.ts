// POST /api/toss/session — 토스 사용자 식별키로 우리 세션을 연다 (약속: src/lib/toss/contract.ts).
// 인증 없는 유일한 창구. user_id로 거르는 것을 확인한 db 함수: getSajuProfile(.eq user_id), ensureUserRow(upsert, user_id 행만 — identity.ts에서).
import { getSajuProfile } from "@/lib/db";
import { adminClient } from "@/lib/supabase/admin";
import type { SessionRequest, SessionResponse } from "@/lib/toss/contract";
import { json, open, preflight, readJson } from "@/lib/toss/http";
import { resolveTossUser, tossKeyFromSessionRequest } from "@/lib/toss/identity";
import { TokenSecretError, issueToken, usableSecret } from "@/lib/toss/token";

export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const POST = open(async (request) => {
  const body = (await readJson(request)) as SessionRequest;
  // 토큰을 서명할 수 없으면 사용자를 만들기 전에 멈춘다 (만들어 놓고 토큰을 못 주는 일이 없게)
  if (!usableSecret()) throw new TokenSecretError();
  const tossKey = await tossKeyFromSessionRequest(body);

  const admin = adminClient();
  const { userId, isNew } = await resolveTossUser(admin, tossKey);
  const profile = isNew ? null : await getSajuProfile(admin, userId);
  const { token, expiresAt } = issueToken(userId);
  return json<SessionResponse>(request, { token, expiresAt, hasProfile: Boolean(profile), isNew });
});
