{{-- variant="dropdown" (desktop navbar, one per page: fixed ids + script)
     variant="inline"   (mobile header: plain links, can repeat, no script)
     compact            (inline only: shows EN / ES, the full name stays for screen readers) --}}
@props(['currentLocale' => null, 'variant' => 'dropdown', 'compact' => false])

@php
    $currentLocale = $currentLocale ?? app()->getLocale();
    $availableLocales = config('app.available_locales', ['en']);
    $localeNames = [
        'en' => __('messages.lang.english'),
        'es' => __('messages.lang.spanish'),
    ];
@endphp

@if ($variant === 'inline')
<div class="flex items-center gap-2" data-language-switcher="inline">
    <iconify-icon icon="tabler:language" class="text-xl text-skl-pink" aria-hidden="true"></iconify-icon>
    <ul class="flex items-center gap-1" aria-label="{{ __('messages.lang.label') }}">
        @foreach ($availableLocales as $locale)
            <li>
                @if ($locale === $currentLocale)
                    <span aria-current="true" lang="{{ $locale }}"
                        class="flex items-center rounded-sm bg-skl-purple font-bold text-skl-white-true {{ $compact ? 'min-h-[32px] px-2 text-xs tracking-[0.08em]' : 'px-2 py-1 text-sm' }}"><x-locale-label :locale="$locale" :name="$localeNames[$locale] ?? strtoupper($locale)" :compact="$compact" /></span>
                @else
                    <a href="{{ route('locale.switch', $locale) }}" hreflang="{{ $locale }}" lang="{{ $locale }}"
                        class="flex items-center rounded-sm no-underline transition-colors {{ $compact ? 'min-h-[32px] p-0 px-2 text-xs font-bold tracking-[0.08em] text-skl-white hover:text-skl-yellow focus:text-skl-yellow' : 'px-2 py-1 text-sm text-skl-pink hover:text-skl-purple' }}"><x-locale-label :locale="$locale" :name="$localeNames[$locale] ?? strtoupper($locale)" :compact="$compact" /></a>
                @endif
            </li>
        @endforeach
    </ul>
</div>
@else
<div class="relative inline-block">
    <button id="language-dropdown-btn"
            class="flex items-center space-x-2 px-3 py-2 text-sm font-medium text-skl-pink hover:text-skl-purple transition-all rounded-md focus:outline-none focus:ring-2 focus:ring-skl-purple"
            type="button"
            aria-controls="language-dropdown-menu"
            aria-expanded="false">
        <iconify-icon icon="tabler:language" class="w-5 h-5" aria-hidden="true"></iconify-icon>
        <span class="sr-only">{{ __('messages.lang.label') }}:</span>
        <span class="hidden sm:inline">{{ $localeNames[$currentLocale] ?? strtoupper($currentLocale) }}</span>
        <span class="sr-only sm:hidden">{{ $localeNames[$currentLocale] ?? strtoupper($currentLocale) }}</span>
        <iconify-icon icon="tabler:chevron-down" class="w-4 h-4" aria-hidden="true"></iconify-icon>
    </button>

    <div id="language-dropdown-menu"
         class="absolute right-0 mt-2 w-32 bg-skl-white dark:bg-skl-black border border-skl-grey rounded-md shadow-lg opacity-0 invisible transform scale-95 transition-all duration-200 z-50">
        <ul>
        @foreach($availableLocales as $locale)
            @if($locale !== $currentLocale)
                <li>
                <a href="{{ route('locale.switch', $locale) }}"
                   class="block px-4 py-2 text-sm text-skl-pink hover:text-skl-purple hover:bg-skl-grey-50 dark:hover:bg-skl-grey transition-colors"
                   hreflang="{{ $locale }}"
                   lang="{{ $locale }}">
                    {{ $localeNames[$locale] }}
                </a>
                </li>
            @endif
        @endforeach
        </ul>
    </div>
</div>

<script>
document.addEventListener('DOMContentLoaded', function() {
    const dropdownBtn = document.getElementById('language-dropdown-btn');
    const dropdownMenu = document.getElementById('language-dropdown-menu');
    let isOpen = false;

    function toggleDropdown() {
        isOpen = !isOpen;
        if (isOpen) {
            dropdownMenu.classList.remove('opacity-0', 'invisible', 'scale-95');
            dropdownMenu.classList.add('opacity-100', 'visible', 'scale-100');
            dropdownBtn.setAttribute('aria-expanded', 'true');
        } else {
            dropdownMenu.classList.add('opacity-0', 'invisible', 'scale-95');
            dropdownMenu.classList.remove('opacity-100', 'visible', 'scale-100');
            dropdownBtn.setAttribute('aria-expanded', 'false');
        }
    }

    function closeDropdown() {
        if (isOpen) {
            toggleDropdown();
        }
    }

    // Toggle dropdown on button click
    dropdownBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        toggleDropdown();
    });

    // Close dropdown when clicking outside
    document.addEventListener('click', function(e) {
        if (!dropdownBtn.contains(e.target) && !dropdownMenu.contains(e.target)) {
            closeDropdown();
        }
    });

    // Close dropdown on escape key
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && isOpen) {
            closeDropdown();
            dropdownBtn.focus();
        }
    });

    // Handle language switch links
    dropdownMenu.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            const locale = this.getAttribute('href').split('/').pop();

            // Show loading state
            this.setAttribute('aria-busy', 'true');
            this.innerHTML = '<span class="flex items-center"><iconify-icon icon="tabler:loader" class="w-4 h-4 animate-spin mr-2" aria-hidden="true"></iconify-icon>{{ __("messages.loading") }}</span>';

            // Redirect to new locale
            window.location.href = this.getAttribute('href');
        });
    });
});
</script>
@endif
