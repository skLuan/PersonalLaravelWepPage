{!! '<?xml version="1.0" encoding="UTF-8"?>' !!}
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
@foreach ($entries as $entry)
    <url>
        <loc>{{ $entry['loc'] }}</loc>
@isset($entry['lastmod'])
        <lastmod>{{ $entry['lastmod']->toAtomString() }}</lastmod>
@endisset
@if (count($entry['alternates']) > 1)
@foreach ($entry['alternates'] as $lang => $url)
        <xhtml:link rel="alternate" hreflang="{{ $lang }}" href="{{ $url }}"/>
@endforeach
@endif
    </url>
@endforeach
</urlset>
