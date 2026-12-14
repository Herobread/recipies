// astro.config.mjs
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://herobread.github.io",
  base: "/recipies",
  build: {
    inlineStylesheets: "always",
  },
  prefetch: {
    prefetchAll: true,
    defaultStrategy: "load",
  },
  vite: {
    server: {
      allowedHosts: [".ngrok-free.dev", ".ngrok-free.app", ".trycloudflare.com"],
    },
  },
});
