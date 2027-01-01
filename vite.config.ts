import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * The Vite entry is `app.html`, not `index.html`, on purpose:
 *
 *   app.html      the source entry (tracked, what you edit)
 *   index.html    the published build (generated, gitignored)
 *
 * That lets the repository directory double as the web root - drop the build
 * at ./index.html and any static server picks it up - without the build ever
 * overwriting the source entry. `npm run build` fails cleanly if the entry is
 * missing, and `deploy/publish.sh` regenerates index.html.
 *
 * The dev server still answers `/` with the entry, so local URLs are unchanged.
 */
function devEntryAlias() {
  return {
    name: "dev-entry-alias",
    apply: "serve" as const,
    configureServer(server: { middlewares: { use: (fn: (req: { url?: string }, res: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((req, _res, next) => {
        if (!req.url || req.url === "/" || req.url.startsWith("/?")) req.url = "/app.html";
        next();
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile(), devEntryAlias()],
  // Opt-in only: ARENA_PREVIEW=1 npm run dev binds to every interface and
  // accepts any Host header (needed for tunneled preview URLs). Off by default
  // so a dev server on a public box stays on localhost and host-checked.
  server: process.env.ARENA_PREVIEW ? { host: "0.0.0.0", allowedHosts: true } : undefined,
  build: {
    rollupOptions: {
      input: path.resolve(__dirname, "app.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
