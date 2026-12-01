<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class NavigationTest extends TestCase
{
    use RefreshDatabase;

    public static function pages(): array
    {
        return [
            'home es' => ['/es', 'es', 'en'],
            'portfolio en' => ['/en/portfolio', 'en', 'es'],
            'blog es' => ['/es/blog', 'es', 'en'],
        ];
    }

    #[DataProvider('pages')]
    public function test_mobile_menu_has_the_language_switcher(string $url, string $current, string $other): void
    {
        $html = $this->get($url)->assertOk()->getContent();

        // Isolate the mobile menu, so the desktop dropdown doesn't satisfy the test.
        $this->assertSame(1, preg_match('#<div id="mobile-menu".*?</nav>#s', $html, $menu));
        $menu = $menu[0];

        $this->assertStringContainsString('data-language-switcher="inline"', $menu);
        $this->assertMatchesRegularExpression('#aria-current="true" lang="' . $current . '"#', $menu);
        $this->assertStringContainsString('href="' . route('locale.switch', $other) . '"', $menu);
    }

    public function test_desktop_dropdown_is_rendered_once(): void
    {
        // The dropdown uses fixed ids; a second copy would break its script.
        $html = $this->get('/es')->getContent();
        $this->assertSame(1, substr_count($html, 'id="language-dropdown-btn"'));
    }
}
