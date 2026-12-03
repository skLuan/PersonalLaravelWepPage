<?php

return [
    // Owner of the site, used in JSON-LD (Person).
    'author' => [
        'name' => 'Luan Erazo',
        // Real profile URLs only (they go into `sameAs`). Add more as they exist.
        'same_as' => [
            'https://github.com/skLuan',
            'https://www.linkedin.com/in/erazoluan/',
            'https://www.instagram.com/luuvians/',
            'https://www.facebook.com/luan.erazo',
            'https://medium.com/@Luan.E',
        ],
    ],

    // Public contact email (plain address).
    'email' => env('SITE_CONTACT_EMAIL', 'info@luane.online'),

    // Social links, rendered in order by the navbar and footer.
    // Entries with an empty `url` are hidden.
    'social' => [
        'medium' => [
            'url' => 'https://medium.com/@Luan.E',
            'icon' => 'simple-icons:medium',
            'label_key' => 'messages.social.medium',
        ],
        'github' => [
            'url' => 'https://github.com/skLuan',
            'icon' => 'akar-icons:github-fill',
            'label_key' => 'messages.social.github',
        ],
        'linkedin' => [
            'url' => 'https://www.linkedin.com/in/erazoluan/',
            'icon' => 'icomoon-free:linkedin',
            'label_key' => 'messages.social.linkedin',
        ],
        'instagram' => [
            'url' => 'https://www.instagram.com/luuvians/',
            'icon' => 'akar-icons:instagram-fill',
            'label_key' => 'messages.social.instagram',
        ],
        'facebook' => [
            'url' => 'https://www.facebook.com/luan.erazo',
            'icon' => 'akar-icons:facebook-fill',
            'label_key' => 'messages.social.facebook',
        ],
        'email' => [
            'url' => 'mailto:' . env('SITE_CONTACT_EMAIL', 'info@luane.online'),
            'icon' => 'akar-icons:mail-fill',
            'label_key' => 'messages.social.email',
        ],
    ],
];
