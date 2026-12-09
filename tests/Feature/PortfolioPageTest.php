<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\Skill;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The "Ping" portfolio page (docs/DESIGN.md). */
class PortfolioPageTest extends TestCase
{
    use RefreshDatabase;

    private function project(string $title, array $skills, string $created): Project
    {
        $project = Project::create([
            'title' => $title,
            'short_description' => "About $title",
            'image_path' => "https://example.test/$title.png",
            'site_url' => 'https://'.strtolower($title).'.example/',
            'body' => '',
        ]);
        $project->forceFill(['created_at' => $created])->save();
        $project->skills()->attach($skills);

        return $project;
    }

    public function test_it_lists_projects_newest_first_with_domain_and_skills(): void
    {
        $wp = Skill::create(['name' => 'Wordpress']);
        $front = Skill::create(['name' => 'Frontend']);
        Skill::create(['name' => 'Unused']);
        $this->project('Older', [$front->id], '2025-01-01');
        $this->project('Newer', [$wp->id, $front->id], '2026-01-01');

        $html = $this->get('/en/portfolio')->assertOk()
            ->assertSeeInOrder(['Newer', 'Older'])
            ->assertSee('newer.example', false)
            ->assertSee('href="https://newer.example/" target="_blank" rel="noopener"', false)
            ->assertSee('data-skills="'.$wp->id.' '.$front->id.'"', false)
            ->getContent();

        // The filter offers only skills that have projects, with their counts.
        $this->assertStringContainsString('data-filter="'.$front->id.'"', $html);
        $this->assertStringNotContainsString('Unused', $html);
        $this->assertSame(1, substr_count($html, '<h1'));
    }

    public function test_it_loads_the_portfolio_level_and_marks_the_depth_bands(): void
    {
        $html = $this->get('/es/portfolio')->assertOk()
            ->assertSee('data-level="portfolio"', false)
            ->assertSee(__('portfolio.hero.title', [], 'es'))
            ->assertSee(config('site.email'))
            ->getContent();

        foreach (['0', '0.5', '1'] as $depth) {
            $this->assertStringContainsString('data-depth="'.$depth.'"', $html);
        }
        $this->assertStringContainsString(__('portfolio.projects.no_projects', [], 'es'), $html);
    }
}
