// Boots the real entry point, then exposes it to Playwright as window.__3d.
const params = new URLSearchParams(window.location.search);
document.querySelector('#scene-container').dataset.level = params.get('level') ?? 'portfolio';

const [{ ready }, { World }, { levels }] = await Promise.all([
    import('@app/3dMain.js'),
    import('@app/World/World.js'),
    import('@app/World/levels/index.js'),
]);

window.__3d = { World, levels, world: await ready };
document.documentElement.dataset.ready = '1';
