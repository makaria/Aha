import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { createAppRouter } from "./router";

export { GAMES } from "./config/games";

export async function render(url: string, basepath = "/"): Promise<string> {
  const history = createMemoryHistory({ initialEntries: [url] });
  const router = createAppRouter({ history, basepath });
  await router.load();

  return renderToString(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
}
