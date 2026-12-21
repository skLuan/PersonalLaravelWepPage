{{-- Project Cow (docs/project-cow.md): a game on the site's 3D engine, level
     "cow" (resources/js/World/games/cow). The canvas fills the frame
     (docs/adr/0003); in-game feedback is drawn in the scene. The HTML here is
     the menu (docs/adr/0008): start screen, pause menu and pause button,
     driven by games/cow/menu.js. data-mode: loading → intro → paused. --}}
@php
    $otherLocale = collect(config('app.available_locales', ['en']))->first(fn ($locale) => $locale !== app()->getLocale());
    $button = 'rounded-full px-4 py-2 font-skl-titles text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-skl-yellow';
@endphp
@extends('layouts.game', ['title' => __('messages.cow.title'), 'description' => __('messages.cow.intro'), 'robots' => 'noindex,nofollow'])

@section('content')
    <x-three-canvas level="cow" framed />

    <div data-cow-ui class="pointer-events-none absolute inset-0 z-10">
        {{-- Pause: bottom-right, out of the way of the field's centre. Shown while playing. --}}
        <button type="button" data-cow-pause hidden
            aria-label="{{ __('messages.cow.pause') }}" title="{{ __('messages.cow.pause') }} (Esc)"
            class="pointer-events-auto absolute bottom-3 right-3 grid [&[hidden]]:hidden h-12 w-12 place-items-center rounded-full bg-skl-black/70 text-skl-white shadow-lg backdrop-blur transition-colors hover:bg-skl-purple focus:outline-none focus-visible:ring-2 focus-visible:ring-skl-yellow">
            <svg aria-hidden="true" viewBox="0 0 24 24" class="h-5 w-5 fill-current"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
        </button>

        <div data-cow-menu data-mode="loading" role="dialog" aria-modal="true" aria-labelledby="cow-menu-title"
            class="group pointer-events-auto absolute inset-0 flex [&[hidden]]:hidden items-center justify-center bg-skl-black/45 p-3 data-[mode=paused]:bg-skl-black/65">
            <div class="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-skl-black/85 p-5 text-skl-white shadow-2xl backdrop-blur sm:p-6">
                <h1 id="cow-menu-title" class="p-0 font-skl-titles text-3xl font-bold text-skl-yellow">{{ __('messages.cow.title') }}</h1>
                <p class="skl-plain mt-1 text-base group-data-[mode=paused]:hidden">{{ __('messages.cow.tagline') }}</p>
                <p class="skl-plain mt-1 hidden font-skl-titles text-base font-semibold uppercase tracking-widest text-skl-pink group-data-[mode=paused]:block">{{ __('messages.cow.paused') }}</p>

                <dl class="mt-3 hidden grid-cols-2 gap-2 font-skl-titles group-data-[mode=paused]:grid">
                    <div class="rounded-xl bg-skl-white/10 p-3">
                        <dt class="text-xs uppercase tracking-wider text-skl-white/70">{{ __('messages.cow.abducted') }}</dt>
                        <dd data-cow-score="abducted" class="text-2xl font-bold">0</dd>
                    </div>
                    <div class="rounded-xl bg-skl-white/10 p-3">
                        <dt class="text-xs uppercase tracking-wider text-skl-white/70">{{ __('messages.cow.poops') }}</dt>
                        <dd data-cow-score="poops" class="text-2xl font-bold">0</dd>
                    </div>
                </dl>

                <div class="mt-4 flex flex-wrap gap-2">
                    <button type="button" data-cow-action="play" disabled class="{{ $button }} bg-skl-pink text-skl-white hover:bg-skl-yellow hover:text-skl-black disabled:cursor-wait disabled:opacity-60">
                        <span class="hidden group-data-[mode=loading]:inline">{{ __('messages.cow.loading') }}</span>
                        <span class="hidden group-data-[mode=intro]:inline">{{ __('messages.cow.play') }}</span>
                        <span class="hidden group-data-[mode=paused]:inline">{{ __('messages.cow.resume') }}</span>
                    </button>
                    <button type="button" data-cow-action="restart" class="{{ $button }} hidden border border-skl-white/40 hover:border-skl-yellow hover:text-skl-yellow group-data-[mode=paused]:inline-block">
                        {{ __('messages.cow.restart') }}
                    </button>
                    <button type="button" data-cow-action="sound" aria-pressed="true" class="{{ $button }} border border-skl-white/40 hover:border-skl-yellow hover:text-skl-yellow">
                        <span data-cow-sound="on">{{ __('messages.cow.sound_on') }}</span>
                        <span data-cow-sound="off" hidden>{{ __('messages.cow.sound_off') }}</span>
                    </button>
                </div>

                <h2 class="mt-5 p-0 font-skl-titles text-lg font-bold">{{ __('messages.cow.how') }}</h2>
                <ul class="mt-2 space-y-2 text-sm leading-snug">
                    @foreach (['fly', 'beam', 'stealth', 'energy'] as $item)
                        <li class="flex gap-2">
                            <span aria-hidden="true" class="mt-1.5 h-2 w-2 shrink-0 rounded-full {{ $loop->odd ? 'bg-skl-yellow' : 'bg-skl-pink' }}"></span>
                            <span><strong class="font-skl-titles">{{ __("messages.cow.how.$item.title") }}.</strong> {{ __("messages.cow.how.$item") }}</span>
                        </li>
                    @endforeach
                </ul>
                <p class="skl-plain mt-3 text-xs text-skl-white/70">{{ __('messages.cow.keys') }}</p>

                <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-skl-white/15 pt-4 text-sm">
                    <a href="{{ route('home') }}" class="skl-link">← {{ __('messages.cow.home') }}</a>
                    @if ($otherLocale)
                        <a href="{{ route('locale.switch', $otherLocale) }}" hreflang="{{ $otherLocale }}" lang="{{ $otherLocale }}" class="skl-link">{{ __('messages.cow.other_language') }}</a>
                    @endif
                </div>
                <p class="skl-plain mt-3 text-xs text-skl-white/60">{{ __('messages.cow.note') }}</p>
            </div>
        </div>
    </div>
@endsection
