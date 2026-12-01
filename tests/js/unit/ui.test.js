import { afterEach, describe, expect, it, vi } from 'vitest';

// app.js imports these modules on every page; an exception at import time
// stops app.js before Alpine.start() (journal #16).

afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.className = '';
    localStorage.clear();
    vi.resetModules();
});

describe('importing the global UI modules', () => {
    it('does not throw on a page without the toggle, menu or top button', async () => {
        await expect(import('../../../resources/js/darkMode_button.js')).resolves.toBeDefined();
        await expect(import('../../../resources/js/menu_buton.js')).resolves.toBeDefined();
    });
});

describe('theme', () => {
    const html = document.documentElement;
    const dark = () => html.classList.contains('dark');

    // Same markup as <x-darkmode-button />, twice (desktop navbar + mobile menu).
    function renderToggles(count = 2) {
        document.body.innerHTML = Array.from({ length: count }, () => `
            <label>
                <input type="checkbox" data-theme-toggle>
                <span><span data-theme-knob></span></span>
            </label>`).join('');
        return {
            inputs: [...document.querySelectorAll('[data-theme-toggle]')],
            knobs: [...document.querySelectorAll('[data-theme-knob]')],
        };
    }

    /** A window stand-in with a controllable prefers-color-scheme. */
    function fakeWindow(systemDark = false) {
        const win = new EventTarget();
        const query = Object.assign(new EventTarget(), { matches: systemDark });
        win.matchMedia = () => query;
        win.localStorage = localStorage;
        return { win, query };
    }

    it('applies the same rule as the inline script in the layout', async () => {
        const { isDark } = await import('../../../resources/js/darkMode_button.js');
        expect(isDark('dark', false)).toBe(true);
        expect(isDark('light', true)).toBe(false);
        // Filament's admin writes "system"; missing = never chosen. Both follow the OS.
        expect(isDark('system', true)).toBe(true);
        expect(isDark('system', false)).toBe(false);
        expect(isDark(null, true)).toBe(true);
    });

    it('shows the current theme on every toggle on load', async () => {
        const { initThemeToggles } = await import('../../../resources/js/darkMode_button.js');
        html.classList.add('dark');
        const { inputs, knobs } = renderToggles();

        expect(initThemeToggles(document, fakeWindow().win)).toBe(2);
        expect(inputs.map((i) => i.checked)).toEqual([true, true]);
        expect(knobs.map((k) => k.classList.contains('translate-x-8'))).toEqual([false, false]);
    });

    it('switches the theme from any toggle, saves it, and keeps the others in sync', async () => {
        const { initThemeToggles } = await import('../../../resources/js/darkMode_button.js');
        const { inputs, knobs } = renderToggles();
        initThemeToggles(document, fakeWindow().win);

        inputs[1].click(); // the mobile one
        expect(dark()).toBe(true);
        expect(localStorage.theme).toBe('dark');
        expect(inputs[0].checked).toBe(true);
        expect(knobs.every((k) => !k.classList.contains('translate-x-8'))).toBe(true);

        inputs[0].click();
        expect(dark()).toBe(false);
        expect(localStorage.theme).toBe('light');
        expect(inputs[1].checked).toBe(false);
        expect(knobs.every((k) => k.classList.contains('translate-x-8'))).toBe(true);
    });

    it('follows the OS while there is no explicit choice, but not after one', async () => {
        const { initThemeToggles } = await import('../../../resources/js/darkMode_button.js');
        const { inputs } = renderToggles(1);
        const { win, query } = fakeWindow(false);
        localStorage.theme = 'system';
        initThemeToggles(document, win);

        query.matches = true;
        query.dispatchEvent(new Event('change'));
        expect(dark()).toBe(true);
        expect(inputs[0].checked).toBe(true);

        inputs[0].click(); // explicit "light"
        query.matches = true;
        query.dispatchEvent(new Event('change'));
        expect(dark()).toBe(false);
    });

    it('picks up a theme changed in another tab or in the admin', async () => {
        const { initThemeToggles } = await import('../../../resources/js/darkMode_button.js');
        const { inputs } = renderToggles(1);
        const { win } = fakeWindow(false);
        initThemeToggles(document, win);

        localStorage.theme = 'dark';
        win.dispatchEvent(Object.assign(new Event('storage'), { key: 'theme' }));

        expect(dark()).toBe(true);
        expect(inputs[0].checked).toBe(true);
    });

    it('works with storage blocked', async () => {
        const { initThemeToggles } = await import('../../../resources/js/darkMode_button.js');
        const { inputs } = renderToggles(1);
        const { win } = fakeWindow(false);
        win.localStorage = {
            getItem() { throw new Error('blocked'); },
            setItem() { throw new Error('blocked'); },
        };
        initThemeToggles(document, win);

        expect(() => inputs[0].click()).not.toThrow();
        expect(dark()).toBe(true);
    });
});

describe('mobile menu and back-to-top', () => {
    function renderNav() {
        document.body.innerHTML = `
            <div id="group">
                <button id="burger-menu-btn" class="border-skl-purple"><span class="icony text-skl-pink"></span></button>
                <button id="top-btn"></button>
            </div>
            <nav id="mobile-menu" class="translate-x-full"><a id="inside" href="#">x</a></nav>
            <p id="outside">page</p>`;
        return {
            btn: document.getElementById('burger-menu-btn'),
            menu: document.getElementById('mobile-menu'),
        };
    }

    it('opens with the button and closes on a click outside, not inside', async () => {
        const { initMobileMenu } = await import('../../../resources/js/menu_buton.js');
        const { btn, menu } = renderNav();
        initMobileMenu();

        btn.click();
        expect(menu.classList.contains('translate-x-full')).toBe(false);

        document.getElementById('inside').click();
        expect(menu.classList.contains('translate-x-full')).toBe(false);

        document.getElementById('outside').click();
        expect(menu.classList.contains('translate-x-full')).toBe(true);
    });

    it('shows the back-to-top button only after one screen of scroll', async () => {
        const { initBackToTop } = await import('../../../resources/js/menu_buton.js');
        renderNav();
        const win = Object.assign(new EventTarget(), { scrollY: 0, innerHeight: 800, scrollTo: vi.fn() });
        initBackToTop(document, win);
        const group = document.getElementById('group');
        const top = document.getElementById('top-btn');

        expect(group.style.transform).toBe('translateX(60px)');
        expect(top.style.pointerEvents).toBe('none');

        win.scrollY = 900;
        win.dispatchEvent(new Event('scroll'));
        expect(group.style.transform).toBe('translateX(0)');

        top.click();
        expect(win.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    });
});
