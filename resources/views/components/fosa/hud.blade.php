{{-- <x-fosa.hud />: La Fosa's HUD (plan E7, docs/ecosystem.md → HUD): the visitor's school at a
     glance and "start over". Filled and driven by resources/js/fosa/hud.js;
     hidden until that script runs (nothing to show without it).
     variant="bar": a button in the desktop header that opens a panel.
     variant="menu": a collapsible section of the mobile menu. --}}
@props(['variant' => 'bar'])
@php
    $id = 'fosa-hud-'.$variant;
    $glyph = '<svg class="skl-fosa-glyph" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
        .'<path d="M12 2.5c2.6 2.2 3.6 5 3.6 7.6 0 1.3-.4 2.4-1 3.2H9.4c-.6-.8-1-1.9-1-3.2 0-2.6 1-5.4 3.6-7.6z"/>'
        .'<path d="M9.7 13.4c-.3 2.4-1.4 4.6-3.2 6.2M11.2 13.4c-.1 2.8-.6 5.4-1.6 8.1M12.8 13.4c.1 2.8.6 5.4 1.6 8.1M14.3 13.4c.3 2.4 1.4 4.6 3.2 6.2"/>'
        .'</svg>';
@endphp

@if ($variant === 'menu')
<details {{ $attributes->merge(['class' => 'skl-fosa skl-fosa-menu']) }} data-fosa-hud="menu" hidden>
    <summary class="skl-fosa-summary">
        {!! $glyph !!}
        <span class="font-skl-titles">{{ __('fosa.name') }}</span>
        <span class="skl-fosa-count" data-fosa-count aria-hidden="true"></span>
    </summary>
    <x-fosa.stats :id="$id" />
</details>
@else
<div {{ $attributes->merge(['class' => 'skl-fosa skl-fosa-bar relative']) }} data-fosa-hud="bar" hidden>
    <button type="button" class="skl-fosa-toggle" aria-expanded="false" aria-controls="{{ $id }}-panel" data-fosa-toggle>
        {!! $glyph !!}
        <span class="sr-only">{{ __('fosa.hud.open') }}</span>
        <span class="skl-fosa-count" data-fosa-count aria-hidden="true"></span>
    </button>
    <div id="{{ $id }}-panel" class="skl-fosa-panel" data-fosa-panel hidden>
        <div class="skl-fosa-head">
            <p class="skl-fosa-title">{!! $glyph !!} {{ __('fosa.name') }}</p>
            <button type="button" class="skl-fosa-close" data-fosa-close>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>
                <span class="sr-only">{{ __('fosa.hud.close') }}</span>
            </button>
        </div>
        <x-fosa.stats :id="$id" />
    </div>
</div>
@endif
