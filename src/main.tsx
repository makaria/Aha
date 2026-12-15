import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initPWAInstall } from "./hooks/usePWAInstall";
import { initPWA } from "./lib/pwaManager";
import { createAppRouter } from "./router";
import "./index.css";

initPWAInstall();

const base = import.meta.env.BASE_URL;
const router = createAppRouter({ basepath: base });
const container = document.getElementById("root")!;

const app = (
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>
);

function registerServiceWorker() {
  if (
    !import.meta.env.PROD ||
    typeof window === "undefined" ||
    window.location.protocol === "file:" ||
    !("serviceWorker" in navigator)
  ) {
    return;
  }

  if (document.readyState === "complete") {
    void initPWA(base);
  } else {
    window.addEventListener(
      "load",
      () => {
        void initPWA(base);
      },
      { once: true },
    );
  }
}

if (container.firstElementChild !== null) {
  void router.load().finally(() => {
    createRoot(container).render(app);
    registerServiceWorker();
  });
} else {
  createRoot(container).render(app);
  registerServiceWorker();
}
