{{-- Applies the theme before paint. Included by layouts/app and layouts/game. --}}
<script>
    // Apply the theme before paint (keep in sync with resources/js/darkMode_button.js).
    // localStorage.theme: "dark" | "light" = chosen; "system" (Filament admin) = the OS;
    // missing = auto: the local hour at entry, 06:00-18:00 day (light), else night (dark).
    (function () {
        var html = document.documentElement, theme = null, hour = new Date().getHours();
        try { theme = localStorage.getItem("theme"); } catch (e) {}
        html.dataset.daytime = hour >= 6 && hour < 18 ? "day" : "night";
        var dark = theme === "dark" || (theme !== "light" && (theme === "system"
            ? window.matchMedia("(prefers-color-scheme: dark)").matches
            : html.dataset.daytime === "night"));
        html.classList.toggle("dark", dark);
    })();
</script>
