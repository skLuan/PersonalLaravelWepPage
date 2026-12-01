{{-- $items: list of ['label' => string, 'url' => ?string]. The last item is the current page. --}}
<nav aria-label="{{ __('blog.breadcrumb') }}" class="{{ $class ?? 'mb-4 text-sm' }}">
    <ol class="flex flex-wrap items-center gap-1">
        @foreach ($items as $item)
            <li class="flex items-center gap-1">
                @if (! $loop->first)
                    <span aria-hidden="true">/</span>
                @endif
                @if (! $loop->last && ! empty($item['url']))
                    <a href="{{ $item['url'] }}" class="text-skl-yellow">{{ $item['label'] }}</a>
                @else
                    <span aria-current="page">{{ $item['label'] }}</span>
                @endif
            </li>
        @endforeach
    </ol>
</nav>
