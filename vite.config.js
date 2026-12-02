import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    // Allow the sandbox/preview proxy host as well as any LAN host.
    allowedHosts: true,
    strictPort: false,
  },
  build: {
    // Leaflet and the React runtime change far less often than app code, so
    // they get their own long-lived chunks.
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          leaflet: ['leaflet'],
        },
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 5299,
    allowedHosts: true,
  },
});
