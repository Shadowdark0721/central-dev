import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { LiquidBackground } from "./components/LiquidBackground";
import { initLiquidGlass } from "./lib/liquidGlass";
import "./index.css";

initLiquidGlass();

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <BrowserRouter>
        <LiquidBackground />
        <div className="lg-shell" style={{ position: "relative", zIndex: 1 }}>
          <App />
        </div>
      </BrowserRouter>
    </StrictMode>,
  );
}
