@php
    $title = __('privacy.title');
    $email = config('site.email');
    $mail = '<a class="p-0" href="mailto:'.e($email).'">'.e($email).'</a>';
    $external = fn (string $url, string $text) => '<a class="p-0" href="'.e($url).'" rel="noopener" target="_blank">'.e($text).'</a>';
@endphp
@extends('layouts.app', ['title' => $title])

{{-- Text in resources/lang/{en,es}/privacy.php. The links are built here and
     passed into the sentences, so {!! !!} only prints our own strings. --}}
@section('content')
    {{-- [overflow-wrap:anywhere]: the long URLs below made the page wider than a phone --}}
    <section aria-labelledby="privacy-heading" class="m-2 mx-4 lg:w-8/12 lg:mx-auto [overflow-wrap:anywhere]">
        <h1 id="privacy-heading">{{ $title }}</h1>
        <p><time datetime="2026-12-19">{{ __('privacy.updated', ['date' => __('privacy.updated_date')]) }}</time></p>

        <article>
            <h2 id="intro">{{ __('privacy.intro.heading') }}</h2>
            <p>{!! __('privacy.intro.body', ['site' => '<a class="p-0" href="'.e(url('/')).'">'.e(url('/')).'</a>']) !!}</p>
        </article>

        <article>
            <h2 id="info-collected">{{ __('privacy.collected.heading') }}</h2>
            <p>{{ __('privacy.collected.lead') }}</p>
            <ul>
                <li>{{ __('privacy.collected.behavior') }}</li>
                <li>{{ __('privacy.collected.device') }}</li>
                <li>{{ __('privacy.collected.interaction') }}</li>
            </ul>
            <p>{{ __('privacy.collected.no_forms') }}</p>
        </article>

        <article>
            <h2 id="info-use">{{ __('privacy.use.heading') }}</h2>
            <p>{{ __('privacy.use.lead') }}</p>
            <ul>
                <li>{{ __('privacy.use.improve') }}</li>
                <li>{{ __('privacy.use.optimize') }}</li>
                <li>{{ __('privacy.use.experiment') }}</li>
            </ul>
            <p>{{ __('privacy.use.no_ads') }}</p>
        </article>

        <article>
            <h2 id="cookies">{{ __('privacy.cookies.heading') }}</h2>
            <p>{{ __('privacy.cookies.body') }}</p>
        </article>

        {{-- La Fosa's localStorage (resources/js/fosa/progress.js); the HUD links here. --}}
        <article>
            <h2 id="fosa">{{ __('privacy.device.heading') }}</h2>
            <p>{{ __('privacy.device.lead') }}</p>
            <ul>
                <li>{{ __('privacy.device.read') }}</li>
                <li>{{ __('privacy.device.school') }}</li>
                <li>{{ __('privacy.device.visits') }}</li>
                <li>{{ __('privacy.device.sound') }}</li>
                <li>{{ __('privacy.device.subscribed') }}</li>
            </ul>
            <p>{{ __('privacy.device.not_sent') }}</p>
            <p>{{ __('privacy.device.reset') }}</p>
            <p>{{ __('privacy.device.other') }}</p>
        </article>

        <article>
            <h2 id="third-party">{{ __('privacy.third.heading') }}</h2>
            <p>{{ __('privacy.third.body') }}</p>

            <h3 id="clarity">{{ __('privacy.clarity.heading') }}</h3>
            <p>{!! __('privacy.clarity.body', ['link' => $external('https://privacy.microsoft.com/en-us/privacystatement', __('privacy.clarity.link'))]) !!}</p>

            <h3 id="analytics">{{ __('privacy.analytics.heading') }}</h3>
            <p>{!! __('privacy.analytics.body', [
                'policy' => $external('https://policies.google.com/privacy', 'https://policies.google.com/privacy'),
                'optout' => $external('https://tools.google.com/dlpage/gaoptout', 'https://tools.google.com/dlpage/gaoptout'),
            ]) !!}</p>
        </article>

        <article>
            <h2 id="sharing">{{ __('privacy.sharing.heading') }}</h2>
            <p>{{ __('privacy.sharing.body') }}</p>
        </article>

        <article>
            <h2 id="rights">{{ __('privacy.rights.heading') }}</h2>
            <p>{!! __('privacy.rights.lead', ['email' => $mail]) !!}</p>
            <ul>
                <li>{{ __('privacy.rights.analytics') }}</li>
                <li>{{ __('privacy.rights.clarity') }}</li>
                <li>{{ __('privacy.rights.fosa') }}</li>
            </ul>
        </article>

        <article>
            <h2 id="security">{{ __('privacy.security.heading') }}</h2>
            <p>{{ __('privacy.security.body') }}</p>
        </article>

        <article>
            <h2 id="changes">{{ __('privacy.changes.heading') }}</h2>
            <p>{{ __('privacy.changes.body') }}</p>
        </article>

        <article>
            <h2 id="contact">{{ __('privacy.contact.heading') }}</h2>
            <p>{!! __('privacy.contact.body', ['email' => $mail]) !!}</p>
        </article>
    </section>
@endsection
