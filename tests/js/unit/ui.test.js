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

describe('dark-mode toggle', () => {
    function renderToggle() {
        document.body.innerHTML = `
            <label>
                <input type="checkbox" id="check-dark-mode">
                <div><div class="toggler"></div></div>
            </label>`;
        return {
            checkBox: document.getElementById('check-dark-mode'),
            knob: document.querySelector('.toggler'),
        };
    }

    it('reflects the current theme on load', async () => {
        const { initDarkModeToggle } = await import('../../../resources/js/darkMode_button.js');
        document.documentElement.classList.add('dark');
        const { checkBox, knob } = renderToggle();

        expect(initDarkModeToggle()).toBe(true);
        expect(checkBox.checked).toBe(true);
        expect(knob.classList.contains('translate-x-8')).toBe(false);
    });

    it('switches theme, saves it, and moves the knob', async () => {
        const { initDarkModeToggle } = await import('../../../resources/js/darkMode_button.js');
        const { checkBox, knob } = renderToggle();
        initDarkModeToggle();

        checkBox.click();
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(localStorage.theme).toBe('dark');
        expect(knob.classList.contains('translate-x-8')).toBe(false);

        checkBox.click();
        expect(document.documentElement.classList.contains('dark')).toBe(false);
        expect(localStorage.theme).toBe('light');
        expect(knob.classList.contains('translate-x-8')).toBe(true);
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
