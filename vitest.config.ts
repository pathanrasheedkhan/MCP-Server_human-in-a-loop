import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["apps/server/src/**/*.{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}"],
    exclude: [
      "**/dist/**",
      "**/node_modules/**",
      "**/coverage/**",
      "**/build/**",
      "**/out/**",
      "**/.next/**",
      "**/.turbo/**",
      "**/.vite/**",
      "**/storybook-static/**",
    ],
  },
});
