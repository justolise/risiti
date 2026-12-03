import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const port = Number(env.VITE_PORT);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error('VITE_PORT must be defined as a positive integer in .env');
  }

  return {
    plugins: [tailwindcss(), react()],
    server: { port },
  };
});
