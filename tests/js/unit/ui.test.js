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
        await expect(import('../../../resources/js/projectFilter.js')).resolves.toBeDefined();
        await expect(import('../../../resources/js/fosa/index.js')).resolves.toBeDefined();
    });
});

describe('theme', () => {
    const html = document.documentElement;
    const dark = () => html.classList.contains('dark');

    // Same markup as <x-darkmode-button />, twice (desktop navbar + mobile menu).
    function renderToggles(count = 2) {
        document.body.innerHTML = Array.from({ length: count }, (_, i) => `
            <fieldset data-theme-toggle>
                <span data-theme-knob></span>
                ${['dark', 'auto', 'light'].map((v) => `<label><input type="radio" name="t${i}" value="${v}"></label>`).join('')}
            </fieldset>`).join('');
        const toggles = [...document.querySelectorAll('[data-theme-toggle]')];
        return {
            pick: (index, value) => toggles[index].querySelector(`input[value=${value}]`).click(),
            shown: () => toggles.map((t) => t.querySelector('input:checked')?.value),
            knobs: () => toggles.map((t) => t.querySelector('[data-theme-knob]').className.trim()),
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

    afterEach(() => {
        delete html.dataset.daytime;
        delete html.dataset.themeMode;
    });

    it('applies the same rule as the inline script in the layout', async () => {
        const { isDark, daytimeAt, themeMode } = await import('../../../resources/js/darkMode_button.js');
        expect(isDark('dark', { daytime: 'day' })).toBe(true);
        expect(isDark('light', { systemDark: true, daytime: 'night' })).toBe(false);
        // Filament's admin writes "system": follow the OS.
        expect(isDark('system', { systemDark: true, daytime: 'day' })).toBe(true);
        expect(isDark('system', { systemDark: false, daytime: 'night' })).toBe(false);
        // Missing (or anything else) = auto: the hour at entry, whatever the OS says.
        expect(isDark(null, { systemDark: true, daytime: 'day' })).toBe(false);
        expect(isDark(null, { systemDark: false, daytime: 'night' })).toBe(true);
        expect(themeMode('weird')).toBe('auto');

        expect(daytimeAt(new Date(2026, 0, 1, 5, 59))).toBe('night');
        expect(daytimeAt(new Date(2026, 0, 1, 6, 0))).toBe('day');
        expect(daytimeAt(new Date(2026, 0, 1, 17, 59))).toBe('day');
        expect(daytimeAt(new Date(2026, 0, 1, 18, 0))).toBe('night');
    });

    it('shows the current mode on every toggle on load', async () => {
        const { initThemeToggles } = await import('../../../resources/js/darkMode_button.js');
        localStorage.theme = 'dark';
        const t = renderToggles();
        expect(initThemeToggles(document, fakeWindow().win)).toBe(2);
        expect(t.shown()).toEqual(['dark', 'dark']);
        expect(t.knobs()).toEqual(['', '']);

        localStorage.clear();
        vi.resetModules();
        const again = await import('../../../resources/js/darkMode_button.js');
        const t2 = renderToggles(1);
        again.initThemeToggles(document, fakeWindow().win);
        expect(t2.shown()).toEqual(['auto']);
        expect(t2.knobs()).toEqual(['translate-x-8']);
        expect(html.dataset.themeMode).toBe('auto');
    });

    it('switches from any toggle, saves it, keeps the others in sync and announces it', async () => {
        const { initThemeToggles } = await import('../../../resources/js/darkMode_button.js');
        html.dataset.daytime = 'day';
        const t = renderToggles();
        const events = [];
        document.addEventListener('themechange', (e) => events.push(e.detail));
        initThemeToggles(document, fakeWindow().win);

        t.pick(1, 'dark'); // the mobile one
        expect(dark()).toBe(true);
        expect(localStorage.theme).toBe('dark');
        expect(t.shown()).toEqual(['dark', 'dark']);

        t.pick(0, 'light');
        expect(dark()).toBe(false);
        expect(localStorage.theme).toBe('light');
        expect(t.knobs()).toEqual(['translate-x-16', 'translate-x-16']);

        t.pick(0, 'auto'); // by day: still light, and the key is gone
        expect(dark()).toBe(false);
        expect(localStorage.getItem('theme')).toBeNull();
        expect(t.shown()).toEqual(['auto', 'auto']);
        expect(events).toEqual([{ mode: 'dark', dark: true }, { mode: 'light', dark: false }]);
    });

    it('auto uses the hour at entry and ignores the OS', async () => {
        const { initThemeToggles } = await import('../../../resources/js/darkMode_button.js');
        html.dataset.daytime = 'night';
        const t = renderToggles(1);
        const { win, query } = fakeWindow(false);
        localStorage.theme = 'light';
        initThemeToggles(document, win);

        t.pick(0, 'auto');
        expect(dark()).toBe(true);
        query.matches = true;
        query.dispatchEvent(new Event('change'));
        expect(dark()).toBe(true);
    });

    it('follows the OS only for the admin\'s "system", shown as auto', async () => {
        const { initThemeToggles } = await import('../../../resources/js/darkMode_button.js');
        html.dataset.daytime = 'day';
        const t = renderToggles(1);
        const { win, query } = fakeWindow(false);
        localStorage.theme = 'system';
        initThemeToggles(document, win);
        expect(t.shown()).toEqual(['auto']);

        query.matches = true;
        query.dispatchEvent(new Event('change'));
        expect(dark()).toBe(true);

        t.pick(0, 'light'); // explicit
        query.matches = true;
        query.dispatchEvent(new Event('change'));
        expect(dark()).toBe(false);
    });

    it('picks up a theme changed in another tab or in the admin', async () => {
        const { initThemeToggles } = await import('../../../resources/js/darkMode_button.js');
        html.dataset.daytime = 'day';
        const t = renderToggles(1);
        const { win } = fakeWindow(false);
        initThemeToggles(document, win);

        localStorage.theme = 'dark';
        win.dispatchEvent(Object.assign(new Event('storage'), { key: 'theme' }));

        expect(dark()).toBe(true);
        expect(t.shown()).toEqual(['dark']);
    });

    it('works with storage blocked', async () => {
        const { initThemeToggles } = await import('../../../resources/js/darkMode_button.js');
        const t = renderToggles(1);
        const { win } = fakeWindow(false);
        win.localStorage = {
            getItem() { throw new Error('blocked'); },
            setItem() { throw new Error('blocked'); },
            removeItem() { throw new Error('blocked'); },
        };
        initThemeToggles(document, win);

        expect(() => t.pick(0, 'dark')).not.toThrow();
        expect(dark()).toBe(true);
        expect(() => t.pick(0, 'auto')).not.toThrow();
    });
});

describe('mobile menu and back-to-top', () => {
    function renderNav() {
        document.body.innerHTML = `
            <header>
                <button id="burger-menu-btn" aria-expanded="false" aria-controls="mobile-menu">Menu</button>
                <nav id="mobile-menu"><a id="inside" href="#x">x</a><p id="text">text</p></nav>
            </header>
            <div id="group"><button id="top-btn"></button></div>
            <p id="outside">page</p>`;
        return {
            btn: document.getElementById('burger-menu-btn'),
            menu: document.getElementById('mobile-menu'),
        };
    }
    const open = (btn, menu) => btn.getAttribute('aria-expanded') === 'true' && menu.classList.contains('is-open');

    it('opens with the button and closes on a click outside, not inside', async () => {
        const { initMobileMenu } = await import('../../../resources/js/menu_buton.js');
        const { btn, menu } = renderNav();
        initMobileMenu();

        btn.click();
        expect(open(btn, menu)).toBe(true);
        expect(document.documentElement.classList.contains('skl-menu-open')).toBe(true);

        document.getElementById('text').click();
        expect(open(btn, menu)).toBe(true);

        document.getElementById('outside').click();
        expect(open(btn, menu)).toBe(false);
        expect(document.documentElement.classList.contains('skl-menu-open')).toBe(false);
    });

    it('closes when a link in it is followed, and on Escape (focus back on the button)', async () => {
        const { initMobileMenu } = await import('../../../resources/js/menu_buton.js');
        const { btn, menu } = renderNav();
        initMobileMenu();

        btn.click();
        document.getElementById('inside').click();
        expect(open(btn, menu)).toBe(false);

        btn.click();
        document.getElementById('inside').focus();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(open(btn, menu)).toBe(false);
        expect(document.activeElement).toBe(btn);
    });

    it('shows the back-to-top button only after one screen of scroll', async () => {
        const { initBackToTop } = await import('../../../resources/js/menu_buton.js');
        renderNav();
        const win = Object.assign(new EventTarget(), { scrollY: 0, innerHeight: 800, scrollTo: vi.fn() });
        initBackToTop(document, win);
        const group = document.getElementById('group');
        const top = document.getElementById('top-btn');

        expect(group.style.opacity).toBe('0');
        expect(top.style.pointerEvents).toBe('none');

        win.scrollY = 900;
        win.dispatchEvent(new Event('scroll'));
        expect(group.style.opacity).toBe('1');

        top.click();
        expect(win.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    });
});

describe('portfolio project filter', () => {
    function renderFilter() {
        document.body.innerHTML = `
            <div data-project-filter>
                <button data-filter="" aria-pressed="true">All</button>
                <button data-filter="2" aria-pressed="false">WordPress</button>
                <button data-filter="3" aria-pressed="false">Frontend</button>
            </div>
            <p data-project-status data-template="Showing :shown of :total projects"></p>
            <ol data-project-list>
                <li data-skills="3">a</li>
                <li data-skills="2 3">b</li>
                <li data-skills="">c</li>
            </ol>`;
        return {
            buttons: [...document.querySelectorAll('[data-filter]')],
            rows: [...document.querySelectorAll('li')],
            status: document.querySelector('[data-project-status]'),
        };
    }

    it('shows only the rows with the chosen skill, and all again', async () => {
        const { initProjectFilter } = await import('../../../resources/js/projectFilter.js');
        const { buttons, rows, status } = renderFilter();
        expect(initProjectFilter()).toBeTruthy();

        buttons[1].click();
        expect(rows.map((r) => r.hidden)).toEqual([true, false, true]);
        expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
        expect(status.textContent).toBe('Showing 1 of 3 projects');

        buttons[0].click();
        expect(rows.map((r) => r.hidden)).toEqual([false, false, false]);
        expect(rows[0].classList.contains('is-echo')).toBe(true);
        expect(status.textContent).toBe('Showing 3 of 3 projects');
    });

    it('does nothing without a filter on the page', async () => {
        const { initProjectFilter } = await import('../../../resources/js/projectFilter.js');
        expect(initProjectFilter()).toBe(false);
    });
});
