import { fileURLToPath } from 'node:url';

export const glCounterPath = fileURLToPath(new URL('./gl-counter.js', import.meta.url));

/**
 * Snapshot after a forced GC: JS heap, event listeners on window/document,
 * and live WebGL objects (from gl-counter.js).
 */
export async function measure(page, cdp) {
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');

    const listeners = {};
    for (const target of ['window', 'document']) {
        const { result } = await cdp.send('Runtime.evaluate', { expression: target });
        const { listeners: list } = await cdp.send('DOMDebugger.getEventListeners', {
            objectId: result.objectId,
        });
        listeners[target] = list.length;
        await cdp.send('Runtime.releaseObject', { objectId: result.objectId });
    }

    const gl = await page.evaluate(() => ({ ...window.__gl }));

    return { heapMB: +(usedSize / 1024 / 1024).toFixed(2), listeners, gl };
}

export function diff(before, after) {
    return {
        heapMB: +(after.heapMB - before.heapMB).toFixed(2),
        listeners: {
            window: after.listeners.window - before.listeners.window,
            document: after.listeners.document - before.listeners.document,
        },
        gl: Object.fromEntries(Object.keys(after.gl).map((k) => [k, after.gl[k] - before.gl[k]])),
    };
}

/** Scroll the page and resize the viewport, the way a visitor would. */
export async function exercise(page, { resizes = 30, scrolls = 50 } = {}) {
    for (let i = 0; i < resizes; i++) {
        await page.setViewportSize(i % 2 ? { width: 1280, height: 800 } : { width: 1024, height: 700 });
        await page.waitForTimeout(50);
    }
    for (let i = 0; i < scrolls; i++) {
        await page.mouse.wheel(0, i % 10 < 5 ? 400 : -400);
        await page.waitForTimeout(30);
    }
}
