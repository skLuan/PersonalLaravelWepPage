<?php

namespace Tests\Feature;

use Tests\TestCase;

/** The demo (docs/ecosystem.md): home's 3D sea alone, with no navbar, footer or debug. */
class DemoPageTest extends TestCase
{
    public function test_it_renders_only_the_demo_level(): void
    {
        $this->get('/en/demo')
            ->assertOk()
            ->assertSee('data-level="demo"', false) // (@vite prints nothing under withoutVite(); the layout includes 3dMain for `demo`)
            ->assertSee('noindex,follow', false)
            ->assertSee(__('messages.demo.description', [], 'en'))
            ->assertDontSee('<nav', false)
            ->assertDontSee('<footer', false)
            ->assertDontSee('data-fosa-hud', false)
            ->assertDontSee(__('messages.a11y.skip_to_content', [], 'en'));

        $this->get('/es/demo')->assertOk()->assertSee(__('messages.demo.description', [], 'es'));
        $this->withHeader('Accept-Language', 'es-CO,es;q=0.9')->get('/demo')->assertRedirect('/es/demo');
    }

    public function test_other_pages_keep_their_navbar_and_footer(): void
    {
        $this->get('/en/lab')->assertOk()->assertSee('<nav', false)->assertSee('<footer', false);
    }
}
