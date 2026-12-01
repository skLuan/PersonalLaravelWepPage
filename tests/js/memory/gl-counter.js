// Injected before any page script (page.addInitScript). Counts live WebGL
// objects per context, so a test can tell whether GPU resources are freed.
// Three.js only calls delete* on dispose(), so a growing count = GPU leak.
// A lost context (renderer.forceContextLoss()) frees all of its objects, per
// the WebGL spec, so its counts are dropped.
(() => {
    const keys = ['buffers', 'textures', 'programs', 'framebuffers'];
    const perContext = new Map(); // ctx -> counts (only contexts not lost)

    const countsFor = (ctx) => {
        let counts = perContext.get(ctx);
        if (!counts) {
            counts = Object.fromEntries(keys.map((k) => [k, 0]));
            perContext.set(ctx, counts);
        }
        return counts;
    };

    window.__gl = new Proxy(
        {},
        {
            get(_target, key) {
                if (key === 'contexts') return perContext.size;
                if (!keys.includes(key)) return undefined;
                let total = 0;
                for (const counts of perContext.values()) total += counts[key];
                return total;
            },
            ownKeys: () => [...keys, 'contexts'],
            getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
        }
    );

    const pairs = [
        ['createBuffer', 'deleteBuffer', 'buffers'],
        ['createTexture', 'deleteTexture', 'textures'],
        ['createProgram', 'deleteProgram', 'programs'],
        ['createFramebuffer', 'deleteFramebuffer', 'framebuffers'],
    ];

    for (const Ctx of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
        if (!Ctx) continue;
        for (const [create, del, key] of pairs) {
            const origCreate = Ctx.prototype[create];
            const origDelete = Ctx.prototype[del];
            Ctx.prototype[create] = function (...args) {
                const obj = origCreate.apply(this, args);
                if (obj && perContext.has(this)) countsFor(this)[key]++;
                return obj;
            };
            Ctx.prototype[del] = function (obj) {
                if (obj && perContext.has(this)) countsFor(this)[key]--;
                return origDelete.call(this, obj);
            };
        }
    }

    const origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        const ctx = origGetContext.call(this, type, ...rest);
        if (ctx && /webgl/.test(type) && !perContext.has(ctx)) {
            countsFor(ctx);
            this.addEventListener('webglcontextlost', () => perContext.delete(ctx), { once: true });
        }
        return ctx;
    };
})();
