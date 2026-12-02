<?php

namespace App\Http\Controllers;

use App\Models\Post;
use Illuminate\Contracts\View\View;

class HomeController extends Controller
{
    public const LATEST_POSTS = 3;

    public function __invoke(): View
    {
        return view('home', [
            'latestPosts' => Post::query()
                ->locale()
                ->published()
                ->with('categories')
                ->latest('published_at')
                ->limit(self::LATEST_POSTS)
                ->get(),
        ]);
    }
}
