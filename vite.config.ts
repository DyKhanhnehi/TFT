import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' để chạy được ở GitHub Pages dạng https://<user>.github.io/<repo>/
export default defineConfig({
  base: './',
  plugins: [react()],
});
