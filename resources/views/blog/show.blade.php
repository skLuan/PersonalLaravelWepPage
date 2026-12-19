@php
    $alternates = collect([$post])->merge($translations)->mapWithKeys(fn ($p) => [$p->locale => $p->url()])->all();
    $schema = [
        array_filter([
            '@type' => 'BlogPosting',
            'headline' => $post->title,
            'description' => $post->seo?->description ?: $post->summary(160),
            'url' => $post->url(),
            'mainEntityOfPage' => $post->url(),
            'inLanguage' => $post->locale,
            'datePublished' => $post->published_at?->toAtomString(),
            'dateModified' => $post->updated_at?->toAtomString(),
            'image' => $post->seo?->og_image ?: $post->coverUrl(),
            'author' => ['@id' => rtrim(url('/'), '/').'/#person'],
            'isPartOf' => ['@id' => rtrim(url('/'), '/').'/#website'],
        ]),
        [
            '@type' => 'BreadcrumbList',
            'itemListElement' => [
                ['@type' => 'ListItem', 'position' => 1, 'name' => __('blog.title'), 'item' => route('blog.index')],
                ['@type' => 'ListItem', 'position' => 2, 'name' => $post->title, 'item' => $post->url()],
            ],
        ],
    ];
@endphp
@extends('layouts.app', [
    'title' => $post->seo?->title ?: $post->title,
    'description' => $post->seo?->description ?: $post->summary(160),
    'canonical' => $post->seo?->canonical_url ?: $post->url(),
    'alternates' => $alternates,
    'image' => $post->seo?->og_image ?: $post->coverUrl(),
    'ogType' => 'article',
    'schema' => $schema,
    'robots' => $post->seo?->noindex || ! $post->isPublished() ? 'noindex,follow' : null,
])
@section('body_class', 'skl-paper')
@section('full_bleed', true)

@section('content')
    @php($primaryCategory = $post->categories->first())
    {{-- La Fosa (resources/js/fosa/reading.js): a published post counts as read
         once its end is reached after words / 450 wpm of visible time. --}}
    <article class="skl-article mx-auto max-w-[720px] px-5 pb-24 pt-10 sm:px-8 lg:pt-16"
        @if ($post->isPublished()) data-fosa-post="{{ $post->translation_group }}" data-words="{{ $post->wordCount() }}" @endif>
        <div class="skl-progress" aria-hidden="true"></div>

        @unless ($post->isPublished())
            <p role="status" class="mb-8 rounded-sm border border-skl-pink p-3 font-skl-titles text-base tracking-normal text-skl-pink dark:border-skl-yellow dark:text-skl-yellow">{{ __('blog.draft_notice') }}</p>
        @endunless

        @include('blog.partials.breadcrumb', [
            'class' => 'mb-8',
            'items' => array_values(array_filter([
                ['label' => __('blog.title'), 'url' => route('blog.index')],
                $primaryCategory ? ['label' => $primaryCategory->name, 'url' => $primaryCategory->url()] : null,
                ['label' => $post->title],
            ])),
        ])

        <header>
            <h1 class="p-0 font-skl-titles text-[2.125rem] font-bold leading-[1.08] tracking-[-0.015em] lg:text-[2.875rem]">{{ $post->title }}</h1>
            @if ($post->subtitle)
                <p class="mt-4 p-0 font-skl-reading text-xl leading-snug tracking-normal skl-muted lg:text-[1.4375rem]">{{ $post->subtitle }}</p>
            @endif
            <div class="mt-8 flex flex-wrap items-baseline gap-x-5 gap-y-1 border-y skl-rule py-4 font-skl-titles text-sm tracking-normal">
                <span class="font-semibold">{{ $post->author?->name ?? config('app.name') }}</span>
                <span class="skl-muted">{{ __('blog.read_time', ['minutes' => $post->readingMinutes()]) }}</span>
                <span class="skl-muted">
                    <span class="sr-only">{{ __('blog.published') }}</span>
                    <time datetime="{{ $post->published_at?->toAtomString() }}">{{ $post->published_at?->translatedFormat('j F Y') }}</time>
                </span>
            </div>
        </header>

        @if ($post->coverUrl())
            <figure class="mt-10 lg:-mx-16">
                <img src="{{ $post->coverUrl() }}" alt="{{ $post->cover_alt ?? '' }}" class="w-full rounded-sm">
            </figure>
        @endif

        {{-- Body is HTML written in the admin editor (trusted, admin-only). --}}
        <div class="skl-prose mt-10">
            {!! $post->body !!}
        </div>
        <div data-fosa-end aria-hidden="true"></div>

        <footer class="mt-16 space-y-6 border-t skl-rule pt-8">
            <p data-fosa-read-note data-text="{{ __('fosa.read.counted') }}" role="status" hidden
                class="skl-fosa-read"></p>
            @if ($post->categories->isNotEmpty())
                <div>
                    <h2 class="sr-only">{{ __('blog.categories') }}</h2>
                    <ul class="flex flex-wrap gap-2 p-0">
                        @foreach ($post->categories as $category)
                            <li><a href="{{ $category->url() }}" class="skl-chip">{{ $category->name }}</a></li>
                        @endforeach
                    </ul>
                </div>
            @endif
            @if ($translations->isNotEmpty())
                <p class="p-0 font-skl-reading text-base tracking-normal skl-muted">{{ __('blog.also_in') }}:
                    @foreach ($translations as $translation)
                        <a href="{{ $translation->url() }}" hreflang="{{ $translation->locale }}" lang="{{ $translation->locale }}" class="skl-link">{{ $translation->title }}</a>
                        ({{ __('blog.locale.' . $translation->locale) }})@if (! $loop->last), @endif
                    @endforeach
                </p>
            @endif
            <p class="flex flex-wrap gap-x-6 gap-y-2 p-0 font-skl-titles text-base tracking-normal">
                <a href="{{ route('blog.index') }}" class="skl-link">{{ __('blog.back') }}</a>
                @if (auth()->user()?->is_admin)
                    <a href="{{ route('filament.admin.resources.posts.edit', $post) }}" class="skl-link">{{ __('blog.edit') }}</a>
                @endif
            </p>
        </footer>
    </article>
@endsection
