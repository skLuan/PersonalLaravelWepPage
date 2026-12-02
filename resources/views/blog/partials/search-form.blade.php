<form role="search" method="GET" action="{{ route('blog.search') }}" class="mt-8 flex max-w-lg items-center gap-2">
    <label for="blog-search" class="sr-only">{{ __('blog.search.label') }}</label>
    <input id="blog-search" type="search" name="s" value="{{ $term ?? '' }}" placeholder="{{ __('blog.search.placeholder') }}"
        class="w-full rounded-full border border-skl-black/20 bg-skl-white-true px-4 py-2 font-skl-reading text-base text-skl-black focus:border-skl-purple focus:ring-skl-purple dark:border-skl-white/20 dark:bg-skl-black dark:text-skl-white dark:focus:border-skl-yellow dark:focus:ring-skl-yellow">
    <button type="submit" class="shrink-0 rounded-full bg-skl-purple px-5 py-2 font-skl-titles text-base font-bold text-skl-white-true transition-colors hover:bg-skl-pink dark:bg-skl-yellow dark:text-skl-black dark:hover:bg-skl-white-true">{{ __('blog.search.submit') }}</button>
</form>
