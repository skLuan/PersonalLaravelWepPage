{{-- Ecosystem lab (public, noindex; see routes/web.php): the simulation with a
     calibration panel and music mode. Tall on purpose: scrolling moves the camera down the
     sources laid out in LabLevel. --}}
@extends('layouts.app', ['title' => __('messages.lab.title'), 'robots' => 'noindex,nofollow'])
@section('body_class', 'skl-paper')
@section('full_bleed', true)

@section('content')
    <x-three-canvas level="lab" />

    <section class="relative z-10 mx-auto max-w-[1120px] px-5 pt-10 sm:px-8">
        <h1 class="p-0 font-skl-titles text-3xl font-bold">{{ __('messages.lab.title') }}</h1>
        <p class="mt-3 max-w-[48ch] p-0 font-skl-reading text-lg">{{ __('messages.lab.hint') }}</p>
        <p class="mt-3 max-w-[48ch] p-0 font-skl-reading text-lg">{{ __('messages.lab.music') }}</p>
    </section>
    <div class="h-[400vh]" aria-hidden="true"></div>
@endsection
