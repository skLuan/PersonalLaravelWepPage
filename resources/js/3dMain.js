// Entry for the 3D background (included by layouts/app.blade.php on portfolio
// and blog pages). It stays tiny: three.js and yuka are loaded on demand, once
// the browser is idle, so they don't compete with the page's own content.
//
// One World per page; the page picks its level with data-level on
// #scene-container, or by URL path (see World/levels/index.js).
// Add ?debug3d to the URL for helpers and logs.

function whenIdle() {
    return new Promise((resolve) => {
        if ("requestIdleCallback" in window) {
            requestIdleCallback(resolve, { timeout: 2000 });
        } else {
            setTimeout(resolve, 0);
        }
    });
}

async function boot() {
    const container = document.querySelector("#scene-container");
    if (!container) return null;

    await whenIdle();
    const [{ World }, { levelFor }, { getProgress }] = await Promise.all([
        import("./World/World.js"),
        import("./World/levels/index.js"),
        import("./fosa/progress.js"),
    ]);

    // data-food-interval (seconds) overrides how often the submarine drops food.
    const interval = Number.parseFloat(container.dataset.foodInterval);
    const world = new World(container, {
        debug: new URLSearchParams(window.location.search).has("debug3d"),
        food: Number.isFinite(interval) ? { interval } : {},
        progress: getProgress(), // La Fosa's memory: the school, its generation, posts read
    });
    await world.loadLevel(levelFor({ id: container.dataset.level, pathname: window.location.pathname }));
    world.start();
    return world;
}

/** Resolves to the World (or null when the page has no #scene-container). */
export const ready = boot();

ready.catch((error) => console.error("[3d]", error));
