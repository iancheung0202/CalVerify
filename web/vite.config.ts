import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const api = ["/config", "/brand", "/class-roles", "/login", "/logout", "/me", "/search", "/student-entries", "/update-entry-color", "/update-entry-notes",
  "/update-entry-discord-username", "/roles", "/discord", "/link-sheet", "/delete-sheet", "/rename-sheet", "/sheet-manifest"];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 3000, proxy: Object.fromEntries(api.map((p) => [p, "http://localhost:4187"])) },
});
