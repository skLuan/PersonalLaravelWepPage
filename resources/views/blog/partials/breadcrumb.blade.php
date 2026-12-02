{{-- $items: list of ['label' => string, 'url' => ?string]. The last item is the current page. --}}
<nav aria-label="{{ __('blog.breadcrumb') }}" class="{{ $class ?? 'mb-4' }} font-skl-titles text-sm skl-muted">
    <ol class="flex flex-wrap items-center gap-x-2 gap-y-1">
        @foreach ($items as $item)
            <li class="flex items-center gap-x-2 min-w-0">
                @if (! $loop->first)
                    <span aria-hidden="true">/</span>
                @endif
                @if (! $loop->last && ! empty($item['url']))
                    <a href="{{ $item['url'] }}" class="skl-plain underline-offset-4 hover:underline hover:text-skl-pink dark:hover:text-skl-yellow">{{ $item['label'] }}</a>
                @else
                    <span aria-current="page" class="truncate">{{ $item['label'] }}</span>
                @endif
            </li>
        @endforeach
    </ol>
</nav>
