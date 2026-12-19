@php
    $title = __('portfolio.title');
    $domain = fn (?string $url) => $url ? rtrim(\Illuminate\Support\Str::after($url, '://'), '/') : null;
    $email = config('site.email');
    $socialLinks = collect(config('site.social', []))
        ->reject(fn ($s, $key) => $key === 'email' || blank($s['url'] ?? null))
        ->map(fn ($s) => ['url' => $s['url'], 'icon' => $s['icon'], 'label' => __($s['label_key'])]);
@endphp
@extends('layouts.app', ['title' => $title])
@section('body_class', 'skl-paper')
@section('full_bleed', true)

{{-- "Ping" (docs/DESIGN.md): the page is a sonar. The hero and the two bands
     sit on the open sea, where the PortfolioLevel field shows sea, space and
     screen; the content is on glass. [data-depth] marks where each black is
     fully on; [data-ping] elements send a ping on hover/focus. --}}
@section('content')
    <x-three-canvas level="portfolio" />

    <section aria-labelledby="portfolio-title" data-depth="0"
        class="relative z-10 mx-auto flex min-h-[calc(100dvh-3.75rem)] max-w-[1120px] flex-col justify-end px-5 pb-12 pt-16 sm:px-8 lg:min-h-[calc(100dvh-7.25rem)] lg:pb-16">
        <p class="skl-label">
            <span>{{ __('portfolio.hero.kicker') }}</span>
            <span aria-hidden="true" class="mx-2">·</span>
            <span>{{ trans_choice('portfolio.projects.count', $projects->count(), ['count' => $projects->count()]) }}</span>
        </p>
        <h1 id="portfolio-title" class="skl-display mt-5 max-w-[14ch] p-0">{{ __('portfolio.hero.title') }}</h1>
        <p class="mt-8 max-w-[38ch] p-0 font-skl-reading text-[1.3125rem] italic leading-snug tracking-normal lg:mt-10 lg:text-[1.75rem]">
            {{ __('portfolio.hero.lead') }}
        </p>
        <div class="mt-9 flex flex-wrap items-center gap-3 lg:mt-12">
            <a href="#projects" class="skl-btn skl-btn-solid">{{ __('portfolio.hero.cta_projects') }}</a>
            <a href="#contact" class="skl-btn">{{ __('portfolio.hero.cta_contact') }}</a>
        </div>
        <p class="skl-label mt-10 flex items-center gap-3 motion-reduce:hidden lg:mt-14">
            <span class="skl-ping-dot" aria-hidden="true"></span>
            <span class="pointer-coarse:hidden">{{ __('portfolio.hero.hint_pointer') }}</span>
            <span class="hidden pointer-coarse:inline">{{ __('portfolio.hero.hint_touch') }}</span>
        </p>
    </section>

    {{-- Projects --}}
    <div class="skl-glass relative z-10">
        <section id="projects" aria-labelledby="projects-title"
            class="mx-auto max-w-[1120px] scroll-mt-20 px-5 pb-16 pt-12 sm:px-8 lg:scroll-mt-32 lg:pb-24 lg:pt-16">
            <div class="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div>
                    <h2 id="projects-title" class="skl-h2 p-0">{{ __('portfolio.projects.title') }}</h2>
                    <p class="mt-3 max-w-[46ch] p-0 font-skl-reading text-lg leading-relaxed tracking-normal skl-muted">{{ __('portfolio.projects.intro') }}</p>
                </div>
                @if ($skills->count() > 1)
                    <div role="group" aria-label="{{ __('portfolio.projects.filter_label') }}" class="flex flex-wrap gap-2" data-project-filter>
                        <button type="button" class="skl-filter" aria-pressed="true" data-filter="">
                            {{ __('portfolio.projects.filter_all') }} <span class="skl-filter-count">{{ $projects->count() }}</span>
                        </button>
                        @foreach ($skills as $skill)
                            <button type="button" class="skl-filter" aria-pressed="false" data-filter="{{ $skill->id }}">
                                {{ $skill->name }} <span class="skl-filter-count">{{ $skill->projects_count }}</span>
                            </button>
                        @endforeach
                    </div>
                @endif
            </div>

            <p class="sr-only" aria-live="polite" data-project-status
                data-template="{{ __('portfolio.projects.showing', ['shown' => ':shown', 'total' => ':total']) }}"></p>

            @if ($projects->isEmpty())
                <p class="mt-10 p-0 text-base skl-muted">{{ __('portfolio.projects.no_projects') }}</p>
            @else
                <ol class="skl-projects mt-10 list-none border-t skl-rule p-0 lg:mt-14" data-project-list>
                    @foreach ($projects as $project)
                        <li class="skl-project" data-ping data-skills="{{ $project->skills->pluck('id')->join(' ') }}">
                            <a href="{{ $project->site_url }}" target="_blank" rel="noopener" class="skl-project-link" data-fosa-project="{{ $project->slug }}">
                                <span class="skl-project-index" aria-hidden="true">{{ sprintf('%02d', $loop->iteration) }}</span>
                                <div class="skl-project-head">
                                    <h3 class="skl-project-title">{{ trim($project->title) }}</h3>
                                    @if ($domain($project->site_url))
                                        <span class="skl-project-domain">{{ $domain($project->site_url) }}<span aria-hidden="true"> ↗</span></span>
                                    @endif
                                </div>
                                <div class="skl-project-body">
                                    <p class="p-0 font-skl-reading text-base leading-relaxed tracking-normal lg:text-[1.0625rem]">{{ $project->short_description }}</p>
                                    @if ($project->skills->isNotEmpty())
                                        <span class="mt-4 flex flex-wrap gap-2">
                                            @foreach ($project->skills as $skill)
                                                <span class="skl-tag">{{ $skill->name }}</span>
                                            @endforeach
                                        </span>
                                    @endif
                                </div>
                                @if ($project->image_path)
                                    <div class="skl-project-thumb">
                                        <img src="{{ $project->image_path }}" alt="" width="600" height="400" loading="lazy" decoding="async">
                                    </div>
                                @endif
                                <span class="sr-only">{{ __('portfolio.projects.new_tab') }}</span>
                            </a>
                        </li>
                    @endforeach
                </ol>
            @endif
        </section>
    </div>

    {{-- Band: space --}}
    <div data-depth="0.5" class="skl-band relative z-10 mx-auto max-w-[1120px] px-5 sm:px-8">
        <p class="skl-band-word p-0" aria-hidden="true">{{ __('portfolio.bands.space') }}</p>
        <p class="skl-band-line p-0"><span class="sr-only">{{ __('portfolio.bands.space') }}. </span>{{ __('portfolio.bands.space_line') }}</p>
    </div>

    {{-- What I do --}}
    <div class="skl-glass relative z-10">
        <section id="what-i-do" aria-labelledby="what-title"
            class="mx-auto grid max-w-[1120px] scroll-mt-20 gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-16 lg:py-24">
            <div class="lg:sticky lg:top-36 lg:self-start">
                <h2 id="what-title" class="skl-h2 p-0">{{ __('portfolio.what_i_do.title') }}</h2>
                <p class="mt-3 p-0 font-skl-reading text-lg leading-relaxed tracking-normal skl-muted">{{ __('portfolio.what_i_do.intro') }}</p>
            </div>
            <div class="grid gap-12 md:grid-cols-2 md:gap-10">
                @foreach ([
                    'design' => ['services', ['navigation_optimization', 'custom_interface_design', 'digital_product_creation']],
                    'development' => ['dev_services', ['custom_web_experience', 'web_performance_optimization', 'technological_optimization']],
                ] as $group => [$key, $items])
                    <section aria-labelledby="what-{{ $group }}">
                        <h3 id="what-{{ $group }}" class="skl-label not-italic">{{ __("portfolio.what_i_do.$group") }}</h3>
                        <dl class="mt-4 border-t skl-rule">
                            @foreach ($items as $item)
                                <div class="border-b skl-rule py-5">
                                    <dt class="font-skl-titles text-xl font-semibold leading-tight">{{ __("portfolio.what_i_do.$key.$item.title") }}</dt>
                                    <dd class="mt-2 font-skl-reading text-base leading-relaxed skl-muted">{{ __("portfolio.what_i_do.$key.$item.description") }}</dd>
                                </div>
                            @endforeach
                        </dl>
                    </section>
                @endforeach
            </div>
        </section>
    </div>

    {{-- Band: screen --}}
    <div data-depth="1" class="skl-band relative z-10 mx-auto max-w-[1120px] px-5 sm:px-8">
        <p class="skl-band-word p-0" aria-hidden="true">{{ __('portfolio.bands.screen') }}</p>
        <p class="skl-band-line p-0"><span class="sr-only">{{ __('portfolio.bands.screen') }}. </span>{{ __('portfolio.bands.screen_line') }}</p>
    </div>

    {{-- About + contact --}}
    <div class="skl-glass relative z-10">
        <section id="about" aria-labelledby="about-title"
            class="mx-auto grid max-w-[1120px] scroll-mt-20 gap-10 px-5 pt-14 sm:px-8 md:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16 lg:pt-24">
            <figure class="skl-portrait">
                <img src="/imgs/Luan_square.png" alt="{{ __('portfolio.about_me.photo_alt') }}" width="1000" height="1000" loading="lazy" decoding="async">
            </figure>
            <div>
                <h2 id="about-title" class="skl-h2 p-0">{{ __('portfolio.about_me.title') }}</h2>
                <p class="skl-label mt-3">{{ __('portfolio.about_me.facts') }}</p>
                <p class="mt-6 max-w-[62ch] p-0 font-skl-reading text-[1.0625rem] leading-[1.75] tracking-normal lg:text-lg lg:leading-[1.75]">{{ __('portfolio.about_me.paragraph1') }}</p>
                <p class="mt-5 max-w-[62ch] p-0 font-skl-reading text-[1.0625rem] leading-[1.75] tracking-normal skl-muted lg:text-lg lg:leading-[1.75]">{{ __('portfolio.about_me.paragraph2') }}</p>
            </div>
        </section>

        <section id="contact" aria-labelledby="contact-title"
            class="mx-auto max-w-[1120px] scroll-mt-20 px-5 pb-24 pt-16 sm:px-8 lg:pb-32 lg:pt-24">
            <div class="border-t skl-rule pt-12 lg:pt-16">
                <h2 id="contact-title" class="skl-h2 p-0">{{ __('portfolio.contact.title') }}</h2>
                <p class="mt-3 max-w-[40ch] p-0 font-skl-reading text-lg leading-relaxed tracking-normal skl-muted">{{ __('portfolio.contact.lead') }}</p>
                @if ($email)
                    <a href="mailto:{{ $email }}" class="skl-mail" data-ping>{{ $email }}</a>
                @endif
                @if ($socialLinks->isNotEmpty())
                    <p id="contact-elsewhere" class="skl-label mt-12">{{ __('portfolio.contact.elsewhere') }}</p>
                    <ul class="mt-4 flex list-none flex-wrap gap-2 p-0" aria-labelledby="contact-elsewhere">
                        @foreach ($socialLinks as $link)
                            <li>
                                <a href="{{ $link['url'] }}" target="_blank" rel="noopener noreferrer" class="skl-btn skl-btn-small">
                                    <iconify-icon icon="{{ $link['icon'] }}" width="18" height="18" aria-hidden="true"></iconify-icon>
                                    {{ $link['label'] }}
                                </a>
                            </li>
                        @endforeach
                    </ul>
                @endif
            </div>
        </section>
    </div>
@endsection
