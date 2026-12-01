import { defineConfig } from '@playwright/test';

const port = Number(process.env.HARNESS_PORT ?? 5175);

// Memory tests for the 3D background. Run in the Playwright image:
//   npm run test:memory
export default defineConfig({
    testDir: './memory',
    timeout: 120_000,
    workers: 1, // heap numbers are only meaningful one page at a time
    reporter: [['list']],
    use: {
        baseURL: `http://127.0.0.1:${port}`,
        viewport: { width: 1280, height: 800 },
        launchOptions: {
            // Software WebGL in headless Chromium (no GPU in Docker/CI)
            args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
        },
    },
    webServer: {
        command: 'npx vite --config tests/js/vite.config.js',
        cwd: '../..',
        port,
        reuseExistingServer: true,
        env: { HARNESS_PORT: String(port) },
    },
});
