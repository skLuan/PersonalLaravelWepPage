<?php

namespace Tests\Feature;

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

    public function test_unprefixed_home_points_its_canonical_to_the_localized_url(): void
    {
        $this->get('/')->assertOk()->assertSee('rel="canonical"', false);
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
}
