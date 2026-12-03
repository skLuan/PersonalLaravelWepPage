<?php

namespace App\View\Components;

use App\Models\Page;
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

    public string $jsonLd;

    public function __construct(
        public ?string $title = null,
        ?string $description = null,
        ?string $canonical = null,
        ?array $alternates = null,
        public ?string $image = null,
        public string $type = 'website',
        public ?string $robots = null,
        ?array $schema = null,
    ) {
        // Admin-managed SEO for repo-managed pages wins over the page's own texts.
        $override = $this->pageSeo();
        $title = $override?->title ?: $title;
        $description = $override?->description ?: $description;
        $canonical = $override?->canonical_url ?: $canonical;
        $this->image = $override?->og_image ?: $image;
        $this->robots = $override?->noindex ? 'noindex,follow' : $robots;
        $this->title = $title;

        $appName = config('app.name', 'Laravel');
        $this->fullTitle = $title ? $title.' · '.$appName : $appName;
        $this->description = $description ?: __('messages.seo.description');

        $base = $this->staticPageName();
        $this->canonicalUrl = $canonical ?? ($base ? route($base, ['locale' => app()->getLocale()]) : null);
        $this->hreflang = $alternates ?? ($base ? $this->staticAlternates($base) : []);
        $this->jsonLd = $this->buildJsonLd($schema);
    }

    public function render(): View
    {
        return view('components.seo');
    }

    private function pageSeo(): ?\App\Models\SeoMeta
    {
        $name = Route::currentRouteName();
        $name = $name ? preg_replace('/\.fallback$/', '', $name) : null;
        if (! in_array($name, Page::KEYS, true)) {
            return null;
        }

        return Page::query()->where('key', $name)->where('locale', app()->getLocale())->first()?->seo;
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

    /** One @graph per page: WebSite + Person + the page's own nodes. */
    private function buildJsonLd(?array $schema): string
    {
        $root = rtrim(url('/'), '/');
        $author = config('site.author', []);

        $person = array_filter([
            '@type' => 'Person',
            '@id' => $root.'/#person',
            'name' => $author['name'] ?? config('app.name'),
            'url' => $root,
            'sameAs' => $author['same_as'] ?? [],
        ]);

        $website = [
            '@type' => 'WebSite',
            '@id' => $root.'/#website',
            'name' => config('app.name'),
            'url' => $root,
            'inLanguage' => app()->getLocale(),
            'publisher' => ['@id' => $root.'/#person'],
        ];

        $page = $schema ?? [array_filter([
            '@type' => 'WebPage',
            'name' => $this->title ?: config('app.name'),
            'description' => $this->description,
            'url' => $this->canonicalUrl,
            'inLanguage' => app()->getLocale(),
            'isPartOf' => ['@id' => $root.'/#website'],
        ])];

        return json_encode(
            ['@context' => 'https://schema.org', '@graph' => [$website, $person, ...$page]],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP,
        );
    }
}
