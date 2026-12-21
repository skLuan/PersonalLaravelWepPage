import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOSA_KEY, STATS_EVENT, createProgress } from '../../../resources/js/fosa/progress.js';
import { initHud } from '../../../resources/js/fosa/hud.js';
import { initFosa, trackProjects } from '../../../resources/js/fosa/index.js';
import { fakeStorage } from './support.js';

// The HUD (components/fosa/hud.blade.php + stats.blade.php, same data-* hooks;
// tests/Feature/FosaTest.php checks the real markup has them).
function stats(id) {
    return `
        <dl>
            <dd><span data-fosa-stat="alive"></span> of <span data-fosa-stat="max"></span></dd>
            <div data-fosa-live hidden><span data-fosa-meter></span><span data-fosa-stat="fed"></span></div>
            <dd data-fosa-stat="generation"></dd>
            <dd data-fosa-stat="read"></dd>
            <dd data-fosa-stat="light" data-day="Day" data-night="Night"></dd>
        </dl>
        <p data-fosa-note data-grow="Read one." data-full="Full." data-elsewhere="Not here." data-ending="A star."></p>
        <button data-fosa-reset aria-expanded="false">Start over</button>
        <div id="${id}-confirm" data-fosa-confirm hidden>
            <button data-fosa-reset-yes>Yes</button><button data-fosa-reset-no>Keep it</button>
        </div>
        <p role="status" data-fosa-status data-text="Started over."></p>`;
}

function renderHud() {
    document.body.innerHTML = `
        <div data-fosa-hud="bar" hidden>
            <button data-fosa-toggle aria-expanded="false"><span data-fosa-count></span></button>
            <div data-fosa-panel hidden><button data-fosa-close>Close</button>${stats('bar')}</div>
        </div>
        <details data-fosa-hud="menu" hidden><summary><span data-fosa-count></span></summary>${stats('menu')}</details>
        <p id="outside">page</p>`;
    const [bar, menu] = document.querySelectorAll('[data-fosa-hud]');
    const q = (root, selector) => root.querySelector(selector);
    return { bar, menu, q, text: (root, stat) => q(root, `[data-fosa-stat="${stat}"]`).textContent };
}

let storage;
let hud;
const progressFor = () => createProgress({ storage, events: document, now: () => Date.UTC(2026, 11, 19) });

beforeEach(() => {
    storage = fakeStorage();
    delete globalThis.__fosaMemory;
    document.documentElement.lang = 'en';
});

afterEach(() => {
    hud?.stop();
    hud = null;
    document.body.innerHTML = '';
    document.documentElement.className = '';
});

describe('La Fosa HUD', () => {
    it('does nothing on a page without it', () => {
        expect(initHud({ progress: progressFor() })).toBeNull();
    });

    it('shows the saved school where no world swims: counts, generation, posts read, light and a hint', () => {
        storage.setItem(FOSA_KEY, JSON.stringify({ v: 1, generation: 3, school: 4, read: ['a', 'b'] }));
        const { bar, menu, q, text } = renderHud();
        document.documentElement.classList.add('dark');
        hud = initHud({ progress: progressFor() });
        expect(bar.hidden).toBe(false);
        expect(menu.hidden).toBe(false);
        for (const root of [bar, menu]) {
            expect(q(root, '[data-fosa-count]').textContent).toBe('4/7');
            expect(text(root, 'generation')).toBe('3');
            expect(text(root, 'read')).toBe('2');
            expect(text(root, 'light')).toBe('Night');
            expect(q(root, '[data-fosa-live]').hidden).toBe(true); // no hunger without a world
            expect(q(root, '[data-fosa-note]').textContent).toBe('Not here. Read one.');
        }
        document.documentElement.classList.remove('dark');
        document.dispatchEvent(new Event('themechange'));
        expect(text(bar, 'light')).toBe('Day');
    });

    it("follows the world's live numbers, and the saved ones again when it stops", () => {
        const { bar, q, text } = renderHud();
        hud = initHud({ progress: progressFor() });
        const live = (detail) => document.dispatchEvent(new CustomEvent(STATS_EVENT, { detail }));

        live({ alive: 3, maxAlive: 7, hunger: 0.8, generation: 2, ending: false });
        expect(q(bar, '[data-fosa-count]').textContent).toBe('3/7');
        expect(q(bar, '[data-fosa-live]').hidden).toBe(false);
        expect(text(bar, 'fed')).toBe('80%');
        expect(q(bar, '[data-fosa-meter]').style.width).toBe('80%');
        expect(text(bar, 'generation')).toBe('2');
        expect(q(bar, '[data-fosa-note]').textContent).toBe('Read one.');

        live({ alive: 0, maxAlive: 7, hunger: 0, generation: 2, ending: true });
        expect(q(bar, '[data-fosa-note]').textContent).toBe('A star.');
        expect(bar.classList.contains('is-ending')).toBe(true);

        live(null);
        expect(q(bar, '[data-fosa-count]').textContent).toBe('5/5');
        expect(q(bar, '[data-fosa-live]').hidden).toBe(true);

        // A school that isn't the visitor's (the lab, the demo) doesn't show here.
        live({ alive: 9, maxAlive: 10, hunger: 0.5, generation: 4, ending: false, saved: false });
        expect(q(bar, '[data-fosa-count]').textContent).toBe('5/5');
    });

    it('opens on the first visit only; the panel closes on Escape and on a click outside', () => {
        let { bar, menu, q } = renderHud();
        hud = initHud({ progress: progressFor(), first: true });
        expect(q(bar, '[data-fosa-panel]').hidden).toBe(false);
        expect(menu.open).toBe(true);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(q(bar, '[data-fosa-panel]').hidden).toBe(true);
        expect(document.activeElement).toBe(q(bar, '[data-fosa-toggle]'));
        hud.stop();

        ({ bar, menu, q } = renderHud());
        hud = initHud({ progress: progressFor(), first: false });
        const toggle = q(bar, '[data-fosa-toggle]');
        expect(q(bar, '[data-fosa-panel]').hidden).toBe(true);
        expect(menu.open).toBe(false);
        toggle.click();
        expect(q(bar, '[data-fosa-panel]').hidden).toBe(false);
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        q(bar, '[data-fosa-panel] dl').click(); // inside: stays open
        expect(q(bar, '[data-fosa-panel]').hidden).toBe(false);
        document.querySelector('#outside').click();
        expect(q(bar, '[data-fosa-panel]').hidden).toBe(true);
        toggle.click();
        q(bar, '[data-fosa-close]').click();
        expect(q(bar, '[data-fosa-panel]').hidden).toBe(true);
        expect(document.activeElement).toBe(toggle);
    });

    it('"start over" asks first, and only "yes" forgets the school', () => {
        storage.setItem(FOSA_KEY, JSON.stringify({ v: 1, generation: 5, school: 2, read: ['a'] }));
        const { menu, q, text } = renderHud();
        const progress = progressFor();
        hud = initHud({ progress });
        const ask = q(menu, '[data-fosa-reset]');

        ask.click();
        expect(q(menu, '[data-fosa-confirm]').hidden).toBe(false);
        expect(ask.hidden).toBe(true);
        expect(document.activeElement).toBe(q(menu, '[data-fosa-reset-no]')); // the safe choice
        q(menu, '[data-fosa-reset-no]').click();
        expect(q(menu, '[data-fosa-confirm]').hidden).toBe(true);
        expect(progress.state.generation).toBe(5);

        ask.click();
        q(menu, '[data-fosa-reset-yes]').click();
        expect(storage.map.has(FOSA_KEY)).toBe(false);
        expect(text(menu, 'generation')).toBe('1');
        expect(text(menu, 'read')).toBe('0');
        expect(q(menu, '[data-fosa-status]').textContent).toBe('Started over.');
        expect(document.activeElement).toBe(ask);
    });
});

describe('La Fosa on every page (fosa/index.js)', () => {
    it('remembers projects opened from the portfolio, by click or middle click', () => {
        document.body.innerHTML = `
            <a href="#" data-fosa-project="lamb"><span>The Lamb</span></a>
            <a href="#" data-fosa-project="ferry">Ferry</a>
            <a href="#">other</a>`;
        const progress = progressFor();
        const doc = document.implementation.createHTMLDocument('page');
        doc.body.innerHTML = document.body.innerHTML;
        trackProjects(doc, progress);
        doc.querySelector('[data-fosa-project="lamb"] span').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        doc.querySelector('[data-fosa-project="ferry"]').dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 2 }));
        expect(progress.state.projects).toEqual(['lamb']); // a right click opens nothing
        doc.querySelector('[data-fosa-project="ferry"]').dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 }));
        doc.querySelector('a:not([data-fosa-project])').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(progress.state.projects).toEqual(['lamb', 'ferry']);
    });

    it('counts the visit and never throws, whatever breaks', () => {
        const progress = progressFor();
        renderHud();
        expect(initFosa({ progress })).toBe(progress);
        expect(progress.known).toBe(true);

        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const broken = { ...progress, visit: () => { throw new Error('boom'); }, onChange: () => { throw new Error('boom'); } };
        expect(() => initFosa({ progress: broken })).not.toThrow();
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
});
