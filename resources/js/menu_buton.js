// Mobile menu (#burger-menu-btn in the mobile header opens #mobile-menu, a
// sheet under it) and the floating back-to-top button (#top-btn). Each part
// is optional: pages without them must not throw, because app.js imports
// this module on every page.

export function initMobileMenu(root = document) {
    const menuBtn = root.querySelector("#burger-menu-btn");
    const mobileMenu = root.querySelector("#mobile-menu");
    if (!menuBtn || !mobileMenu) return false;

    const html = root.documentElement ?? document.documentElement;
    const isOpen = () => menuBtn.getAttribute("aria-expanded") === "true";

    function setOpen(open) {
        // .is-open: visible + revealed (CSS); closed it is `visibility: hidden`,
        // so its links are out of the tab order and the a11y tree.
        mobileMenu.classList.toggle("is-open", open);
        menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
        html.classList.toggle("skl-menu-open", open); // no page scroll behind the sheet
    }

    menuBtn.addEventListener("click", () => setOpen(!isOpen()));

    // Click outside an open menu (or on one of its links) closes it.
    root.addEventListener("click", (e) => {
        if (!isOpen() || menuBtn.contains(e.target)) return;
        if (!mobileMenu.contains(e.target) || e.target.closest?.("a")) setOpen(false);
    });
    root.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isOpen()) {
            setOpen(false);
            menuBtn.focus();
        }
    });
    // Rotating to a wide screen hides the button: don't leave the page locked.
    window.matchMedia?.("(min-width: 1024px)")?.addEventListener?.("change", (e) => e.matches && setOpen(false));
    return true;
}

export function initBackToTop(root = document, win = window) {
    const topBtn = root.querySelector("#top-btn");
    if (!topBtn) return false;

    const update = () => {
        const visible = win.scrollY >= win.innerHeight;
        // Fade and shrink, not slide off-screen: an element past the right edge widens the page on phones.
        topBtn.parentElement.style.opacity = visible ? "1" : "0";
        topBtn.parentElement.style.transform = visible ? "none" : "scale(0.6)";
        topBtn.style.pointerEvents = visible ? "auto" : "none";
        topBtn.tabIndex = visible ? 0 : -1;
        topBtn.setAttribute("aria-hidden", visible ? "false" : "true");
    };

    win.addEventListener("scroll", update, { passive: true });
    topBtn.addEventListener("click", () => win.scrollTo({ top: 0, behavior: "smooth" }));
    update();
    return true;
}

function init() {
    initMobileMenu();
    initBackToTop();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
} else {
    init();
}
