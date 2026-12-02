import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { installRouter } from "./router";
import "./styles.css";

// 사주카우 일기 — 앱인토스판. 화면 조각은 apps/diary의 것을 그대로 쓰고, 자료는 우리 서버의 /api/toss/* 창구에서 읽는다.
installRouter();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
