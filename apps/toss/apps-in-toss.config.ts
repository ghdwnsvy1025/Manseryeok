import { defineConfig } from "@apps-in-toss/web-framework/config";

// 앱인토스 기술 시험 (2026-12-02). appName은 콘솔에 등록하면 바꿀 수 없다 — 아직 임시 이름이다.
export default defineConfig({
  appName: "sajucow-diary",
  permissions: [],
  navigationBar: { withBackButton: true, withHomeButton: false, withTitle: true, theme: "light" },
  webView: { bounces: false, pullToRefreshEnabled: false },
  webBundleDir: "dist",
});
