<?php

namespace App\Models;

use App\Models\Concerns\HasSeo;
use Illuminate\Database\Eloquent\Model;

/**
 * A repo-managed public page (home, portfolio…) per locale. Only its SEO
 * overrides are editable in the admin; the content lives in the Blade views.
 */
class Page extends Model
{
    use HasSeo;

    /** Route names of the pages that have a row. */
    public const KEYS = ['home', 'portfolio', 'blog.index', 'privacy-policy'];

    protected $fillable = ['key', 'locale'];
}
