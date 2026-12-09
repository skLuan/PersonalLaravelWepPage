{{-- Theme switch with three states: dark · auto (day/night by the visitor's
     clock at entry) · light. Can appear several times per page (desktop navbar,
     mobile menu): resources/js/darkMode_button.js keeps them all in sync. --}}
@php($name = 'theme-'.\Illuminate\Support\Str::random(6))
<fieldset data-theme-toggle
    {{ $attributes->merge(['class' => 'relative m-0 inline-flex h-8 w-24 shrink-0 items-center rounded-full border-0 bg-gray-500 p-0']) }}>
    <legend class="sr-only">{{ __('messages.a11y.theme') }}</legend>
    <span data-theme-knob aria-hidden="true"
        class="absolute left-0 top-0 block h-8 w-8 transform rounded-full bg-white shadow transition-transform"></span>
    @foreach (['dark' => 'mdi:weather-night', 'auto' => 'mdi:theme-light-dark', 'light' => 'mdi:weather-sunny'] as $value => $icon)
        <label class="relative flex h-8 w-8 cursor-pointer text-skl-black" title="{{ __('messages.theme.'.$value) }}">
            <input type="radio" name="{{ $name }}" value="{{ $value }}" class="peer sr-only">
            <iconify-icon class="m-auto rounded-full text-2xl peer-focus-visible:ring-2 peer-focus-visible:ring-skl-pink"
                icon="{{ $icon }}" aria-hidden="true"></iconify-icon>
            <span class="sr-only">{{ __('messages.theme.'.$value) }}</span>
        </label>
    @endforeach
</fieldset>
