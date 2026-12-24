import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative base so the build works under /on-the-chop/ on GitHub Pages and anywhere else.
export default defineConfig({ base: './', plugins: [react()] })
