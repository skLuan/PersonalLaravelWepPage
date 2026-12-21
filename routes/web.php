<?php

use App\Http\Controllers\BlogController;
use App\Http\Controllers\BlogFeedController;
use App\Http\Controllers\HomeController;
use App\Http\Controllers\PortfolioController;
use App\Http\Controllers\SeoController;
use App\Http\Middleware\SetLocale;
use App\Models\Category;
use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Symfony\Component\HttpKernel\Exception\HttpException;

/*
|--------------------------------------------------------------------------
| Web Routes
|--------------------------------------------------------------------------
| Public pages live under /{locale}. A URL without a locale redirects (302)
| to the same page in the visitor's preferred locale (SetLocale::preferred:
| the switcher's cookie, else the browser language): see Route::fallback at
| the end. Old blog links have their own redirects. Admin is Filament at /admin.
*/

require __DIR__ . '/auth.php';

Route::get('/robots.txt', [SeoController::class, 'robots'])->name('robots');
Route::get('/sitemap.xml', [SeoController::class, 'sitemap'])->name('sitemap');

// No Breeze dashboard/profile: after login users go to /admin
// (RouteServiceProvider::HOME); name, email and password are edited on
// Filament's profile page (/admin/profile).

Route::redirect('/privacy', '/privacy-policy');
Route::redirect('/privacypolicy', '/privacy-policy');
Route::redirect('/privacypol', '/privacy-policy');
Route::redirect('/privacypolcy', '/privacy-policy');
Route::redirect('/privac', '/privacy-policy');
Route::redirect('/policy', '/privacy-policy');
Route::redirect('/pp', '/privacy-policy');

// Old admin URLs → Filament panel.
Route::permanentRedirect('/projects', '/admin/projects');
Route::get('/projects/{any}', fn () => redirect('/admin/projects', 301))->where('any', '.*');
Route::permanentRedirect('/blog_admin', '/admin/posts');
Route::get('/blog_admin/{any}', fn () => redirect('/admin/posts', 301))->where('any', '.*');

$availableLocales = config('app.available_locales', ['en']);

Route::prefix('{locale}')
    ->where(['locale' => implode('|', $availableLocales)])
    ->middleware(['setlocale'])
    ->group(function () {
        Route::get('/', HomeController::class)->name('home');

        Route::get('/home', fn () => redirect()->route('home'));

        Route::resource('portfolio', PortfolioController::class)
            ->only('index')
            ->names(['index' => 'portfolio']);

        Route::prefix('blog')->name('blog.')->controller(BlogController::class)->group(function () {
            Route::get('/', 'index')->name('index');
            Route::get('/search', 'search')->name('search');
            Route::get('/feed', BlogFeedController::class)->name('feed');
            Route::get('/category/{category}', 'category')->name('category');
            Route::get('/{post}', 'show')->name('show');
        });

        Route::get('/privacy-policy', function () {
            return view('privacy-policy');
        })->name('privacy-policy');

        // Ecosystem lab (docs/ecosystem.md): the simulation with its calibration panel. noindex.
        Route::view('/lab', 'lab')->name('lab');

        // Games on the 3D engine (docs/games.md). They save nothing yet. noindex while prototypes.
        Route::view('/project-cow', 'games.project-cow')->name('games.cow');
        Route::get('/cow', fn () => redirect()->route('games.cow'));
    });

Route::middleware(['setlocale'])->group(function () {
    Route::redirect('/home', '/');

    // Short link to Project Cow (docs/adr/0007), in the visitor's language.
    Route::get('/cow', fn () => redirect()->route('games.cow'))->name('games.cow.short');

    // Unprefixed blog URLs (old binshops links). Posts and categories go to their
    // own language (301); list pages go to the visitor's language (302).
    Route::prefix('blog')->group(function () {
        Route::get('/', fn () => redirect()->route('blog.index'))->name('blog.index.fallback');
        Route::get('/search', fn (Request $request) => redirect()->route('blog.search', $request->query()))
            ->name('blog.search.fallback');
        Route::get('/feed', fn () => redirect()->route('blog.feed'))->name('blog.feed.fallback');
        Route::get('/category/{slug}', function (string $slug) {
            $category = Category::where('slug', $slug)->orderByRaw('locale = ? desc', [app()->getLocale()])->firstOrFail();

            return redirect($category->url(), 301);
        })->name('blog.category.fallback');
        Route::get('/{slug}', function (string $slug) {
            $post = Post::published()->where('slug', $slug)->orderByRaw('locale = ? desc', [app()->getLocale()])->firstOrFail();

            return redirect($post->url(), 301);
        })->name('blog.show.fallback');
    });
});

// Language switcher
Route::get('/locale/{locale}', function ($locale) {
    $availableLocales = config('app.available_locales', ['en']);
    if (!in_array($locale, $availableLocales)) {
        abort(404);
    }
    // The visitor's explicit choice: unprefixed URLs use it from now on (SetLocale::preferred).
    cookie()->queue(cookie()->forever(SetLocale::COOKIE, $locale));

    $parsedUrl = parse_url(url()->previous());
    $path = $parsedUrl['path'] ?? '/';
    $query = isset($parsedUrl['query']) ? '?' . $parsedUrl['query'] : '';

    // Strip only a whole locale segment: "/essay" must not lose "es".
    $localePattern = '#^/(' . implode('|', array_map('preg_quote', $availableLocales)) . ')(?=/|$)#';
    $path = preg_replace($localePattern, '', $path) ?: '/';

    $newPath = rtrim('/' . $locale . $path, '/');

    // Pages without a localized route (/projects, /login…) stay where they are.
    try {
        $route = Route::getRoutes()->match(Request::create($newPath));
    } catch (HttpException) {
        return redirect($path . $query);
    }
    if ($route->isFallback) {
        return redirect($path . $query);
    }

    return redirect($newPath . $query);
})->name('locale.switch')->where(['locale' => implode('|', $availableLocales)]);

// Any other URL without a locale (/, /portfolio, /lab, /privacy-policy…): the
// same page under the visitor's preferred locale, if it exists there. Any
// method (not Route::fallback, which is GET only: a POST would get 405, not 404).
Route::any('{fallbackPlaceholder}', function (Request $request) {
    $locales = config('app.available_locales', ['en']);
    if (! $request->isMethod('GET') && ! $request->isMethod('HEAD') || in_array($request->segment(1), $locales, true)) {
        abort(404);
    }

    $path = $request->path() === '/' ? '' : '/'.$request->path();
    $target = '/'.SetLocale::preferred($request).$path;
    try {
        $route = Route::getRoutes()->match(Request::create($target));
    } catch (HttpException) {
        abort(404);
    }
    if ($route->isFallback) {
        abort(404);
    }

    $query = $request->getQueryString();

    return redirect($target.($query ? '?'.$query : ''))->header('Vary', 'Accept-Language, Cookie');
})->where('fallbackPlaceholder', '.*')->fallback();
