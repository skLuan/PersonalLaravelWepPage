<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Page;
use App\Models\Post;
use Illuminate\Http\Response;

/** robots.txt and sitemap.xml, generated so they always use the right host. */
class SeoController extends Controller
{
    public function robots(): Response
    {
        $body = "User-agent: *\nDisallow: /admin\nDisallow: /login\n\nSitemap: ".route('sitemap')."\n";

        return response($body, 200, ['Content-Type' => 'text/plain; charset=UTF-8']);
    }

    public function sitemap(): Response
    {
        $locales = config('app.available_locales', []);
        $entries = [];

        // Pages that exist in every locale.
        $hidden = Page::query()->whereHas('seo', fn ($q) => $q->where('noindex', true))->get()
            ->map(fn ($page) => $page->key.'|'.$page->locale)->all();

        foreach (Page::KEYS as $name) {
            $alternates = [];
            foreach ($locales as $locale) {
                if (! in_array($name.'|'.$locale, $hidden, true)) {
                    $alternates[$locale] = route($name, ['locale' => $locale]);
                }
            }
            foreach ($alternates as $url) {
                $entries[] = ['loc' => $url, 'alternates' => $alternates];
            }
        }

        foreach (Post::query()->published()->get() as $post) {
            $entries[] = [
                'loc' => $post->url(),
                'lastmod' => $post->updated_at,
                'alternates' => $post->translations()
                    ->filter->isPublished()
                    ->push($post)
                    ->mapWithKeys(fn ($p) => [$p->locale => $p->url()])
                    ->all(),
            ];
        }

        foreach (Category::query()->has('posts')->with('seo')->get() as $category) {
            if ($category->seo?->noindex) {
                continue;
            }
            $entries[] = [
                'loc' => $category->url(),
                'alternates' => $category->translations()
                    ->filter(fn ($c) => $c->posts()->exists() && ! $c->seo?->noindex)
                    ->push($category)
                    ->mapWithKeys(fn ($c) => [$c->locale => $c->url()])
                    ->all(),
            ];
        }

        return response()
            ->view('seo.sitemap', ['entries' => $entries])
            ->header('Content-Type', 'application/xml; charset=UTF-8');
    }
}
