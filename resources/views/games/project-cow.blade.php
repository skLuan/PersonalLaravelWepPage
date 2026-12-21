{{-- Project Cow (docs/project-cow.md): a game on the site's 3D engine, level
     "cow" (resources/js/World/games/cow). Only the canvas and the level
     (docs/adr/0003): feedback is drawn in the scene; the text below is for
     screen readers. HTML UI will go in a [data-cow-ui] overlay. --}}
@extends('layouts.game', ['title' => __('messages.cow.title'), 'description' => __('messages.cow.intro'), 'robots' => 'noindex,nofollow'])

@section('content')
    <x-three-canvas level="cow" framed />

    <div class="sr-only">
        <h1>{{ __('messages.cow.title') }}</h1>
        <p>{{ __('messages.cow.intro') }}</p>
        <h2>{{ __('messages.cow.controls_label') }}</h2>
        <p>{{ __('messages.cow.controls') }}</p>
        <p>{{ __('messages.cow.feedback') }}</p>
        <p>{{ __('messages.cow.start') }}</p>
    </div>
@endsection
