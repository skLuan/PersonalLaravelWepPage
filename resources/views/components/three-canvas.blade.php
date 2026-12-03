@props(['level' => null])
{{-- Decorative 3D background: hidden from assistive tech. `level` picks the
     World level (resources/js/World/levels); without it the URL decides. --}}
<div id="scene-container" class="h-full w-full fixed z-0" aria-hidden="true" @if ($level) data-level="{{ $level }}" @endif></div>
