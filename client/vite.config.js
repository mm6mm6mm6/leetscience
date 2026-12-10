import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// В разработке запросы /api и /socket.io идут через dev-сервер Vite на backend,
// поэтому клиент везде обращается по относительному адресу, как за nginx в Docker
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.API_PROXY_TARGET || 'http://localhost:3000';
  return {
    plugins: [react()],
    server: {
      host: true,
      port: 5173,
      proxy: {
        '/api': { target, changeOrigin: true },
        '/socket.io': { target, changeOrigin: true, ws: true }
      }
    }
  };
});
