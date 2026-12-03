# Centralize social links + contact email in config/site.php

## Context
- `config/site.php` has a `social` array (github set; linkedin/twitter/email empty).
- `info@luane.online` was created and added to `.env`. The variable name is assumed to be `SITE_CONTACT_EMAIL`; check it and adjust.
- Placeholder links are hardcoded in two places:
  - `resources/views/components/navbar/main.blade.php:4-11` (`$socialLinks`: medium, github, linkedin, instagram, facebook, email)
  - `resources/views/components/footer.blade.php` (one `<li>` per network, `mailto:youremail@example.com` at line 60)
- `resources/views/privacy-policy.blade.php:89,109` uses `support@luane.online`, which doesn't exist.
- Outgoing mail: only Laravel auth email verification. `MAIL_FROM_ADDRESS` is still `hello@example.com`.

## Decisions
- The contact email comes from env: `'email' => env('SITE_CONTACT_EMAIL', 'info@luane.online')`.
- `config('site.social')` is the single source for both views. Each entry holds `url`, `icon` and `label_key`.
- Networks with an empty URL are hidden, so no placeholder links ship.
- `no-reply@` is optional. It only matters if the app sends mail, and today that's just auth verification. Recommendation: set `MAIL_FROM_ADDRESS=no-reply@luane.online` with `Reply-To` pointing at info@. Using info@ as the sender is also acceptable.
- `support@` in the privacy policy is replaced with `config('site.social.email.url')`, or the plain email value.

## Tasks
1. In `config/site.php`, restructure `social` into an ordered list of the networks the views already use (medium, github, linkedin, instagram, facebook, email). Each entry: `url`, `icon` (the same iconify IDs the views use now), `label_key` (`messages.social.*`). Fill the email entry from env as `mailto:`. Drop `twitter` unless it's wanted. Keep the `author.same_as` URLs in sync, profile URLs only.
2. In `navbar/main.blade.php`, build `$socialLinks` from `config('site.social')`, skipping entries with an empty url. Keep the existing `mailto:` target logic.
3. In `footer.blade.php`, replace the hardcoded `<li>` items with an `@foreach` over the same filtered config. Keep `target="_blank" rel="noopener noreferrer"` for non-mailto links.
4. In `privacy-policy.blade.php`, replace `support@luane.online` with the configured email.
5. Add `SITE_CONTACT_EMAIL=info@luane.online` to `.env.example`. Optionally update `MAIL_FROM_ADDRESS`.
6. Production (Hostinger): set the env vars, then run `php artisan config:clear`, or `config:cache` if the config is cached.

## Validation
- `php artisan config:show site` (or tinker `config('site.social')`) shows the expected values.
- The navbar (desktop and mobile) and the footer render only the filled networks, with the correct href, aria-label (en/es) and icon.
- The email link opens `mailto:info@luane.online`, with no `target=_blank`.
- The privacy policy shows info@.
- Ripgrep for `yourprofile|youremail|support@luane` returns no matches.

## Open
- Real URLs for medium, linkedin, instagram and facebook are needed before launch. Until then they stay empty and hidden.
