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
    public function test_mobile_header_has_theme_toggle_and_language_switcher(string $url, string $current, string $other): void
    {
        $html = $this->get($url)->assertOk()->getContent();

        // Isolate the mobile header (it ends before <main>), so the desktop
        // navbar doesn't satisfy the test.
        $start = strpos($html, 'id="mobile-header"');
        $this->assertNotFalse($start, 'mobile header missing');
        $header = substr($html, $start, strpos($html, '<main', $start) - $start);

        $this->assertStringContainsString('data-theme-toggle', $header);
        $this->assertStringContainsString('data-language-switcher="inline"', $header);
        $this->assertMatchesRegularExpression('#aria-current="true" lang="' . $current . '"#', $header);
        $this->assertStringContainsString('href="' . route('locale.switch', $other) . '"', $header);
    }

    #[DataProvider('pages')]
    public function test_mobile_header_has_a_labelled_menu_button_for_the_menu(string $url, string $current): void
    {
        $html = $this->get($url)->assertOk()->getContent();
        $start = strpos($html, 'id="mobile-header"');
        $header = substr($html, $start, strpos($html, '<main', $start) - $start);

        // The button says "Menu" in words (not only an icon) and controls the menu sheet.
        $this->assertMatchesRegularExpression(
            '#<button id="burger-menu-btn"[^>]*aria-controls="mobile-menu"[^>]*aria-expanded="false">.*?'.preg_quote(__('messages.nav.menu', [], $current), '#').'</span>#s',
            $header
        );
        $this->assertStringContainsString('id="mobile-menu"', $header);
    }

    public function test_the_burger_menu_no_longer_holds_them(): void
    {
        $html = $this->get('/es')->getContent();
        $start = strpos($html, 'id="mobile-menu"');
        $menu = substr($html, $start, strpos($html, '</nav>', $start) - $start);

        $this->assertStringNotContainsString('data-theme-toggle', $menu);
        $this->assertStringNotContainsString('data-language-switcher', $menu);
    }

    public function test_desktop_dropdown_is_rendered_once(): void
    {
        // The dropdown uses fixed ids; a second copy would break its script.
        $html = $this->get('/es')->getContent();
        $this->assertSame(1, substr_count($html, 'id="language-dropdown-btn"'));
    }
}
