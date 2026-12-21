<!doctype html>
{{-- Layout for games on the 3D engine (docs/adr/0003-full-viewport-game-frame.md):
     a window the size of the viewport with a 4 px margin, no navbar, footer or
     scroll; the canvas and the level fill it. A game's HTML menu goes in a
     [data-<game>-ui] overlay inside the frame (docs/adr/0008). --}}
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="h-full overflow-hidden">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#000000">
    <x-seo :title="$title ?? null" :description="$description ?? null" :canonical="$canonical ?? null"
        :alternates="$alternates ?? null" :image="$image ?? null" :type="$ogType ?? 'website'" :robots="$robots ?? null" :schema="$schema ?? null" />

    @include('partials.theme-script')

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@400;600;700&family=Nunito+Sans:opsz,wght@6..12,400..800&display=swap" rel="stylesheet">

    @vite(['resources/css/app.css', 'resources/js/3dMain.js'])
    @include('partials.analytics')
</head>

<body class="h-[100dvh] overflow-hidden overscroll-none bg-skl-black p-1 font-skl-nunito text-skl-white antialiased">
    <main id="main-content" class="relative h-full w-full overflow-hidden rounded-md">
        @yield('content')
    </main>
</body>

</html>
