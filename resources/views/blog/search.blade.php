@extends('layouts.app', ['title' => __('blog.search.title') . ' · ' . __('blog.title'), 'robots' => 'noindex,follow'])
@section('body_class', 'skl-paper')
@section('full_bleed', true)

@section('content')
    <x-three-canvas />
    <header class="relative z-10 mx-auto max-w-[760px] px-5 pb-8 pt-16 sm:px-8 lg:pt-20">
        @include('blog.partials.breadcrumb', ['class' => 'mb-4', 'items' => [
            ['label' => __('blog.title'), 'url' => route('blog.index')],
            ['label' => __('blog.search.title')],
        ]])
        <h1 class="p-0 font-skl-titles text-[clamp(2.25rem,7vw,4rem)] font-bold leading-[1] tracking-[-0.02em]">
            {{ $term !== '' ? __('blog.search.results_for', ['term' => $term]) : __('blog.search.title') }}
        </h1>
        @include('blog.partials.search-form')
    </header>

    {{-- One glass pane per post, open water between them (as on home). --}}
    <section class="relative z-10 mx-auto max-w-[760px] px-5 pb-24 pt-4 sm:px-8" aria-label="{{ __('blog.search.title') }}">
        @if ($posts->isEmpty())
            <p class="skl-glass skl-glass-card px-6 py-8 font-skl-reading text-lg skl-muted">{{ __('blog.search.none') }}</p>
        @else
            <ol class="list-none space-y-8 p-0 lg:space-y-10">
                @foreach ($posts as $post)
                    <li>@include('blog.partials.post-card', ['headingLevel' => 2, 'card' => true])</li>
                @endforeach
            </ol>
            @if ($posts->hasPages())
                <nav aria-label="{{ __('blog.pagination') }}" class="mt-10">{{ $posts->links() }}</nav>
            @endif
        @endif
    </section>
@endsection
