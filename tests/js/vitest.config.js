import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Unit tests for resources/js/World (no WebGL: the renderer is faked).
//   npm test
export default defineConfig({
    test: {
        // fileURLToPath, not URL.pathname: "/C:/…" breaks on Windows.
        root: fileURLToPath(new URL('../..', import.meta.url)),
        include: ['tests/js/unit/**/*.test.js'],
        environment: 'jsdom',
        // pretendToBeVisual: requestAnimationFrame + visibilityState "visible"
        environmentOptions: { jsdom: { pretendToBeVisual: true } },
        restoreMocks: true,
    },
});
