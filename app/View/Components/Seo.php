<?php

namespace App\View\Components;

use Illuminate\Support\Facades\Route;
use Illuminate\View\Component;
use Illuminate\View\View;

/**
 * <head> SEO tags: title, description, canonical, hreflang, Open Graph, robots.
 * Pages may override anything through the layout's @extends() data.
 */
class Seo extends Component
{
    /** Pages that exist in every locale, by route name. */
    private const STATIC_PAGES = ['home', 'portfolio', 'privacy-policy'];

    public string $fullTitle;

    public string $description;

    public ?string $canonicalUrl;

    /** @var array<string, string> locale => url */
    public array $hreflang;

    public function __construct(
        public ?string $title = null,
        ?string $description = null,
        ?string $canonical = null,
        ?array $alternates = null,
        public ?string $image = null,
        public string $type = 'website',
        public ?string $robots = null,
    ) {
        $appName = config('app.name', 'Laravel');
        $this->fullTitle = $title ? $title.' · '.$appName : $appName;
        $this->description = $description ?: __('messages.seo.description');

        $base = $this->staticPageName();
        $this->canonicalUrl = $canonical ?? ($base ? route($base, ['locale' => app()->getLocale()]) : null);
        $this->hreflang = $alternates ?? ($base ? $this->staticAlternates($base) : []);
    }

    public function render(): View
    {
        return view('components.seo');
    }

    private function staticPageName(): ?string
    {
        $name = Route::currentRouteName();
        $name = $name ? preg_replace('/\.fallback$/', '', $name) : null;

        return in_array($name, self::STATIC_PAGES, true) ? $name : null;
    }

    /** @return array<string, string> */
    private function staticAlternates(string $name): array
    {
        $urls = [];
        foreach (config('app.available_locales', []) as $locale) {
            $urls[$locale] = route($name, ['locale' => $locale]);
        }

        return $urls;
    }
}
