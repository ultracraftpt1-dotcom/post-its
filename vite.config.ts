import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// A pasta docs é a que o GitHub Pages publica.
// Tudo num único HTML, para a app abrir com duplo clique, sem servidor.
export default defineConfig({ base: './', build: { outDir: 'docs' }, plugins: [react(), viteSingleFile()] })
