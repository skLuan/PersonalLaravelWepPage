<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * La Fosa's hooks in the pages (docs/ecosystem.md; the behaviour is tested in
 * tests/js/unit/fosa*.test.js against the same data-* attributes).
 */
class FosaTest extends TestCase
{
    use RefreshDatabase;

    public static function pages(): array
    {
        return [
            'home en' => ['/en', 'en'],
            'blog es' => ['/es/blog', 'es'],
            'portfolio en' => ['/en/portfolio', 'en'],
            'privacy es' => ['/es/privacy-policy', 'es'],
        ];
    }

    #[DataProvider('pages')]
    public function test_every_page_has_the_hud_in_the_header_and_the_mobile_menu(string $url, string $locale): void
    {
        $html = $this->get($url)->assertOk()->getContent();

        // Desktop header: a button with its panel, hidden until resources/js/fosa/hud.js runs.
        $this->assertMatchesRegularExpression('#data-fosa-hud="bar" hidden>\s*<button type="button" class="skl-fosa-toggle" aria-expanded="false" aria-controls="fosa-hud-bar-panel" data-fosa-toggle>#', $html);
        $this->assertStringContainsString('id="fosa-hud-bar-panel"', $html);

        // Mobile menu: a collapsible section inside the menu sheet.
        $menu = substr($html, strpos($html, 'id="mobile-menu"'));
        $this->assertStringContainsString('<details class="skl-fosa skl-fosa-menu" data-fosa-hud="menu" hidden>', $menu);

        foreach (['alive', 'max', 'generation', 'read', 'light', 'fed'] as $stat) {
            $this->assertSame(2, substr_count($html, 'data-fosa-stat="'.$stat.'"'), $stat);
        }
        $this->assertStringContainsString(e(__('fosa.hud.reset', [], $locale)), $html);
        $this->assertStringContainsString('data-text="'.e(__('fosa.hud.reset_done', [], $locale)).'"', $html);
        $this->assertStringContainsString('href="'.url("/$locale/privacy-policy").'#fosa"', $html);
    }

    public function test_a_published_post_tells_the_reading_tracker_its_group_and_length(): void
    {
        $post = Post::factory()->create(['slug' => 'counted', 'body' => '<p>One two three <strong>four</strong> five.</p>']);

        $this->assertSame(5, $post->wordCount());
        $this->get('/en/blog/counted')->assertOk()
            ->assertSee('data-fosa-post="'.$post->translation_group.'" data-words="5"', false)
            ->assertSee('<div data-fosa-end aria-hidden="true"></div>', false)
            ->assertSee('data-text="'.e(__('fosa.read.counted')).'"', false);
    }

    public function test_a_draft_preview_counts_for_nothing(): void
    {
        Post::factory()->draft()->create(['slug' => 'secret']);

        $this->actingAs(User::factory()->admin()->create())
            ->get('/en/blog/secret')->assertOk()
            ->assertDontSee('data-fosa-post', false);
    }

    public function test_word_count_ignores_markup_and_counts_spanish_words_whole(): void
    {
        $post = new Post(['body' => '<p>El calamar comió <em>plancton</em> años después, ¿sí?</p><p>Ñandú.</p>']);

        $this->assertSame(8, $post->wordCount()); // "</p><p>" doesn't glue "sí" and "Ñandú"
        $this->assertSame(1, $post->readingMinutes());
    }

    public function test_portfolio_links_carry_the_project_slug(): void
    {
        $project = Project::create([
            'title' => 'Reef Lamp',
            'short_description' => 'A lamp',
            'image_path' => 'https://example.test/reef.png',
            'site_url' => 'https://reef.example/',
            'body' => '',
        ]);

        $this->get('/en/portfolio')->assertOk()
            ->assertSee('class="skl-project-link" data-fosa-project="'.$project->slug.'"', false);
    }

    public function test_the_privacy_policy_is_translated_and_explains_la_fosa(): void
    {
        $en = $this->get('/en/privacy-policy')->assertOk()
            ->assertSee('<h1 id="privacy-heading">Privacy Policy</h1>', false)
            ->assertSee('<h2 id="fosa">', false)
            ->assertSee('(under the key &quot;fosa&quot;)', false)
            ->assertSee('href="mailto:'.config('site.email').'"', false)
            ->assertSee('href="https://tools.google.com/dlpage/gaoptout"', false)
            ->getContent();

        $es = $this->get('/es/privacy-policy')->assertOk()
            ->assertSee('<h1 id="privacy-heading">Política de privacidad</h1>', false)
            ->assertSee('<h2 id="fosa">Guardado en tu dispositivo: La Fosa</h2>', false)
            ->assertSee('Microsoft Clarity')
            ->getContent();

        // Every placeholder was filled in both languages.
        foreach ([$en, $es] as $html) {
            $this->assertDoesNotMatchRegularExpression('#:(site|email|link|policy|optout|date)\b#', strip_tags($html));
        }
        // The same sections, in the same order, in both.
        preg_match_all('#<h[23] id="([a-z-]+)"#', $en, $enIds);
        preg_match_all('#<h[23] id="([a-z-]+)"#', $es, $esIds);
        $this->assertSame($enIds[1], $esIds[1]);
        $this->assertContains('fosa', $enIds[1]);
    }
}
