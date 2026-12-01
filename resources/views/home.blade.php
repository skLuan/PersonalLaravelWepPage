@extends('layouts.app')
@section('content')
    <x-three-canvas />
    <section aria-labelledby="home-title" class="m-2 mx-4 lg:w-10/12 lg:mx-auto min-h-[100dvh] lg:min-h-[unset] flex flex-col relative z-10">
        <h1 id="home-title" class="p-2 py-2 mt-8 flex flex-col justify-end text-right font-normal text-base lg:text-base">
            <span class="text-3xl font-skl-nunito w-fit shadow-md shadow-skl-grey py-1 px-4 bg-skl-black-50">{{ __('messages.home.first_name') }}</span>
            <span class="text-3xl font-bold pt-0 pb-2 w-fit bg-skl-black-50 shadow-lg rounded shadow-skl-purple p-1">{{ __('messages.home.second_name') . ' ' . __('messages.home.last_name') }}</span>
        </h1>
        <div class="order-2 lg:order-3 mt-auto lg:mt-6 lg:w-8/12 bg-skl-black-90 text-skl-white rounded-sm shadow-sm shadow-skl-grey p-2">
            <h2 class="text-2xl py-0">{{ __('messages.home.description') }}</h2>
            <p>{{ __('messages.home.subtitle') }}</p>
        </div>
        <nav aria-label="{{ __('messages.a11y.sections') }}" class="order-3 lg:order-2 my-auto lg:my-24 lg:w-1/2">
            <ul class="flex flex-col lg:flex-row justify-center lg:justify-evenly items-center gap-10 lg:gap-0">
                <li class="flex">
                    <a class="text-center p-4 !min-w-40 bg-skl-black-90 border-2 border-y-transparent border-x-skl-yellow rounded-full px-8 text-skl-yellow no-underline font-skl-titles text-xl font-extrabold"
                        href="{{ url('/blog') }}">{{ __('messages.nav.blog') }}</a>
                </li>
                <li class="flex">
                    <a class="text-center p-4 !min-w-40 bg-skl-yellow rounded-full px-8 text-skl-grey no-underline font-skl-titles text-xl font-extrabold"
                        href="{{ url('/portfolio') }}">{{ __('messages.nav.portfolio') }}</a>
                </li>
            </ul>
        </nav>
    </section>
@endsection
{{-- Notion section --}}
{{-- <article class="p-4 rounded-sm bg-gray-950 bg-opacity-90">            
            <div>
                <h2 class="text-white">
                    {{ $title }}
                </h2>
                <div>
                    @foreach ($notionInfo as $block)
                        @php
                            if ($block->getType() === 'divider') {
                                continue;
                            }
                        @endphp

                        @switch($block->getType())
                            @case('heading_2')
                                <h3 class=""> {{ $block->asText() }} </h3>
                            @break

                            @case('paragraph')
                                <p class="p-2 text-white"> {{ $block->asText() }} </p>
                            @break

                            @default
                                <p class="text-white"> {{ $block->asText() }} </p>
                            @break
                        @endswitch
                    @endforeach
                </div>
            </div>
        </article> --}}
