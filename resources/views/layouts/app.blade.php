<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" dir="{{ in_array(app()->getLocale(), ['ar', 'he', 'fa', 'ur']) ? 'rtl' : 'ltr' }}">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <!-- CSRF Token -->
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <x-seo :title="$title ?? null" :description="$description ?? null" :canonical="$canonical ?? null"
        :alternates="$alternates ?? null" :image="$image ?? null" :type="$ogType ?? 'website'" :robots="$robots ?? null" :schema="$schema ?? null" />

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


    <!-- Fonts -->
    <link rel="preconnect" href="https://fonts.bunny.net">
    <link href="https://fonts.bunny.net/css?family=figtree:400,600&display=swap" rel="stylesheet" />
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link
        href="https://fonts.googleapis.com/css2?family=Chakra+Petch:ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400;1,500;1,600;1,700&family=Literata:ital,opsz,wght@0,7..72,400..700;1,7..72,400..700&family=Nunito+Sans:ital,opsz,wght@0,6..12,200..1000;1,6..12,200..1000&display=swap"
        rel="stylesheet">
    <!-- Scripts -->
    @vite(['resources/css/app.css', 'resources/js/app.js'])
    @if (request()->routeIs('home', 'portfolio*', 'blog.*', 'lab', 'demo'))
        @vite(['resources/js/3dMain.js'])
    @endif
    <!-- Google tag (gtag.js) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id={{ config('services.google.tag_id') }}"></script>
    <script>
        window.dataLayer = window.dataLayer || [];

        function gtag() {
            dataLayer.push(arguments);
        }
        gtag('js', new Date());

        gtag('config', '{{ config('services.google.tag_id') }}');
    </script>
    <!-- clarity tag -->
    <script type="text/javascript">
        (function(c, l, a, r, i, t, y) {
            c[a] = c[a] || function() {
                (c[a].q = c[a].q || []).push(arguments)
            };
            t = l.createElement(r);
            t.async = 1;
            t.src = "https://www.clarity.ms/tag/" + i;
            y = l.getElementsByTagName(r)[0];
            y.parentNode.insertBefore(t, y);
        })(window, document, "clarity", "script", "t5bhdus54g");
    </script>

</head>

{{-- Pages can swap the background (@section('body_class')) and drop the
     centred max-width on <main> (@section('full_bleed')) to lay out their own
     full-width bands, as the reading pages (home, blog) do. @section('bare')
     drops the navbar, footer and skip link too (the demo: only the 3D). --}}
<body class="antialiased font-skl-nunito @hasSection('body_class') @yield('body_class') @else bg-skl-white text-skl-black dark:text-skl-white dark:bg-skl-black @endif">
    @sectionMissing('bare')
    <a href="#main-content"
        class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:bg-skl-purple focus:text-skl-white-true focus:rounded-sm">
        {{ __('messages.a11y.skip_to_content') }}
    </a>
    @endif
    <div id="app" class="relative">
        @sectionMissing('bare')
            <x-navbar.main />
        @endif

        <main id="main-content" tabindex="-1" class="focus:outline-none @hasSection('bare') @elseif (trim($__env->yieldContent('full_bleed')) !== '') lg:pt-[7.25rem] @else py-4 !pb-20 max-w-[1400px] mx-auto lg:pt-28 @endif">
            @yield('content')
        </main>
        @sectionMissing('bare')
            <x-footer />
        @endif
    </div>
</body>

</html>
