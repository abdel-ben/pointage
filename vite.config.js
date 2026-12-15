import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' : le site est servi sous https://abdel-ben.github.io/pointage/
export default defineConfig({
  base: './',
  plugins: [react()],
});
