// 앱인토스 기술 시험(2026-12-02)용 운세 카드 재료 — 가상 인물(실제 사람 아님), 모델 호출 없음, DB 안 읽음.
// 실행 (apps/diary): npx vitest run --config vitest.scripts.config.ts scripts/toss-fixture.migrate.ts
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { computeProfile } from "@/lib/profile";
import { dayGanji } from "@/lib/ganji";

test("토스 시험용 카드 재료", async () => {
  const { computeFortune, FORTUNE_VERSION } = await import("@/lib/fortune");
  const input = { name: "달이", gender: "female" as const, calendar: "solar" as const, isLeapMonth: false, birthYear: 1995, birthMonth: 3, birthDay: 14, birthHour: 9, birthMinute: 30, city: "seoul" as const };
  const c = computeProfile(input);
  if (!c.ok) throw new Error("profile");
  const { name: _n, ...birth } = input;
  const date = "2026-12-02";
  const fortune = await computeFortune({ date, pillars: c.value.pillars, profile: birth, entries: [], recent: [] }, { useModel: false });
  const out = path.resolve(__dirname, "../../toss/src/fixtures");
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, "fortune.json"), JSON.stringify({ fortune, ganjiKo: dayGanji(date).ko, version: FORTUNE_VERSION, date }, null, 1), "utf8");
});
