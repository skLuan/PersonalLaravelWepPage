<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" dir="{{ in_array(app()->getLocale(), ['ar', 'he', 'fa', 'ur']) ? 'rtl' : 'ltr' }}">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <!-- CSRF Token -->
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <x-seo :title="$title ?? null" :description="$description ?? null" :canonical="$canonical ?? null"
        :alternates="$alternates ?? null" :image="$image ?? null" :type="$ogType ?? 'website'" :robots="$robots ?? null" :schema="$schema ?? null" />

    @include('partials.theme-script')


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
    @if (request()->routeIs('home', 'portfolio*', 'blog.*', 'lab', 'games.*'))
        @vite(['resources/js/3dMain.js'])
    @endif
    @include('partials.analytics')

</head>

{{-- Pages can swap the background (@section('body_class')) and drop the
     centred max-width on <main> (@section('full_bleed')) to lay out their own
     full-width bands, as the reading pages (home, blog) do. --}}
<body class="antialiased font-skl-nunito @hasSection('body_class') @yield('body_class') @else bg-skl-white text-skl-black dark:text-skl-white dark:bg-skl-black @endif">
    <a href="#main-content"
        class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:bg-skl-purple focus:text-skl-white-true focus:rounded-sm">
        {{ __('messages.a11y.skip_to_content') }}
    </a>
    <div id="app" class="relative">
        <x-navbar.main />

        <main id="main-content" tabindex="-1" class="focus:outline-none @hasSection('full_bleed') lg:pt-[7.25rem] @else py-4 !pb-20 max-w-[1400px] mx-auto lg:pt-28 @endif">
            @yield('content')
        </main>
        <x-footer />
    </div>
</body>

</html>
