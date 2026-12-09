<?php

namespace Tests\Feature;

use Tests\TestCase;

/** The ecosystem lab (docs/ecosystem.md): the simulation with its calibration panel. */
class LabPageTest extends TestCase
{
    public function test_it_renders_the_lab_level_and_is_not_indexed(): void
    {
        $this->get('/en/lab')
            ->assertOk()
            ->assertSee('data-level="lab"', false)
            ->assertSee('noindex,nofollow', false)
            ->assertSee(__('messages.lab.title', [], 'en'));

        $this->get('/es/lab')->assertOk()->assertSee('Laboratorio del ecosistema');
        $this->withHeader('Accept-Language', 'es-CO,es;q=0.9')->get('/lab')->assertRedirect('/es/lab');
    }
}
