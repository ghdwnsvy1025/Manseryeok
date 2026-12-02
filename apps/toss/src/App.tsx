import { Component, useCallback, useEffect, useState, type ReactNode } from "react";
import ErrorScreen from "@/app/error";
import { BottomNav } from "@/components/BottomNav";
import { PageSkeleton } from "@/components/PageSkeleton";
import { TouchFx } from "@/components/TouchFx";
import { formatKoreanDate, todayKST } from "@/lib/time";
import { currentRoute, navigate, useRoute, type Route } from "./router";
import { Privacy, Terms } from "./screens/Legal";
import { Me } from "./screens/Me";
import { Soon, OutsideToss } from "./screens/Misc";
import { Onboarding } from "./screens/Onboarding";
import { Settings } from "./screens/Settings";
import { Stack } from "./screens/Stack";
import { Today } from "./screens/Today";
import { AiNotice, Welcome } from "./screens/Welcome";
import { Write } from "./screens/Write";
import { OutsideTossError, startSession } from "./toss/session";

type Boot = { kind: "loading" } | { kind: "ready" } | { kind: "outside" } | { kind: "error"; error: Error };

/** 생년월일이 없어도 볼 수 있는 화면 */
const OPEN_PATHS = new Set(["/onboarding", "/privacy", "/terms"]);

function Screen({ route }: { route: Route }) {
  switch (route.path) {
    case "/":
      return <Today />;
    case "/write":
      // 주소의 ?date=만 바뀌어도 화면을 새로 만든다
      return <Write key={route.href} />;
    case "/onboarding":
      return <Onboarding />;
    case "/welcome":
      return <Welcome />;
    case "/welcome/notice":
      return <AiNotice />;
    case "/me":
      // 달 넘기기(?m=) · 달력/60갑자(?view=)는 같은 화면 안에서 바뀐다 — 열쇠를 주지 않는다
      return <Me />;
    case "/settings":
      return <Settings />;
    case "/privacy":
      // 앱인토스판 글 (screens/Legal.tsx) — 웹판 글에는 Google 연결 · 유료 풀이 이야기가 있어 따로 썼다
      return <Privacy />;
    case "/terms":
      return <Terms />;
    default:
      // /me · /stats …: 아직 없는 화면
      return <Soon />;
  }
}

/** 화면을 그리다 난 오류 — 원래 앱의 error.tsx 화면으로 */
class RenderGuard extends Component<{ resetKey: string; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (this.state.error) return <ErrorScreen error={this.state.error} reset={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}

export function App() {
  const route = useRoute();
  const [boot, setBoot] = useState<Boot>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    startSession().then(
      (info) => {
        if (!alive) return;
        // 생년월일이 아직 없으면 어느 주소로 열었든 온보딩부터 (히스토리를 쌓지 않는다 — 뒤로 = 미니앱 종료)
        const at = currentRoute();
        if (!info.hasProfile && !OPEN_PATHS.has(at.path)) navigate(`/onboarding?next=${encodeURIComponent(at.path === "/write" ? at.href : "/")}`, "replace");
        setBoot({ kind: "ready" });
      },
      (e: unknown) => {
        if (!alive) return;
        if (e instanceof OutsideTossError) setBoot({ kind: "outside" });
        else setBoot({ kind: "error", error: e instanceof Error ? e : new Error(String(e)) });
      },
    );
    return () => {
      alive = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setBoot({ kind: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  let body: ReactNode;
  if (boot.kind === "loading") body = <PageSkeleton title={formatKoreanDate(todayKST())} cards={2} />;
  else if (boot.kind === "outside") body = <OutsideToss />;
  else if (boot.kind === "error") body = <ErrorScreen error={boot.error} reset={retry} />;
  else
    body = (
      <RenderGuard resetKey={route.href}>
        {/* 약관 · 방침은 보던 화면 위에 띄운다 — 보던 화면(적던 값)을 살려 둔다 */}
        <Stack route={route} render={(r) => <Screen route={r} />} />
      </RenderGuard>
    );

  return (
    <>
      {/* apps/diary의 layout.tsx와 같은 틀 */}
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-6 pb-28">{body}</div>
      {/* 아래 탭(오늘 · 쓰기 · 나)은 원래 조각 그대로. 온보딩 · 환영 · 약관에서는 조각이 스스로 숨는다. "나"는 아직 준비 중 화면으로 간다 */}
      {boot.kind === "ready" && <BottomNav />}
      <TouchFx />
    </>
  );
}
