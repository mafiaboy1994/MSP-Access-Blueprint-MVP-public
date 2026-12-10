import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Relative assets make the build work at any GitHub Pages repository path.
  base: "./",
  plugins: [react()],
  test: {
    environment: "node",
    css: { include: [/visual-report\.css(?:\?raw)?$/] },
    coverage: {
      reporter: ["text", "html"]
    }
  }
});

