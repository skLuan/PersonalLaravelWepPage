<?php

namespace Tests\Feature;

use Tests\TestCase;

/** The ecosystem lab (docs/ecosystem.md): a local/testing-only calibration page. */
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
    }
}
