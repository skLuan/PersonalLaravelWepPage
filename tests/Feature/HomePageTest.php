<?php

namespace Tests\Feature;

use App\Models\Post;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class HomePageTest extends TestCase
{
    use RefreshDatabase;

    public function test_home_lists_the_latest_published_posts_of_its_locale(): void
    {
        foreach (range(1, 4) as $i) {
            Post::factory()->create(['title' => "English post $i", 'published_at' => now()->subDays(10 - $i)]);
        }
        Post::factory()->draft()->create(['title' => 'Draft post']);
        Post::factory()->locale('es')->create(['title' => 'Entrada en español']);

        $this->get('/en')->assertOk()
            ->assertSeeInOrder(['English post 4', 'English post 3', 'English post 2'])
            ->assertDontSee('English post 1')
            ->assertDontSee('Draft post')
            ->assertDontSee('Entrada en español')
            ->assertSee(url('/en/blog'), false)
            ->assertSee(url('/en/portfolio'), false);

        $this->get('/es')->assertOk()->assertSee('Entrada en español')->assertDontSee('English post 4');
    }

    public function test_home_loads_the_3d_home_level(): void
    {
        // (@vite prints nothing under withoutVite(), so the 3dMain include itself isn't checked here.)
        $this->get('/en')->assertOk()->assertSee('data-level="home"', false);
    }

    public function test_home_without_posts_says_so(): void
    {
        $this->get('/en')->assertOk()->assertSee(__('blog.empty', [], 'en'));
    }

    public function test_reading_minutes_rounds_up_and_is_at_least_one(): void
    {
        $this->assertSame(1, Post::factory()->make(['body' => '<p>Hola</p>'])->readingMinutes());
        $this->assertSame(2, Post::factory()->make(['body' => '<p>'.str_repeat('palabra ', 231).'</p>'])->readingMinutes());
    }

    public function test_post_page_shows_reading_time_and_progress_bar(): void
    {
        $post = Post::factory()->create(['body' => '<p>'.str_repeat('word ', 500).'</p>']);

        $this->get($post->url())->assertOk()
            ->assertSee('3 min read')
            ->assertSee('class="skl-progress"', false);
    }
}
