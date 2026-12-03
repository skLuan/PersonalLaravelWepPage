<?php

namespace App\Filament\Resources\Pages\Tables;

use Filament\Actions\EditAction;
use Filament\Tables\Columns\IconColumn;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;

class PagesTable
{
    public static function configure(Table $table): Table
    {
        return $table
            ->columns([
                TextColumn::make('key')->label('Page')->searchable(),
                TextColumn::make('locale')->badge(),
                TextColumn::make('seo.title')->label('Meta title')->placeholder('—')->limit(50),
                IconColumn::make('seo.noindex')->label('Noindex')->boolean(),
            ])
            ->defaultSort('key')
            ->recordActions([EditAction::make()]);
    }
}
