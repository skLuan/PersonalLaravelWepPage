// Mobile menu (#burger-menu-btn / #mobile-menu) and back-to-top button
// (#top-btn). Each part is optional: pages without them must not throw,
// because app.js imports this module on every page.

export function initMobileMenu(root = document) {
    const menuBtn = root.querySelector("#burger-menu-btn");
    const mobileMenu = root.querySelector("#mobile-menu");
    if (!menuBtn || !mobileMenu) return false;

    const menuBtnIcon = menuBtn.querySelector(".icony");
    const isOpen = () => menuBtn.classList.contains("border-skl-pink");

    function toggle() {
        const opening = !isOpen();
        // `invisible` keeps the off-screen links out of the tab order / a11y tree.
        mobileMenu.classList.toggle("translate-x-full", !opening);
        mobileMenu.classList.toggle("invisible", !opening);
        menuBtn.setAttribute("aria-expanded", opening ? "true" : "false");
        mobileMenu.classList.toggle("mx-1");
        menuBtn.classList.toggle("border-skl-pink");
        menuBtn.classList.toggle("border-skl-purple");
        menuBtnIcon?.classList.toggle("text-skl-pink");
        menuBtnIcon?.classList.toggle("!text-skl-white-pink");
    }

    // Click outside an open menu closes it.
    root.addEventListener("click", (e) => {
        if (isOpen() && !menuBtn.contains(e.target) && !mobileMenu.contains(e.target)) {
            toggle();
        }
    });
    root.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isOpen()) {
            toggle();
            menuBtn.focus();
        }
    });
    menuBtn.addEventListener("click", toggle);
    return true;
}

export function initBackToTop(root = document, win = window) {
    const topBtn = root.querySelector("#top-btn");
    if (!topBtn) return false;

    const update = () => {
        const visible = win.scrollY >= win.innerHeight;
        topBtn.parentElement.style.transform = visible ? "translateX(0)" : "translateX(60px)";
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
