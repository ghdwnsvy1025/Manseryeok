import { defineConfig } from "@apps-in-toss/web-framework/config";

// 앱인토스 기술 시험 (2026-12-02). appName은 콘솔에 등록한 이름(2026-12-03)이다 — 바꿀 수 없다.
export default defineConfig({
  appName: "sajucow-diary",
  permissions: [],
  navigationBar: { withBackButton: true, withHomeButton: false, withTitle: true, theme: "light" },
  webView: { bounces: false, pullToRefreshEnabled: false },
  webBundleDir: "dist",
});
