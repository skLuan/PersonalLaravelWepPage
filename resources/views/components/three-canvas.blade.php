@props(['level' => null, 'foodInterval' => null])
{{-- Decorative 3D background: hidden from assistive tech. `level` picks the
     World level (resources/js/World/levels); without it the URL decides.
     `food-interval` (seconds) overrides how often the submarine drops food
     (default in resources/js/World/systems/FoodDropper.js; 0 turns it off). --}}
<div id="scene-container" class="fixed inset-0 z-0 h-full w-full" aria-hidden="true" @if ($level) data-level="{{ $level }}" @endif @if (! is_null($foodInterval)) data-food-interval="{{ $foodInterval }}" @endif></div>
