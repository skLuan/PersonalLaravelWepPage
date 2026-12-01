// Dark-mode toggle (<x-darkmode-button />, only on single blog posts today).
// The saved theme is applied before paint by an inline script in
// layouts/app.blade.php; this only wires the switch.
//
// Must not throw when the toggle is missing: app.js imports this module, and
// an error here used to stop app.js before Alpine.start() on every page.

export function initDarkModeToggle(root = document) {
    const checkBox = root.getElementById("check-dark-mode");
    if (!checkBox) return false;

    const html = root.documentElement;
    const toggler = checkBox.parentNode.querySelector(".toggler");

    const sync = () => {
        const dark = html.classList.contains("dark");
        checkBox.checked = dark;
        // Knob on the right (sun side) in light mode.
        toggler?.classList.toggle("translate-x-8", !dark);
    };

    checkBox.addEventListener("change", () => {
        const dark = !html.classList.contains("dark");
        html.classList.toggle("dark", dark);
        try {
            localStorage.theme = dark ? "dark" : "light";
        } catch {
            // storage blocked (private mode): the choice lasts for this page only
        }
        sync();
    });

    sync();
    return true;
}

initDarkModeToggle();
