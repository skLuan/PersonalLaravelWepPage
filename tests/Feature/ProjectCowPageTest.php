<?php

namespace Tests\Feature;

use Tests\TestCase;

/** Project Cow (docs/project-cow.md): a game on the 3D engine in a full-viewport frame. */
class ProjectCowPageTest extends TestCase
{
    public function test_it_renders_the_cow_game_in_both_languages(): void
    {
        $this->get('/en/project-cow')
            ->assertOk()
            ->assertSee('data-level="cow"', false)
            ->assertSee('noindex,nofollow', false)
            ->assertSee(__('messages.cow.how.beam', [], 'en'));

        $this->get('/es/project-cow')->assertOk()->assertSee('Cómo jugar')->assertSee('Volver al sitio');
        $this->withHeader('Accept-Language', 'es-CO,es;q=0.9')->get('/project-cow')->assertRedirect('/es/project-cow');
    }

    public function test_it_is_only_the_canvas_in_a_full_viewport_frame(): void
    {
        $this->get('/en/project-cow')
            ->assertOk()
            ->assertSee('h-[100dvh] overflow-hidden', false)
            ->assertSee('touch-none select-none', false)
            ->assertDontSee('<nav', false)
            ->assertDontSee('<footer', false);
    }

    public function test_it_has_a_start_and_pause_menu_with_a_way_home(): void
    {
        $this->get('/es/project-cow')
            ->assertOk()
            ->assertSee('data-cow-menu data-mode="loading"', false)
            ->assertSee('data-cow-pause hidden', false)
            ->assertSee('data-cow-action="play" disabled', false)
            ->assertSee('data-cow-action="restart"', false)
            ->assertSee('data-cow-action="sound"', false)
            ->assertSee('href="'.route('home', ['locale' => 'es']).'"', false)
            ->assertSee('href="'.route('locale.switch', 'en').'"', false);
    }

    public function test_cow_is_a_short_link_to_the_game(): void
    {
        $this->withHeader('Accept-Language', 'es-CO,es;q=0.9')->get('/cow')->assertRedirect('/es/project-cow');
        $this->withHeader('Accept-Language', 'en-US')->get('/cow')->assertRedirect('/en/project-cow');
        $this->get('/en/cow')->assertRedirect('/en/project-cow');
        $this->get('/es/cow')->assertRedirect('/es/project-cow');
    }
}
