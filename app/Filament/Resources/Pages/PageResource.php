<?php

namespace App\Filament\Resources\Pages;

use App\Filament\Resources\Pages\Pages\EditPage;
use App\Filament\Resources\Pages\Pages\ListPages;
use App\Filament\Resources\Pages\Tables\PagesTable;
use App\Filament\Resources\Posts\Schemas\PostForm;
use App\Models\Page;
use BackedEnum;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Table;

/** SEO overrides for the repo-managed pages. No create/delete: rows come from the migration. */
class PageResource extends Resource
{
    protected static ?string $model = Page::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedGlobeAlt;

    protected static ?int $navigationSort = 10;

    protected static ?string $navigationLabel = 'Pages SEO';

    protected static ?string $modelLabel = 'page';

    public static function form(Schema $schema): Schema
    {
        return $schema->components([
            PostForm::seoSection('Leave empty to use the texts defined in the page itself.')
                ->columnSpanFull(),
        ]);
    }

    public static function table(Table $table): Table
    {
        return PagesTable::configure($table);
    }

    public static function canCreate(): bool
    {
        return false;
    }

    public static function getPages(): array
    {
        return [
            'index' => ListPages::route('/'),
            'edit' => EditPage::route('/{record}/edit'),
        ];
    }
}
