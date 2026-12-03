<title>{{ $fullTitle }}</title>
<meta name="description" content="{{ $description }}">
@if ($robots)
    <meta name="robots" content="{{ $robots }}">
@endif
@if ($canonicalUrl)
    <link rel="canonical" href="{{ $canonicalUrl }}">
@endif
@foreach ($hreflang as $lang => $url)
    <link rel="alternate" hreflang="{{ $lang }}" href="{{ $url }}">
@endforeach
@if (count($hreflang) > 1 && $canonicalUrl)
    <link rel="alternate" hreflang="x-default" href="{{ $hreflang[config('app.fallback_locale')] ?? array_values($hreflang)[0] }}">
@endif
<meta property="og:site_name" content="{{ config('app.name') }}">
<meta property="og:type" content="{{ $type }}">
<meta property="og:title" content="{{ $title ?: config('app.name') }}">
<meta property="og:description" content="{{ $description }}">
<meta property="og:locale" content="{{ str_replace('-', '_', app()->getLocale()) }}">
@if ($canonicalUrl)
    <meta property="og:url" content="{{ $canonicalUrl }}">
@endif
@if ($image)
    <meta property="og:image" content="{{ $image }}">
@endif
<meta name="twitter:card" content="{{ $image ? 'summary_large_image' : 'summary' }}">
<script type="application/ld+json">{!! $jsonLd !!}</script>
