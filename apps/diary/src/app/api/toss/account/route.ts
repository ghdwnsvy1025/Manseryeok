// DELETE /api/toss/account — 기록·생년월일·계정을 모두 지운다. 되돌릴 수 없다 (약속: src/lib/toss/contract.ts).
// deleteAllAction(src/app/actions.ts)의 지우는 부분과 같은 순서: 본인 행(자식 → 부모) → 운세 캐시 → 계정.
// night_toss_users 행은 auth.users 삭제에 딸려 지워진다(0008의 on delete cascade). 중간에 실패하면 계정은 남는다(500) — 다시 누르면 이어서 지운다.
// user_id로 거르는 것을 확인한 db 함수: deleteAllUserRows(표마다 .delete().eq user_id), deleteFortunesAsAdmin(.eq user_id, 빈 id면 던진다).
import { deleteAllUserRows, deleteFortunesAsAdmin } from "@/lib/db";
import { authed, noContent, preflight } from "@/lib/toss/http";

export const dynamic = "force-dynamic";

export const OPTIONS = preflight;

export const DELETE = authed(async ({ request, userId, admin }) => {
  await deleteAllUserRows(admin, userId);
  await deleteFortunesAsAdmin(admin, userId);
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw new Error(`계정 지우기: ${error.message}`);
  return noContent(request);
});
