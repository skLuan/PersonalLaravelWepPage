<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Page;
use App\Models\Post;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SeoTest extends TestCase
{
    use RefreshDatabase;

    public function test_static_pages_have_description_canonical_and_hreflang(): void
    {
        $html = $this->get('/es/portfolio')->assertOk()->getContent();

        $this->assertStringContainsString('<meta name="description"', $html);
        $this->assertStringContainsString('<link rel="canonical" href="'.route('portfolio', ['locale' => 'es']).'">', $html);
        $this->assertStringContainsString('hreflang="en" href="'.route('portfolio', ['locale' => 'en']).'"', $html);
        $this->assertStringContainsString('hreflang="es"', $html);
    }

    public function test_unprefixed_home_redirects_to_the_localized_url(): void
    {
        $this->get('/')->assertRedirect('/en')->assertHeader('Vary', 'Accept-Language, Cookie');
        $this->get('/en')->assertOk()->assertSee('rel="canonical"', false);
    }

    public function test_robots_txt_lists_the_sitemap(): void
    {
        $this->get('/robots.txt')->assertOk()->assertSee('Sitemap: '.route('sitemap'), false);
    }

    public function test_sitemap_lists_pages_and_published_posts_only(): void
    {
        $published = Post::factory()->create(['locale' => 'en', 'published_at' => now()->subDay()]);
        $draft = Post::factory()->create(['locale' => 'en', 'published_at' => null]);

        $xml = $this->get('/sitemap.xml')->assertOk()->getContent();

        $this->assertStringContainsString(route('home', ['locale' => 'en']), $xml);
        $this->assertStringContainsString($published->url(), $xml);
        $this->assertStringNotContainsString($draft->url(), $xml);
    }

    public function test_search_results_are_noindex(): void
    {
        $this->get('/en/blog/search?s=x')->assertOk()->assertSee('content="noindex,follow"', false);
    }

    public function test_post_page_has_article_tags_and_translation_alternates(): void
    {
        $en = Post::factory()->create(['locale' => 'en', 'published_at' => now()->subDay()]);
        $es = Post::factory()->create([
            'locale' => 'es', 'translation_group' => $en->translation_group, 'published_at' => now()->subDay(),
        ]);

        $html = $this->get($en->url())->assertOk()->getContent();

        $this->assertStringContainsString('<link rel="canonical" href="'.$en->url().'">', $html);
        $this->assertStringContainsString('hreflang="es" href="'.$es->url().'"', $html);
        $this->assertStringContainsString('<meta property="og:type" content="article">', $html);
    }

    public function test_json_ld_graph_is_valid_and_has_page_nodes(): void
    {
        $post = Post::factory()->create(['locale' => 'en', 'published_at' => now()->subDay()]);

        foreach ([['/en', ['WebSite', 'Person', 'WebPage']], [$post->url(), ['WebSite', 'Person', 'BlogPosting', 'BreadcrumbList']]] as [$url, $types]) {
            $html = $this->get($url)->assertOk()->getContent();
            $this->assertSame(1, substr_count($html, 'application/ld+json'));
            preg_match('#<script type="application/ld\+json">(.*?)</script>#s', $html, $m);
            $data = json_decode($m[1], true, flags: JSON_THROW_ON_ERROR);

            $this->assertSame('https://schema.org', $data['@context']);
            $this->assertEqualsCanonicalizing($types, array_column($data['@graph'], '@type'));
        }
    }

    public function test_category_page_uses_seo_overrides_and_noindex(): void
    {
        $category = Category::factory()->create(['locale' => 'en', 'name' => 'Laravel']);
        $category->seo()->create(['title' => 'Custom cat title', 'description' => 'Custom cat description', 'noindex' => true]);

        $html = $this->get($category->url())->assertOk()->getContent();

        $this->assertStringContainsString('Custom cat title', $html);
        $this->assertStringContainsString('Custom cat description', $html);
        $this->assertStringContainsString('content="noindex,follow"', $html);
        $this->assertStringContainsString('CollectionPage', $html);
    }

    public function test_static_page_uses_admin_seo_overrides(): void
    {
        Page::where('key', 'portfolio')->where('locale', 'es')->firstOrFail()
            ->seo()->create(['title' => 'Portafolio custom', 'description' => 'Descripcion custom']);

        $this->get('/es/portfolio')->assertOk()
            ->assertSee('Portafolio custom', false)
            ->assertSee('Descripcion custom', false);
        $this->get('/en/portfolio')->assertOk()->assertDontSee('Portafolio custom', false);
    }

    public function test_static_page_can_be_marked_noindex(): void
    {
        Page::where('key', 'privacy-policy')->where('locale', 'en')->firstOrFail()
            ->seo()->create(['noindex' => true]);

        $this->get('/en/privacy-policy')->assertOk()->assertSee('content="noindex,follow"', false);
    }
}
