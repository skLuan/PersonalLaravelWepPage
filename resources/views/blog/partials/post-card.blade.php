{{-- One post in a list, Medium-style row: title, dek, meta, thumbnail on the right.
     $headingLevel: 2 on the index (the page h1 is "Blog"), 3 on home.
     $lead: the first post on the blog's first page, with a wide cover on top.
     $compact: no thumbnail and a shorter dek (home).
     $card: its own glass pane instead of a ruled row (home). --}}
@php
    $tag = 'h' . ($headingLevel ?? 2);
    $lead = $lead ?? false;
    $compact = $compact ?? false;
    $card = $card ?? false;
    $dek = $post->subtitle ?: $post->summary(220);
@endphp
<article class="relative {{ $card ? 'skl-glass skl-glass-card px-5 py-6 transition-colors hover:border-skl-pink/50 sm:px-7 dark:hover:border-skl-yellow/50' : 'py-7 lg:py-8 border-b skl-rule' }}">
    @if ($lead && $post->coverUrl())
        <figure class="mb-6 aspect-[16/9] overflow-hidden {{ $card ? 'rounded-lg' : 'rounded-sm' }} bg-skl-black/5 dark:bg-skl-white/5">
            <img src="{{ $post->coverUrl() }}" alt="{{ $post->cover_alt ?? '' }}" class="h-full w-full object-cover">
        </figure>
    @endif

    <div class="flex items-start gap-5 sm:gap-8">
        <div class="min-w-0 flex-1">
            <{{ $tag }} class="p-0 font-skl-titles font-bold not-italic leading-tight tracking-tight {{ $lead ? 'text-[1.75rem] lg:text-[2.25rem]' : ($compact ? 'text-xl' : 'text-xl lg:text-2xl') }}">
                {{-- The link covers the whole row; the category links sit above it. --}}
                <a href="{{ $post->url() }}" class="skl-plain hover:text-skl-pink dark:hover:text-skl-yellow after:absolute after:inset-0 after:content-['']">{{ $post->title }}</a>
            </{{ $tag }}>
            @if ($dek)
                <p class="mt-2 p-0 font-skl-reading tracking-normal skl-muted {{ $lead ? 'text-lg lg:text-xl leading-relaxed line-clamp-3' : 'text-base lg:text-[1.0625rem] leading-relaxed ' . ($compact ? 'line-clamp-2' : 'line-clamp-3') }}">{{ $dek }}</p>
            @endif
            <p class="mt-4 p-0 flex flex-wrap items-center gap-x-4 gap-y-1 font-skl-titles text-sm tracking-normal leading-normal skl-muted">
                <time datetime="{{ $post->published_at?->toAtomString() }}">{{ $post->published_at?->translatedFormat('j M Y') }}</time>
                <span>{{ __('blog.read_time', ['minutes' => $post->readingMinutes()]) }}</span>
                @unless ($compact)
                    @foreach ($post->categories as $category)
                        <a href="{{ $category->url() }}" class="skl-plain relative z-10 text-skl-purple underline-offset-4 hover:underline dark:text-skl-yellow">{{ $category->name }}</a>
                    @endforeach
                @endunless
            </p>
        </div>
        @if (! $lead && ! $compact && $post->coverUrl())
            <figure class="mt-1 h-20 w-20 shrink-0 overflow-hidden rounded-sm bg-skl-black/5 sm:h-28 sm:w-40 dark:bg-skl-white/5">
                <img src="{{ $post->coverUrl() }}" alt="{{ $post->cover_alt ?? '' }}" loading="lazy" class="h-full w-full object-cover">
            </figure>
        @endif
    </div>
</article>
