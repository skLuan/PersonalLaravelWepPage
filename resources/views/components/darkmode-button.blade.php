{{-- Light/dark switch. Can appear several times per page (desktop navbar,
     mobile menu): resources/js/darkMode_button.js keeps them all in sync. --}}
<label {{ $attributes->merge(['class' => 'relative inline-flex items-center cursor-pointer shrink-0']) }}
    title="{{ __('messages.a11y.dark_mode') }}">
    <input type="checkbox" role="switch" class="sr-only peer" data-theme-toggle aria-label="{{ __('messages.a11y.dark_mode') }}">
    <span class="block w-16 h-8 bg-gray-500 rounded-full transition-colors duration-300 peer-focus-visible:ring-2 peer-focus-visible:ring-skl-pink"
        aria-hidden="true">
        <span data-theme-knob
            class="block relative top-0 left-0 w-8 h-8 rounded-full bg-white shadow transform transition-transform"></span>
    </span>
    <span class="flex absolute left-0 w-8 h-8 pointer-events-none text-skl-black" aria-hidden="true">
        <iconify-icon class="text-2xl m-auto" icon="mdi:weather-night"></iconify-icon>
    </span>
    <span class="flex absolute right-0 w-8 h-8 pointer-events-none text-skl-black" aria-hidden="true">
        <iconify-icon class="text-2xl m-auto" icon="mdi:weather-sunny"></iconify-icon>
    </span>
</label>
