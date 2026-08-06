import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { LiquidBackground } from "./components/LiquidBackground";
import { initLiquidGlass } from "./lib/liquidGlass";
import "./index.css";

initLiquidGlass();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <LiquidBackground />
      <div className="relative z-10">
        <App />
      </div>
    </BrowserRouter>
  </StrictMode>,
);
