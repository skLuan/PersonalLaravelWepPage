@extends('layouts.app')
@section('body_class', 'skl-paper')
@section('full_bleed', true)

@section('content')
    <x-three-canvas />
    <div class="relative z-10 mx-auto max-w-[1120px] px-5 pb-24 pt-12 sm:px-8 lg:pt-24">
        <section aria-labelledby="home-title" class="px-0">
            <h1 id="home-title" class="p-0 font-skl-titles not-italic">
                <span class="block text-2xl font-medium tracking-normal lg:text-3xl">{{ __('messages.home.first_name') }}</span>
                <span class="block text-[clamp(3.25rem,17vw,9.5rem)] font-bold leading-[0.9] tracking-[-0.03em]">{{ __('messages.home.second_name') . ' ' . __('messages.home.last_name') }}</span>
            </h1>
            <p class="mt-10 max-w-[30ch] p-0 font-skl-reading text-[1.625rem] italic leading-snug tracking-normal lg:mt-14 lg:text-[2.125rem]">
                {{ __('messages.home.description') }}
            </p>
            <p class="mt-6 max-w-[58ch] p-0 font-skl-reading text-lg leading-[1.75] tracking-normal skl-muted lg:text-xl lg:leading-[1.75]">
                {{ __('messages.home.subtitle') }}
            </p>
        </section>

        <div class="mt-16 grid gap-14 border-t skl-rule pt-10 lg:mt-24 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-20">
            <section aria-labelledby="home-latest" class="px-0">
                <h2 id="home-latest" class="p-0 font-skl-titles text-2xl font-bold">
                    <a href="{{ route('blog.index') }}" class="skl-plain hover:text-skl-pink dark:hover:text-skl-yellow">{{ __('messages.home.latest_posts') }}</a>
                </h2>
                @if ($latestPosts->isEmpty())
                    <p class="mt-4 p-0 text-base skl-muted">{{ __('blog.empty') }}</p>
                @else
                    <ol class="mt-2 list-none p-0">
                        @foreach ($latestPosts as $post)
                            <li>@include('blog.partials.post-card', ['headingLevel' => 3, 'compact' => true])</li>
                        @endforeach
                    </ol>
                    <p class="mt-6 p-0 font-skl-titles text-base">
                        <a href="{{ route('blog.index') }}" class="skl-link">{{ __('messages.home.all_posts') }}</a>
                    </p>
                @endif
            </section>

            <section aria-labelledby="home-portfolio" class="px-0">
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
