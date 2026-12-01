import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// Standalone dev server for the 3D harness pages (tests/js/harness).
// No Laravel needed: the pages import resources/js directly.
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
    root: fileURLToPath(new URL('./harness', import.meta.url)),
    // Laravel's public/ (squid model at /3d_meshes/…), served as in the app.
    publicDir: `${repoRoot}public`,
    resolve: {
        alias: [
            // Legacy code imports "/node_modules/three/…", which the app's Vite
            // resolves from the repo root.
            { find: /^\/node_modules\//, replacement: `${repoRoot}node_modules/` },
            // Harness pages import the app's 3D code as "@app/…"
            { find: /^@app\//, replacement: `${repoRoot}resources/js/` },
        ],
    },
    server: {
        host: process.env.VITE_IN_DOCKER === '1' ? '0.0.0.0' : '127.0.0.1',
        port: Number(process.env.HARNESS_PORT ?? 5175),
        strictPort: true,
        fs: { allow: [repoRoot] },
        watch: { usePolling: process.env.VITE_IN_DOCKER === '1', interval: 300 },
    },
});
