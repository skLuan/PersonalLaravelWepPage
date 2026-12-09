@props(['locale', 'name', 'compact' => false])
{{-- Text of a language link: the full name, or (compact) the code on screen and the name for screen readers. --}}
@if ($compact)
<span aria-hidden="true">{{ strtoupper($locale) }}</span><span class="sr-only">{{ $name }}</span>
@else
{{ $name }}
@endif
