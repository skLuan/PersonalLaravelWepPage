{{-- Collapsible search used in the blog navbars. The closed input is `invisible`, so it leaves the tab order. --}}
@php($isOpen = filled(request('s')))
<form data-blog-search role="search" method="GET" action="{{ route('blog.search') }}" class="{{ $formClass }}">
    <label for="{{ $id }}" class="sr-only">{{ __('blog.search.label') }}</label>
    <input id="{{ $id }}" data-blog-search-input data-open="{{ $openClass }}" data-closed="{{ $closedClass }}"
        type="search" name="s" value="{{ request('s') }}" placeholder="{{ __('blog.search.placeholder') }}"
        class="{{ $isOpen ? $openClass : $closedClass }} {{ $inputClass }}">
    <button data-blog-search-toggle type="button" aria-controls="{{ $id }}"
        aria-expanded="{{ $isOpen ? 'true' : 'false' }}" class="{{ $buttonClass }}">
        <iconify-icon class="m-auto" icon="tabler:search" width="{{ $iconSize }}" height="{{ $iconSize }}" aria-hidden="true"></iconify-icon>
        <span class="sr-only">{{ __('blog.search.label') }}</span>
    </button>
</form>
