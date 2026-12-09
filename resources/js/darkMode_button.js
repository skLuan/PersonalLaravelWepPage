// Site-wide theme with three states (docs/ecosystem.md → Light and time):
//
// - auto (default): the visitor's local hour at page entry decides.
//   06:00–18:00 is day (light), the rest is night (dark). It never flips
//   mid-visit: the inline script in layouts/app.blade.php writes the entry
//   hour's answer to <html data-daytime="day|night"> and this module reads it.
// - light / dark: an explicit choice, saved in localStorage.theme.
//
// localStorage.theme is shared with the Filament admin (/admin), which writes
// "light", "dark" or "system". "system" keeps meaning "follow the OS"; a
// missing key is auto. Picking auto here removes the key, so the admin falls
// back to its own default. Keep `isDark()` in sync with the inline script.
//
// Every <x-darkmode-button /> on the page ([data-theme-toggle]) stays in sync,
// and so do other open tabs (storage event). Changes fire a "themechange"
// event on the document ({ detail: { mode, dark } }) for the 3D world.
//
// Must not throw when there is no toggle: app.js imports this module on every
// page, and an error here stops app.js before Alpine.start() (journal #16).

const KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
const KNOB = { dark: "", auto: "translate-x-8", light: "translate-x-16" };

function storedTheme(storage) {
    try {
        return storage.getItem(KEY);
    } catch {
        return null; // storage blocked (private mode)
    }
}

/** "day" from 06:00 to 17:59 local time, else "night". */
export function daytimeAt(date = new Date()) {
    const hour = date.getHours();
    return hour >= 6 && hour < 18 ? "day" : "night";
}

/** The stored value → "light" | "dark" | "system" | "auto". */
export function themeMode(stored) {
    return stored === "light" || stored === "dark" || stored === "system" ? stored : "auto";
}

/** Same rule as the inline script in layouts/app.blade.php. */
export function isDark(stored, { systemDark = false, daytime = "day" } = {}) {
    const mode = themeMode(stored);
    if (mode === "dark" || mode === "light") return mode === "dark";
    if (mode === "system") return Boolean(systemDark);
    return daytime === "night";
}

export function initThemeToggles(root = document, win = window) {
    const html = root.documentElement;
    const toggles = [...root.querySelectorAll("[data-theme-toggle]")];
    const query = win.matchMedia?.(DARK_QUERY) ?? null;
    // Fixed for the visit (see the inline script); computed here only if it didn't run.
    const daytime = html.dataset.daytime || daytimeAt();
    html.dataset.daytime = daytime;

    let mode = themeMode(storedTheme(win.localStorage));

    const sync = () => {
        // "system" (set in the admin) shows as auto: both mean "not chosen here".
        const shown = mode === "system" ? "auto" : mode;
        for (const toggle of toggles) {
            for (const radio of toggle.querySelectorAll("input[type=radio]")) radio.checked = radio.value === shown;
            const knob = toggle.querySelector("[data-theme-knob]");
            knob?.classList.remove(KNOB.auto, KNOB.light);
            if (KNOB[shown]) knob?.classList.add(KNOB[shown]);
        }
    };
    const apply = () => {
        const dark = isDark(mode, { systemDark: query?.matches, daytime });
        const changed = html.classList.contains("dark") !== dark;
        html.classList.toggle("dark", dark);
        html.dataset.themeMode = mode;
        sync();
        if (changed) root.dispatchEvent(new CustomEvent("themechange", { detail: { mode, dark } }));
    };
    const applyStored = () => {
        mode = themeMode(storedTheme(win.localStorage));
        apply();
    };

    for (const toggle of toggles) {
        toggle.addEventListener("change", (event) => {
            const value = event.target?.value;
            if (!(value in KNOB)) return;
            mode = value;
            try {
                if (value === "auto") win.localStorage.removeItem(KEY);
                else win.localStorage.setItem(KEY, value);
            } catch {
                // storage blocked: the choice lasts for this page only
            }
            apply();
        });
    }

    // Follow the OS only when the admin chose "system".
    query?.addEventListener?.("change", () => mode === "system" && apply());
    // Theme changed in another tab (or in the admin panel).
    win.addEventListener("storage", (event) => {
        if (event.key === KEY || event.key === null) applyStored();
    });

    html.dataset.themeMode = mode;
    sync();
    return toggles.length;
}

initThemeToggles();
