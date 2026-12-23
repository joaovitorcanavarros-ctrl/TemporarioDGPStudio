import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("/firebase/") || id.includes("/@firebase/")) return "vendor-firebase";
          if (id.includes("/recharts/") || id.includes("/d3-")) return "vendor-charts";
          if (id.includes("/motion/") || id.includes("/framer-motion/")) return "vendor-motion";
          if (id.includes("/jspdf") || id.includes("/html2canvas")) return "vendor-pdf";
          if (id.includes("/xlsx/") || id.includes("/exceljs/")) return "vendor-sheets";
          if (id.includes("/lucide-react/")) return "vendor-icons";
          if (
            id.includes("/react/") ||
            id.includes("/react-dom/") ||
            id.includes("/react-router") ||
            id.includes("/@tanstack/react-query")
          ) {
            return "vendor-react";
          }
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
  },
});
