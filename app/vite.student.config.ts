import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { mespeakLatin1 } from './scripts/mespeak-latin1.mjs'
export default defineConfig({ plugins: [mespeakLatin1, react()], base: '/s/', build: { outDir: 'dist-student', emptyOutDir: true, rollupOptions: { input: 'student.html' } } })
