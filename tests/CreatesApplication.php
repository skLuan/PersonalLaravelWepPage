<?php

namespace Tests;

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Application;

trait CreatesApplication
{
    /**
     * Creates the application.
     */
    public function createApplication(): Application
    {
        $app = require __DIR__.'/../bootstrap/app.php';

        $app->make(Kernel::class)->bootstrap();

        // Last line of defence before RefreshDatabase runs migrate:fresh
        // (cached config or a stray env var can point it at the dev DB).
        $connection = $app['config']->get('database.default');
        $database = $app['config']->get("database.connections.{$connection}.database");
        if ($database !== 'testing' && $database !== ':memory:') {
            throw new \RuntimeException(
                "Refusing to run tests against database [{$database}]: only `testing` may be wiped. "
                .'Check for a cached config (php artisan config:clear) or a DB_DATABASE env var.'
            );
        }

        return $app;
    }
}
