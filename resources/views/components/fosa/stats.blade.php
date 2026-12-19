{{-- <x-fosa.stats />: the inside of both HUD variants (<x-fosa.hud />).
     resources/js/fosa/hud.js fills the data-fosa-* hooks. --}}
@props(['id'])
<div class="skl-fosa-body">
    <p class="skl-fosa-intro">{{ __('fosa.hud.intro') }}</p>
    <dl class="skl-fosa-stats">
        <div>
            <dt>{{ __('fosa.hud.squids') }}</dt>
            <dd><span data-fosa-stat="alive">5</span> <span class="skl-fosa-of">{{ __('fosa.hud.of') }}</span> <span data-fosa-stat="max">5</span></dd>
        </div>
        {{-- Only while a school swims on this page (live numbers from the 3D world). --}}
        <div data-fosa-live hidden>
            <dt>{{ __('fosa.hud.fed') }}</dt>
            <dd><span class="skl-fosa-meter" aria-hidden="true"><span data-fosa-meter></span></span> <span data-fosa-stat="fed"></span></dd>
        </div>
        <div>
            <dt>{{ __('fosa.hud.generation') }}</dt>
            <dd data-fosa-stat="generation">1</dd>
        </div>
        <div>
            <dt>{{ __('fosa.hud.read') }}</dt>
            <dd data-fosa-stat="read">0</dd>
        </div>
        <div>
            <dt>{{ __('fosa.hud.light') }}</dt>
            <dd data-fosa-stat="light" data-day="{{ __('fosa.hud.day') }}" data-night="{{ __('fosa.hud.night') }}"></dd>
        </div>
    </dl>
    <p class="skl-fosa-note" data-fosa-note
        data-grow="{{ __('fosa.hud.grow') }}" data-full="{{ __('fosa.hud.full') }}"
        data-elsewhere="{{ __('fosa.hud.elsewhere') }}" data-ending="{{ __('fosa.hud.ending') }}"></p>
    <div class="skl-fosa-reset">
        <button type="button" class="skl-fosa-action" data-fosa-reset aria-controls="{{ $id }}-confirm" aria-expanded="false">{{ __('fosa.hud.reset') }}</button>
        <div id="{{ $id }}-confirm" class="skl-fosa-confirm" data-fosa-confirm hidden>
            <p>{{ __('fosa.hud.reset_confirm') }}</p>
            <div class="skl-fosa-actions">
                <button type="button" class="skl-fosa-action skl-fosa-danger" data-fosa-reset-yes>{{ __('fosa.hud.reset_yes') }}</button>
                <button type="button" class="skl-fosa-action" data-fosa-reset-no>{{ __('fosa.hud.reset_no') }}</button>
            </div>
        </div>
        <p class="skl-fosa-status" role="status" data-fosa-status data-text="{{ __('fosa.hud.reset_done') }}"></p>
    </div>
    <a class="skl-fosa-privacy" href="{{ route('privacy-policy', ['locale' => app()->getLocale()]) }}#fosa">{{ __('fosa.hud.privacy') }}</a>
</div>
