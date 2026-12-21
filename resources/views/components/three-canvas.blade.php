@props(['level' => null, 'foodInterval' => null, 'framed' => false])
{{-- The 3D World's container: hidden from assistive tech. `level` picks the
     World level (resources/js/World/levels); without it the URL decides.
     `food-interval` (seconds) overrides how often the submarine drops food
     (default in resources/js/World/systems/FoodDropper.js; 0 turns it off).
     Default: a fixed background behind the page. `framed`: fills its parent
     (layouts/game), takes every press (no scroll, selection or callout). --}}
<div id="scene-container" aria-hidden="true"
    @class([
        'fixed inset-0 z-0 h-full w-full' => ! $framed,
        'absolute inset-0 h-full w-full touch-none select-none [-webkit-touch-callout:none]' => $framed,
    ])
    @if ($level) data-level="{{ $level }}" @endif
    @if (! is_null($foodInterval)) data-food-interval="{{ $foodInterval }}" @endif></div>
