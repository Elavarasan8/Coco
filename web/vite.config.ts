import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const api = "http://127.0.0.1:8765";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/session": api,
      "/book": api,
      "/catalog": api,
      "/day-book": api,
      "/health": api,
      "/locks": api,
      "/farms": api,
      "/cycles": api,
      "/agreements": api,
      "/loads": api,
      "/harvest-lines": api,
      "/workers": api,
      "/pay-runs": api,
      "/insights": api,
      "/explain": api,
      "/stock-counts": api,
      "/share": api,
      "/invoice-steps": api,
    },
  },
  preview: {
    proxy: {
      "/session": api,
      "/book": api,
      "/catalog": api,
      "/day-book": api,
      "/health": api,
      "/locks": api,
      "/farms": api,
      "/cycles": api,
      "/agreements": api,
      "/loads": api,
      "/harvest-lines": api,
      "/workers": api,
      "/pay-runs": api,
      "/insights": api,
      "/explain": api,
      "/stock-counts": api,
      "/share": api,
      "/invoice-steps": api,
    },
  },
});
