<!doctype html>
{{-- Layout for games on the 3D engine (docs/adr/0003-full-viewport-game-frame.md):
     a window the size of the viewport with a 4 px margin, no navbar, footer or
     scroll; only the canvas and the level. HTML UI goes in a [data-*-ui]
     overlay inside the frame (@yield('overlay')). --}}
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="h-full overflow-hidden">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#000000">
    <x-seo :title="$title ?? null" :description="$description ?? null" :canonical="$canonical ?? null"
        :alternates="$alternates ?? null" :image="$image ?? null" :type="$ogType ?? 'website'" :robots="$robots ?? null" :schema="$schema ?? null" />

    @include('partials.theme-script')

    @vite(['resources/css/app.css', 'resources/js/3dMain.js'])
    @include('partials.analytics')
</head>

<body class="h-[100dvh] overflow-hidden overscroll-none bg-skl-black p-1 font-skl-nunito text-skl-white antialiased">
    <main id="main-content" class="relative h-full w-full overflow-hidden rounded-md">
        @yield('content')
    </main>
</body>

</html>
