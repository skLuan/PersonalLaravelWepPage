<div class="px-4 flex justify-end items-center space-x-2 lg:max-w-screen-xl">
    <label class="relative inline-flex items-center cursor-pointer">
        <input type="checkbox" role="switch" class="sr-only peer" id="check-dark-mode">
        <span class="sr-only">{{ __('messages.a11y.dark_mode') }}</span>
        <div class="w-16 h-8 bg-gray-500 rounded-full transition-colors duration-300 peer-focus-visible:ring-2 peer-focus-visible:ring-skl-pink" aria-hidden="true">
            <div
                class="toggler relative top-0 left-0 w-8 h-8 rounded-full bg-white shadow transform transition-transform">
            </div>
        </div>
        <span class="flex text-sm absolute left-0 font-bold w-8 h-8" aria-hidden="true"><iconify-icon
                class="text-2xl m-auto" icon="mdi:weather-night"></iconify-icon></span>
        <span class="flex absolute right-0 text-sm font-bold w-8 h-8" aria-hidden="true"><iconify-icon
                class="text-2xl m-auto" icon="mdi:weather-sunny"></iconify-icon></span>
    </label>
</div>
