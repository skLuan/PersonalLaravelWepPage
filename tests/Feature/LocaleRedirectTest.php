<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * URLs without a locale go to the same page in the visitor's language: the
 * switcher's choice (cookie) if any, otherwise the browser's (Accept-Language).
 */
class LocaleRedirectTest extends TestCase
{
    public function test_unprefixed_pages_use_the_browser_language(): void
    {
        $spanish = ['Accept-Language' => 'es-CO,es;q=0.9,en;q=0.8'];

        $this->withHeaders($spanish)->get('/')->assertStatus(302)->assertRedirect('/es');
        $this->withHeaders($spanish)->get('/portfolio')->assertRedirect('/es/portfolio');
        $this->withHeaders($spanish)->get('/privacy-policy')->assertRedirect('/es/privacy-policy');
        $this->withHeaders($spanish)->get('/lab?seed=3')->assertRedirect('/es/lab?seed=3');
        $this->withHeaders(['Accept-Language' => 'fr-FR'])->get('/lab')->assertRedirect('/en/lab');
        $this->get('/lab')->assertRedirect('/en/lab');
    }

    public function test_the_switcher_choice_wins_over_the_browser(): void
    {
        $this->from('/en/lab')->get('/locale/es')
            ->assertRedirect('/es/lab')
            ->assertCookie('locale', 'es');

        $this->withCookie('locale', 'es')
            ->withHeader('Accept-Language', 'en-US')
            ->get('/portfolio')
            ->assertRedirect('/es/portfolio');
    }

    public function test_visiting_a_localized_url_is_not_a_choice(): void
    {
        $this->get('/es/lab')->assertOk();
        $this->withHeader('Accept-Language', 'en-US')->get('/lab')->assertRedirect('/en/lab');
    }

    public function test_unknown_pages_still_404(): void
    {
        $this->get('/nope')->assertNotFound();
        $this->get('/es/nope')->assertNotFound();
        $this->post('/lab')->assertStatus(404);
    }
}
