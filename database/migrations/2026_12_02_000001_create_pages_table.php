<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const KEYS = ['home', 'portfolio', 'blog.index', 'privacy-policy'];

    public function up(): void
    {
        Schema::create('pages', function (Blueprint $table) {
            $table->id();
            $table->string('key', 64);
            $table->string('locale', 5);
            $table->timestamps();

            $table->unique(['key', 'locale']);
        });

        // One row per page and language, so the admin always lists them.
        $now = now();
        foreach (self::KEYS as $key) {
            foreach (['en', 'es'] as $locale) {
                DB::table('pages')->insert(['key' => $key, 'locale' => $locale, 'created_at' => $now, 'updated_at' => $now]);
            }
        }
    }

    public function down(): void
    {
        DB::table('seo_meta')->where('seoable_type', 'App\Models\Page')->delete();
        Schema::dropIfExists('pages');
    }
};
