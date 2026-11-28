import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, /api and /socket.io are proxied to the Express server so the httpOnly cookie works same-origin.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/uploads': { target: 'http://localhost:4000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
});
