import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  // The port only matters for the local dev server, so production builds don't need it.
  let port: number | undefined;
  if (command === 'serve') {
    port = Number(env.VITE_PORT);
    if (!Number.isInteger(port) || port <= 0) {
      throw new Error('VITE_PORT must be defined as a positive integer in .env');
    }
  }

  return {
    plugins: [tailwindcss(), react()],
    server: port ? { port } : undefined,
  };
});
