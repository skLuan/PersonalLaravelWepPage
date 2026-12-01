import { defineConfig } from 'vitest/config';

// Unit tests for resources/js/World (no WebGL: the renderer is faked).
//   npm test
export default defineConfig({
    test: {
        root: new URL('../..', import.meta.url).pathname,
        include: ['tests/js/unit/**/*.test.js'],
        environment: 'jsdom',
        // pretendToBeVisual: requestAnimationFrame + visibilityState "visible"
        environmentOptions: { jsdom: { pretendToBeVisual: true } },
        restoreMocks: true,
    },
});
