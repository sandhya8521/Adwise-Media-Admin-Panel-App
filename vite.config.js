import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(() => ({
  plugins: [
    react(),
    tailwindcss(),
  ],

  server: {
    // Accessible from local network & Cloudflare Tunnel
    host: true,

    // Dedicated Admin Panel Port
    port: 5174,
    strictPort: true,

    // Don't automatically open browser
    open: false,

    // Enable CORS for local development
    cors: true,

    // Allow Cloudflare Tunnel domains
    allowedHosts: [
      ".trycloudflare.com",
    ],

    // Stable HMR over HTTPS tunnels
    hmr: {
      protocol: "wss",
      clientPort: 443,
    },
  },

  preview: {
    host: true,
    port: 4174,
    strictPort: true,
  },
}));