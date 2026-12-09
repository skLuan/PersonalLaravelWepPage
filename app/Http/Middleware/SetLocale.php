<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\Response;

/**
 * The locale of a request: the URL prefix (/es/…) when there is one,
 * otherwise the visitor's preference (see preferred()).
 */
class SetLocale
{
    /** Cookie set only by the language switcher (/locale/{locale}): the visitor's explicit choice. */
    public const COOKIE = 'locale';

    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $locale = $this->determineLocale($request);

        App::setLocale($locale);

        // route('…') calls without a locale get the current one filled in.
        URL::defaults(['locale' => $locale]);

        // Controllers receive route parameters by position. Drop {locale} so
        // they get their own arguments (a slug), not "es".
        $request->route()?->forgetParameter('locale');

        return $next($request);
    }

    /**
     * Determine the locale for the current request.
     */
    protected function determineLocale(Request $request): string
    {
        $availableLocales = config('app.available_locales', ['en']);

        // The locale prefix in the URL (e.g. /es/blog) always wins.
        $locale = $request->segment(1);
        if (in_array($locale, $availableLocales, true)) {
            return $locale;
        }

        return static::preferred($request);
    }

    /**
     * Where a URL without a locale should go: the language the visitor picked
     * in the switcher (cookie), otherwise the browser's language
     * (Accept-Language), otherwise config('app.locale'). Visiting a /en or /es
     * URL is not a choice; only the switcher is.
     */
    public static function preferred(Request $request): string
    {
        $availableLocales = config('app.available_locales', ['en']);

        $chosen = $request->cookie(self::COOKIE);
        if (is_string($chosen) && in_array($chosen, $availableLocales, true)) {
            return $chosen;
        }

        return static::browserLocale($request, $availableLocales) ?? config('app.locale', 'en');
    }

    /**
     * Get the best matching locale from browser Accept-Language header.
     */
    protected static function browserLocale(Request $request, array $availableLocales): ?string
    {
        $acceptLanguage = $request->header('Accept-Language');
        if (!$acceptLanguage) {
            return null;
        }

        // Parse Accept-Language header
        $languages = explode(',', $acceptLanguage);

        foreach ($languages as $language) {
            $locale = trim(explode(';', $language)[0]);

            // Check exact match
            if (in_array($locale, $availableLocales)) {
                return $locale;
            }

            // Check language prefix (e.g., 'es' for 'es-ES')
            $prefix = explode('-', $locale)[0];
            if (in_array($prefix, $availableLocales)) {
                return $prefix;
            }
        }

        return null;
    }
}
