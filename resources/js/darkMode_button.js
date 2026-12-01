// Site-wide light/dark theme.
//
// - The theme is applied before paint by an inline script in
//   layouts/app.blade.php; keep `isDark()` here in sync with it.
// - localStorage.theme is shared with the Filament admin (/admin), which
//   writes "light", "dark" or "system". Anything but light/dark = follow the OS.
// - Every <x-darkmode-button /> on the page ([data-theme-toggle]) stays in sync,
//   and so do other open tabs (storage event).
//
// Must not throw when there is no toggle: app.js imports this module on every
// page, and an error here stops app.js before Alpine.start() (journal #16).

const KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function storedTheme(storage) {
    try {
        return storage.getItem(KEY);
    } catch {
        return null; // storage blocked (private mode)
    }
}

/** Same rule as the inline script in layouts/app.blade.php. */
export function isDark(theme, systemDark) {
    return theme === "dark" || (theme !== "light" && Boolean(systemDark));
}

export function initThemeToggles(root = document, win = window) {
    const html = root.documentElement;
    const toggles = [...root.querySelectorAll("[data-theme-toggle]")];
    const query = win.matchMedia?.(DARK_QUERY) ?? null;

    const sync = () => {
        const dark = html.classList.contains("dark");
        for (const toggle of toggles) {
            toggle.checked = dark;
            // Knob over the sun (right) in light mode, over the moon in dark.
            toggle.closest("label")?.querySelector("[data-theme-knob]")?.classList.toggle("translate-x-8", !dark);
        }
    };
    const apply = (dark) => {
        html.classList.toggle("dark", dark);
        sync();
    };
    const applyStored = () => apply(isDark(storedTheme(win.localStorage), query?.matches));

    for (const toggle of toggles) {
        toggle.addEventListener("change", () => {
            const dark = toggle.checked;
            try {
                win.localStorage.setItem(KEY, dark ? "dark" : "light");
            } catch {
                // storage blocked: the choice lasts for this page only
            }
            apply(dark);
        });
    }

    // Follow the OS while there is no explicit choice.
    query?.addEventListener?.("change", applyStored);
    // Theme changed in another tab (or in the admin panel).
    win.addEventListener("storage", (event) => {
        if (event.key === KEY || event.key === null) applyStored();
    });

    sync();
    return toggles.length;
}

initThemeToggles();
