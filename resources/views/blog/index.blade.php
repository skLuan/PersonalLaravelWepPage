@php
    $canonical = $category ? ($category->seo?->canonical_url ?: $category->url()) : route('blog.index');
    $alternates = $category
        ? collect(config('app.available_locales'))->mapWithKeys(fn ($l) => [$l => $category->translation($l)?->url()])->filter()->all()
        : collect(config('app.available_locales'))->mapWithKeys(fn ($l) => [$l => route('blog.index', ['locale' => $l])])->all();
    if ($posts->currentPage() > 1) {
        $canonical .= '?page='.$posts->currentPage();
    }
    $schema = null;
    if ($category) {
        $schema = [
            [
                '@type' => 'CollectionPage',
                'name' => $category->seo?->title ?: $category->name,
                'description' => $category->seo?->description ?: $category->description,
                'url' => $category->url(),
                'inLanguage' => $category->locale,
                'isPartOf' => ['@id' => rtrim(url('/'), '/').'/#website'],
            ],
            [
                '@type' => 'BreadcrumbList',
                'itemListElement' => [
                    ['@type' => 'ListItem', 'position' => 1, 'name' => __('blog.title'), 'item' => route('blog.index')],
                    ['@type' => 'ListItem', 'position' => 2, 'name' => $category->name, 'item' => $category->url()],
                ],
            ],
        ];
    }
@endphp
@extends('layouts.app', [
    'title' => $category ? ($category->seo?->title ?: $category->name . ' · ' . __('blog.title')) : __('blog.title'),
    'description' => ($category?->seo?->description ?: $category?->description) ?: __('blog.intro'),
    'canonical' => $canonical,
    'alternates' => $alternates,
    'image' => $category?->seo?->og_image,
    'schema' => $schema,
    'robots' => $category?->seo?->noindex ? 'noindex,follow' : null,
])
@section('body_class', 'skl-paper')
@section('full_bleed', true)

@section('content')
    <x-three-canvas />

    {{-- The squid sea shows through this band; the sheet below scrolls over it. --}}
    <header class="relative z-10 mx-auto flex min-h-[42dvh] max-w-[760px] flex-col justify-end px-5 pb-10 pt-16 sm:px-8 lg:min-h-[48dvh]">
        @if ($category)
            @include('blog.partials.breadcrumb', ['class' => 'mb-4', 'items' => [
                ['label' => __('blog.title'), 'url' => route('blog.index')],
                ['label' => $category->name],
            ]])
            <h1 class="p-0 font-skl-titles text-[clamp(2.75rem,9vw,5.5rem)] font-bold leading-[0.95] tracking-[-0.02em]">{{ $category->name }}</h1>
            @if ($category->description)
                <p class="mt-5 max-w-[46ch] p-0 font-skl-reading text-xl italic leading-snug tracking-normal">{{ $category->description }}</p>
            @endif
        @else
            <h1 class="p-0 font-skl-titles text-[clamp(4rem,16vw,8.5rem)] font-bold leading-[0.85] tracking-[-0.03em]">{{ __('blog.title') }}</h1>
            <p class="mt-6 max-w-[34ch] p-0 font-skl-reading text-2xl italic leading-snug tracking-normal lg:text-[1.75rem]">{{ __('blog.tagline') }}</p>
            <p class="mt-2 max-w-[46ch] p-0 font-skl-reading text-lg leading-relaxed tracking-normal skl-muted">{{ __('blog.intro') }}</p>
        @endif
    </header>

    {{-- One glass pane per post, open water between them (as on home). --}}
    <section class="relative z-10 mx-auto max-w-[760px] px-5 pb-24 pt-4 sm:px-8" aria-label="{{ $category ? $category->name : __('blog.title') }}">
        @if ($posts->isEmpty())
            <p class="skl-glass skl-glass-card px-6 py-8 font-skl-reading text-lg skl-muted">{{ __('blog.empty') }}</p>
        @else
            <ol class="list-none space-y-8 p-0 lg:space-y-10">
                @foreach ($posts as $post)
                    <li>@include('blog.partials.post-card', [
                        'headingLevel' => 2,
                        'lead' => $loop->first && ! $category && $posts->onFirstPage(),
                        'card' => true,
                    ])</li>
                @endforeach
            </ol>
        @endif

        @if ($posts->hasPages())
            <nav aria-label="{{ __('blog.pagination') }}" class="mt-10">
                {{ $posts->links() }}
            </nav>
        @endif

        <p class="mt-10 flex items-center gap-2 p-0 font-skl-titles text-sm tracking-normal skl-muted">
            <iconify-icon icon="tabler:rss" width="18" height="18" aria-hidden="true"></iconify-icon>
            <a href="{{ route('blog.feed') }}" class="skl-plain underline underline-offset-4 hover:text-skl-pink dark:hover:text-skl-yellow">{{ __('blog.feed.link') }}</a>
        </p>
    </section>
@endsection
