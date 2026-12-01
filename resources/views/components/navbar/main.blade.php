@php
    $isBlog = request()->routeIs('blog.*');
    $current = fn (bool $active) => $active ? 'aria-current=page' : '';
    $socialLinks = [
        ['url' => 'https://twitter.com/yourprofile', 'icon' => 'simple-icons:medium', 'label' => __('messages.social.medium')],
        ['url' => 'https://github.com/yourprofile', 'icon' => 'akar-icons:github-fill', 'label' => __('messages.social.github')],
        ['url' => 'https://linkedin.com/in/yourprofile', 'icon' => 'icomoon-free:linkedin', 'label' => __('messages.social.linkedin')],
        ['url' => 'https://instagram.com/yourprofile', 'icon' => 'akar-icons:instagram-fill', 'label' => __('messages.social.instagram')],
        ['url' => 'https://facebook.com/yourprofile', 'icon' => 'akar-icons:facebook-fill', 'label' => __('messages.social.facebook')],
        ['url' => 'mailto:youremail@example.com', 'icon' => 'akar-icons:mail-fill', 'label' => __('messages.social.email')],
    ];
    if ($isBlog) {
        $navCategories = \App\Models\Category::query()->locale()->orderBy('name')->get();
        $activeCategory = request()->route('category');
    }
@endphp

{{-- Mobile navigation --}}
<nav id="mobile-navbar" aria-label="{{ __('messages.a11y.main_nav') }}"
    class="z-50 lg:hidden p-4 fixed w-full bottom-0 bg-skl-white dark:bg-skl-black border-t-skl-grey border-t shadow-sm">
    <div class="z-50 absolute right-0 bottom-32 flex flex-row transition-all">
        <button id="burger-menu-btn" type="button"
            class="border border-skl-purple rounded-full p-2 mr-4 bg-skl-white-true dark:bg-skl-black flex"
            aria-controls="mobile-menu" aria-expanded="false" aria-label="{{ __('messages.nav.toggle_navigation') }}">
            <iconify-icon class="icony text-2xl text-skl-pink transition-all m-auto" icon="tabler:menu-3"
                width="32" height="32" aria-hidden="true"></iconify-icon>
        </button>
        <button id="top-btn" type="button"
            class="flex border border-skl-purple rounded-full p-2 mr-2 bg-skl-white-true dark:bg-skl-black"
            aria-label="{{ __('messages.a11y.back_to_top') }}">
            <iconify-icon class="text-2xl text-skl-pink transition-all m-auto min-w-8"
                icon="tabler:arrow-bar-to-up" width="32" height="32" aria-hidden="true"></iconify-icon>
        </button>
    </div>

    <div id="mobile-menu"
        class="absolute rounded-sm transition-all translate-x-full invisible right-0 bottom-16 min-h-44 bg-skl-black-90 text-skl-white border border-skl-pink w-10/12 p-4">
        <ul>
            <li class="p-1">
                <a class="block text-lg no-underline font-bold text-skl-pink hover:text-skl-purple transition-all"
                    href="{{ url('/') }}" {{ $current(request()->routeIs('home')) }}>{{ __('messages.nav.home') }}</a>
            </li>
            <li class="p-1">
                <a class="block text-lg no-underline font-bold text-skl-pink hover:text-skl-purple transition-all"
                    href="{{ url('/blog') }}" {{ $current($isBlog) }}>{{ __('messages.nav.blog') }}</a>
            </li>
            <li class="p-1">
                <a class="block text-lg no-underline font-bold text-skl-pink hover:text-skl-purple transition-all"
                    href="{{ url('/portfolio') }}" {{ $current(request()->routeIs('portfolio')) }}>{{ __('messages.nav.portfolio') }}</a>
            </li>
        </ul>
        <p id="mobile-social-heading" class="pb-2 pt-2 font-bold">{{ __('messages.footer.follow_me') }}</p>
        <ul class="flex flex-row flex-wrap gap-2" aria-labelledby="mobile-social-heading">
            @foreach ($socialLinks as $link)
                <li>
                    <a class="inline-flex p-1" href="{{ $link['url'] }}"
                        @unless (str_starts_with($link['url'], 'mailto:')) target="_blank" rel="noopener noreferrer" @endunless>
                        <iconify-icon class="text-2xl" icon="{{ $link['icon'] }}" width="24" height="24" aria-hidden="true"></iconify-icon>
                        <span class="sr-only">{{ $link['label'] }}</span>
                    </a>
                </li>
            @endforeach
        </ul>
    </div>
</nav>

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

{{-- Mobile header (every page): blog categories (blog only), then theme and
     language. Sticky, not fixed: it takes its own space at the top of the
     page, so no page needs extra top padding for it. --}}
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
    <div class="flex items-center justify-between gap-4 px-4 py-2">
        <x-darkmode-button />
        <x-language-switcher variant="inline" />
    </div>
</div>

@if ($isBlog)
    {{-- Mobile: search floating above the menu buttons --}}
    @include('blog.partials.nav-search', [
        'id' => 'mobile-blog-search-input',
        'formClass' => 'lg:hidden fixed right-0 bottom-48 z-50 flex flex-row items-center gap-2 mr-4',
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
