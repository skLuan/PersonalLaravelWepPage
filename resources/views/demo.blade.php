{{-- The demo (routes/web.php → demo): home's 3D sea alone, full screen, with
     no navbar, footer or debug (DemoLevel). One screen, no scroll. noindex:
     a page with no text to read. --}}
@extends('layouts.app', ['title' => __('messages.demo.title'), 'description' => __('messages.demo.description'), 'robots' => 'noindex,follow'])
@section('body_class', 'skl-paper overflow-hidden')
@section('bare', true)

@section('content')
    <h1 class="sr-only">{{ __('messages.demo.title') }}</h1>
    <p class="sr-only">{{ __('messages.demo.description') }}</p>
    <x-three-canvas level="demo" />
@endsection
