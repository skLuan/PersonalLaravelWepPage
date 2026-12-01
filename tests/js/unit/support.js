// Test doubles for the 3D unit tests.

/** Stands in for THREE.WebGLRenderer (jsdom has no WebGL). */
export function createFakeRenderer() {
    return {
        domElement: document.createElement('canvas'),
        animationLoop: null,
        renders: 0,
        disposed: false,
        contextLost: false,
        setAnimationLoop(fn) {
            this.animationLoop = fn;
        },
        render() {
            this.renders++;
        },
        setSize() {},
        setPixelRatio() {},
        dispose() {
            this.disposed = true;
        },
        forceContextLoss() {
            this.contextLost = true;
        },
    };
}

/**
 * Counts listeners on window and document that are still attached, whether
 * removed by removeEventListener or by an AbortSignal.
 */
export function trackListeners() {
    const proto = EventTarget.prototype;
    const add = proto.addEventListener;
    const remove = proto.removeEventListener;
    const active = new Set();
    const tracked = (target) => target === window || target === document;
    const capture = (options) => (typeof options === 'boolean' ? options : Boolean(options?.capture));

    proto.addEventListener = function (type, fn, options) {
        if (tracked(this) && fn && !options?.signal?.aborted) {
            const entry = { target: this, type, fn, capture: capture(options) };
            active.add(entry);
            // Use the original method so the signal's own listener isn't tracked.
            options?.signal && add.call(options.signal, 'abort', () => active.delete(entry), { once: true });
        }
        return add.call(this, type, fn, options);
    };
    proto.removeEventListener = function (type, fn, options) {
        for (const entry of active) {
            if (entry.target === this && entry.type === type && entry.fn === fn && entry.capture === capture(options)) {
                active.delete(entry);
            }
        }
        return remove.call(this, type, fn, options);
    };

    return {
        get count() {
            return active.size;
        },
        types: () => [...active].map((e) => `${e.target === window ? 'window' : 'document'}:${e.type}`),
        restore() {
            proto.addEventListener = add;
            proto.removeEventListener = remove;
        },
    };
}

/** window.matchMedia stub; set `.matches` and call `.change()` to flip it. */
export function stubReducedMotion(matches = false) {
    const listeners = new Set();
    const query = {
        matches,
        media: '(prefers-reduced-motion: reduce)',
        addEventListener: (_type, fn, options) => {
            listeners.add(fn);
            options?.signal?.addEventListener('abort', () => listeners.delete(fn));
        },
        removeEventListener: (_type, fn) => listeners.delete(fn),
        change(next) {
            this.matches = next;
            listeners.forEach((fn) => fn({ matches: next }));
        },
        get listenerCount() {
            return listeners.size;
        },
    };
    window.matchMedia = () => query;
    return query;
}

export function setScrollY(y) {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    window.dispatchEvent(new Event('scroll'));
}

export function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}
