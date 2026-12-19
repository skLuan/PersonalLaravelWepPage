@php
    $isBlog = request()->routeIs('blog.*');
    $current = fn (bool $active) => $active ? 'aria-current=page' : '';
    $socialLinks = collect(config('site.social', []))
        ->filter(fn ($s) => filled($s['url'] ?? null) && ($s['url'] ?? '') !== 'mailto:')
        ->map(fn ($s) => ['url' => $s['url'], 'icon' => $s['icon'], 'label' => __($s['label_key'])])
        ->values();
    if ($isBlog) {
        $navCategories = \App\Models\Category::query()->locale()->orderBy('name')->get();
        $activeCategory = request()->route('category');
    }
@endphp

{{-- Mobile: back to top (the menu lives in the mobile header below). --}}
<div class="lg:hidden fixed bottom-4 right-4 z-50 transition duration-300" style="opacity: 0; transform: scale(0.6)">
    <button id="top-btn" type="button"
        class="flex h-12 w-12 items-center justify-center rounded-full border border-skl-white/30 bg-skl-black text-skl-white-true shadow-lg shadow-skl-black/30 transition-transform active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-skl-yellow"
        aria-label="{{ __('messages.a11y.back_to_top') }}">
        <iconify-icon class="text-2xl" icon="tabler:arrow-bar-to-up" width="24" height="24" aria-hidden="true"></iconify-icon>
    </button>
</div>

{{-- Desktop navigation --}}
<header class="hidden lg:block fixed top-0 z-40 w-full">
    <nav aria-label="{{ __('messages.a11y.main_nav') }}"
        class="flex justify-between items-center p-4 bg-skl-black border-b-skl-grey border-b shadow-sm">
        <div class="max-w-10/12 mx-auto flex justify-start gap-8 items-center w-full">
            <div class="flex items-center">
                <a class="text-skl-pink hover:text-skl-purple transition-all" href="{{ url('/') }}"
                    {{ $current(request()->routeIs('home')) }}>{{ __('messages.nav.home') }}</a>
                <span class="text-skl-white ml-2 text-lg font-skl-titles" aria-hidden="true">|</span>
                <span class="text-skl-white ml-2 text-lg font-skl-titles">David Luan Erazo</span>
            </div>
            <ul class="flex justify-center items-center gap-4 p-2">
                <li class="p-1">
                    <a class="block font-skl-titles text-lg no-underline font-bold text-skl-pink hover:text-skl-purple transition-all"
                        href="{{ url('/blog') }}" {{ $current($isBlog) }}>{{ __('messages.nav.blog') }}</a>
                </li>
                <li class="p-1">
                    <a class="block font-skl-titles text-lg no-underline font-bold text-skl-pink hover:text-skl-purple transition-all"
                        href="{{ url('/portfolio') }}" {{ $current(request()->routeIs('portfolio')) }}>{{ __('messages.nav.portfolio') }}</a>
                </li>
            </ul>
            <div class="flex items-center space-x-4 ml-auto">
                <x-fosa.hud />
                <x-darkmode-button />
                <x-language-switcher />
            </div>
        </div>
    </nav>

    @if ($isBlog)
        <div class="bg-skl-black border-b border-b-skl-grey">
            <div class="max-w-10/12 mx-auto flex items-center gap-4 py-2 px-4">
                <nav aria-label="{{ __('blog.categories') }}" class="flex-1 min-w-0">
                    <ul class="flex items-center gap-2 overflow-x-auto">
                        <li>
                            <a href="{{ route('blog.index') }}" {{ $current(request()->routeIs('blog.index')) }}
                                class="block whitespace-nowrap px-3 py-1 rounded-sm text-sm transition-all {{ request()->routeIs('blog.index') ? 'bg-skl-purple text-skl-white-true' : 'text-skl-yellow hover:text-skl-pink' }}">
                                {{ __('blog.all_posts') }}
                            </a>
                        </li>
                        @foreach ($navCategories as $navCategory)
                            <li>
                                <a href="{{ route('blog.category', $navCategory->slug) }}" {{ $current($activeCategory === $navCategory->slug) }}
                                    class="block whitespace-nowrap px-3 py-1 rounded-sm text-sm transition-all {{ $activeCategory === $navCategory->slug ? 'bg-skl-purple text-skl-white-true' : 'text-skl-yellow hover:text-skl-pink' }}">
                                    {{ $navCategory->name }}
                                </a>
                            </li>
                        @endforeach
                    </ul>
                </nav>
                @include('blog.partials.nav-search', [
                    'id' => 'nav-blog-search-input',
                    'formClass' => 'flex items-center gap-2 shrink-0',
                    'openClass' => 'w-64 px-3 border visible',
                    'closedClass' => 'w-0 px-0 border-0 invisible',
                    'inputClass' => 'bg-skl-black-90 border-skl-grey rounded-sm py-1 text-sm text-skl-white transition-all duration-300',
                    'buttonClass' => 'flex p-1 text-skl-pink hover:text-skl-purple transition-all',
                    'iconSize' => 22,
                ])
            </div>
        </div>
    @endif
</header>

{{-- Mobile header (every page): blog categories (blog only), then theme,
     language and the Menu button; the menu opens as a sheet under it
     (resources/js/menu_buton.js). Sticky, not fixed: it takes its own space
     at the top of the page, so no page needs extra top padding for it. --}}
<div id="mobile-header" class="lg:hidden sticky top-0 z-40 w-full bg-skl-black text-skl-white border-b border-b-skl-grey shadow-sm">
@if ($isBlog)
    <nav aria-label="{{ __('blog.categories') }}" class="border-b border-b-skl-grey">
        <ul class="flex items-center gap-2 overflow-x-auto whitespace-nowrap px-4 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <li class="shrink-0">
                <a href="{{ route('blog.index') }}" {{ $current(request()->routeIs('blog.index')) }}
                    class="block px-3 py-1 rounded-sm text-sm transition-all {{ request()->routeIs('blog.index') ? 'bg-skl-purple text-skl-white-true' : 'text-skl-yellow' }}">
                    {{ __('blog.all_posts') }}
                </a>
            </li>
            @foreach ($navCategories as $navCategory)
                <li class="shrink-0">
                    <a href="{{ route('blog.category', $navCategory->slug) }}" {{ $current($activeCategory === $navCategory->slug) }}
                        class="block px-3 py-1 rounded-sm text-sm transition-all {{ $activeCategory === $navCategory->slug ? 'bg-skl-purple text-skl-white-true' : 'text-skl-yellow' }}">
                        {{ $navCategory->name }}
                    </a>
                </li>
            @endforeach
        </ul>
    </nav>
@endif
    <div class="flex items-center gap-3 px-4 py-2">
        <x-darkmode-button />
        <x-language-switcher variant="inline" compact />
        <button id="burger-menu-btn" type="button" class="skl-menu-btn ml-auto"
            aria-controls="mobile-menu" aria-expanded="false">
            <span class="skl-menu-icon" aria-hidden="true"><span></span><span></span><span></span></span>
            <span>{{ __('messages.nav.menu') }}</span>
        </button>
    </div>

    <nav id="mobile-menu" aria-label="{{ __('messages.a11y.main_nav') }}" class="skl-menu-panel">
        <ul class="list-none px-5 pt-6">
            @foreach ([
                ['url' => url('/'), 'label' => __('messages.nav.home'), 'active' => request()->routeIs('home', 'home.fallback')],
                ['url' => url('/blog'), 'label' => __('messages.nav.blog'), 'active' => $isBlog],
                ['url' => url('/portfolio'), 'label' => __('messages.nav.portfolio'), 'active' => request()->routeIs('portfolio*')],
            ] as $item)
                <li class="skl-menu-item border-b border-skl-white/10" style="--i: {{ $loop->index }}">
                    <a class="skl-menu-link" href="{{ $item['url'] }}" {{ $current($item['active']) }}>{{ $item['label'] }}</a>
                </li>
            @endforeach
        </ul>
        {{-- La Fosa: the visitor's school (resources/js/fosa/hud.js). --}}
        <div class="skl-menu-item px-5 pt-8" style="--i: 3">
            <x-fosa.hud variant="menu" />
        </div>
        @if ($socialLinks->isNotEmpty())
            <div class="skl-menu-item px-5 pb-10 pt-10" style="--i: 4">
                <p id="mobile-social-heading" class="p-0 font-skl-titles text-xs font-medium uppercase tracking-[0.14em] text-skl-white/70">{{ __('messages.footer.follow_me') }}</p>
                <ul class="mt-3 flex list-none flex-row flex-wrap gap-2 p-0" aria-labelledby="mobile-social-heading">
                    @foreach ($socialLinks as $link)
                        <li>
                            <a class="flex h-11 w-11 items-center justify-center rounded-full border border-skl-white/25 p-0 text-skl-white-true no-underline transition-colors hover:border-skl-yellow hover:text-skl-yellow focus:text-skl-yellow" href="{{ $link['url'] }}"
                                @unless (str_starts_with($link['url'], 'mailto:')) target="_blank" rel="noopener noreferrer" @endunless>
                                <iconify-icon class="text-xl" icon="{{ $link['icon'] }}" width="20" height="20" aria-hidden="true"></iconify-icon>
                                <span class="sr-only">{{ $link['label'] }}</span>
                            </a>
                        </li>
                    @endforeach
                </ul>
            </div>
        @endif
    </nav>
</div>

@if ($isBlog)
    {{-- Mobile: search floating above the menu buttons --}}
    @include('blog.partials.nav-search', [
        'id' => 'mobile-blog-search-input',
        'formClass' => 'lg:hidden fixed right-4 bottom-20 z-50 flex flex-row items-center gap-2',
        'openClass' => 'w-[70vw] px-3 border opacity-100 visible',
        'closedClass' => 'w-0 px-0 border-0 opacity-0 invisible',
        'inputClass' => 'bg-skl-black-90 border-skl-pink rounded-full py-2 text-skl-white transition-all duration-300',
        'buttonClass' => 'flex border border-skl-purple rounded-full p-2 bg-skl-white-true dark:bg-skl-black text-skl-pink',
        'iconSize' => 32,
    ])
    <script>
        document.querySelectorAll('[data-blog-search]').forEach((form) => {
            const input = form.querySelector('[data-blog-search-input]');
            const toggle = form.querySelector('[data-blog-search-toggle]');
            const open = input.dataset.open.split(' ');
            const closed = input.dataset.closed.split(' ');
            const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
            const setOpen = (value) => {
                input.classList.remove(...(value ? closed : open));
                input.classList.add(...(value ? open : closed));
                toggle.setAttribute('aria-expanded', value ? 'true' : 'false');
                if (value) input.focus();
            };
            toggle.addEventListener('click', () => {
                if (isOpen() && input.value.trim() !== '') form.submit();
                else setOpen(!isOpen());
            });
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    setOpen(false);
                    toggle.focus();
                }
            });
            document.addEventListener('click', (e) => {
                if (isOpen() && !form.contains(e.target) && input.value.trim() === '') setOpen(false);
            });
        });
    </script>
@endif
