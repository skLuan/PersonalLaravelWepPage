@extends('layouts.app')
@section('body_class', 'skl-paper')
@section('full_bleed', true)

@section('content')
    <x-three-canvas level="home" />

    {{-- The name and the line under it sit on the open sea (HomeLevel); the
         longer text is on the glass sheet below, so it stays legible. --}}
    <section aria-labelledby="home-title" class="relative z-10 mx-auto flex min-h-[58dvh] max-w-[1120px] flex-col justify-end px-5 pb-12 pt-12 sm:px-8 lg:min-h-[64dvh] lg:pb-16">
        <h1 id="home-title" class="p-0 font-skl-titles not-italic">
            <span class="block text-2xl font-medium tracking-normal lg:text-3xl">{{ __('messages.home.first_name') }}</span>
            <span class="block text-[clamp(3.25rem,17vw,9.5rem)] font-bold leading-[0.9] tracking-[-0.03em]">{{ __('messages.home.second_name') . ' ' . __('messages.home.last_name') }}</span>
        </h1>
        <p class="mt-10 max-w-[30ch] p-0 font-skl-reading text-[1.625rem] italic leading-snug tracking-normal lg:mt-14 lg:text-[2.125rem]">
            {{ __('messages.home.description') }}
        </p>
    </section>

    {{-- Separate panes of glass, not one sheet: the open sea between and
         beside them leaves room to see the squids. --}}
    <div class="relative z-10 mx-auto max-w-[1120px] px-5 pb-24 sm:px-8">
        <div class="skl-glass skl-glass-card max-w-[46rem] px-5 py-7 sm:px-8 lg:px-10 lg:py-9">
            <p class="max-w-[58ch] p-0 font-skl-reading text-lg leading-[1.75] tracking-normal skl-muted lg:text-xl lg:leading-[1.75]">
                {{ __('messages.home.subtitle') }}
            </p>
        </div>

        <div class="mt-20 grid items-start gap-20 lg:mt-28 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
            <section aria-labelledby="home-latest" class="px-0">
                <h2 id="home-latest" class="p-0 px-1 font-skl-titles text-2xl font-bold">
                    <a href="{{ route('blog.index') }}" class="skl-plain hover:text-skl-pink dark:hover:text-skl-yellow">{{ __('messages.home.latest_posts') }}</a>
                </h2>
                @if ($latestPosts->isEmpty())
                    <p class="mt-4 p-0 px-1 text-base skl-muted">{{ __('blog.empty') }}</p>
                @else
                    <ol class="mt-6 list-none space-y-8 p-0 lg:space-y-10">
                        @foreach ($latestPosts as $post)
                            <li>@include('blog.partials.post-card', ['headingLevel' => 3, 'compact' => true, 'card' => true])</li>
                        @endforeach
                    </ol>
                    <p class="mt-8 p-0 px-1 font-skl-titles text-base">
                        <a href="{{ route('blog.index') }}" class="skl-link">{{ __('messages.home.all_posts') }}</a>
                    </p>
                @endif
            </section>

            <section aria-labelledby="home-portfolio" class="skl-glass skl-glass-card px-6 py-7 lg:mt-14 lg:px-8">
                <h2 id="home-portfolio" class="p-0 font-skl-titles text-2xl font-bold">{{ __('messages.nav.portfolio') }}</h2>
                <p class="mt-4 p-0 font-skl-reading text-lg leading-relaxed tracking-normal skl-muted">{{ __('messages.home.portfolio_line') }}</p>
                <a href="{{ route('portfolio') }}"
                    class="mt-6 inline-block rounded-full bg-skl-purple px-6 py-3 font-skl-titles text-base font-bold tracking-normal text-skl-white-true no-underline transition-colors hover:bg-skl-pink focus:text-skl-white-true dark:bg-skl-yellow dark:text-skl-black dark:hover:bg-skl-white-true dark:focus:text-skl-black">
                    {{ __('messages.home.portfolio_link') }}
                </a>
            </section>
        </div>
    </div>
@endsection
