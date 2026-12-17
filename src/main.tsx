import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initPWAInstall, isStandalonePWA } from "./hooks/usePWAInstall";
import { loadCatalog } from "./i18n/catalogLoader";
import { getLocale, initLocale, subscribeLocale } from "./i18n/localeStore";
import { cacheLocaleInServiceWorker, initPWA } from "./lib/pwaManager";
import { createAppRouter } from "./router";
import "./index.css";

initPWAInstall();

subscribeLocale(() => {
  cacheLocaleInServiceWorker(getLocale());
});

function startLocale() {
  // Installed PWAs pin the locale resolved at install/first launch and ignore later
  // browser-tab language changes.
  void initLocale({ loader: loadCatalog, installed: isStandalonePWA() }).then(() => {
    cacheLocaleInServiceWorker(getLocale());
  });
}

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
    startLocale();
  });
} else {
  createRoot(container).render(app);
  registerServiceWorker();
  startLocale();
}
