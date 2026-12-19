<?php

// La Fosa: the ecosystem behind the home page and the blog (docs/ecosystem.md).
return [
    'name' => 'La Fosa',

    // End of a post (resources/js/fosa/reading.js); :max = the school's new size limit.
    'read.counted' => 'Counted as read in La Fosa: your school now has room for :max squids.',

    // HUD (components/fosa/hud.blade.php + stats.blade.php, resources/js/fosa/hud.js)
    'hud.open' => 'La Fosa: your school of squids',
    'hud.close' => 'Close',
    'hud.intro' => 'A school of squids lives behind the home page and the blog. You never steer it: it follows your light, eats the plankton you give off and finds the rest on its own.',
    'hud.squids' => 'Squids',
    'hud.of' => 'of',
    'hud.fed' => 'Fed',
    'hud.generation' => 'Generation',
    'hud.read' => 'Posts read',
    'hud.light' => 'Light',
    'hud.day' => 'Day',
    'hud.night' => 'Night',
    'hud.grow' => 'Read a post to the end and one more squid can hatch (up to 10).',
    'hud.full' => 'Your school has room for all 10 squids.',
    'hud.elsewhere' => 'The school swims on the home page and the blog.',
    'hud.ending' => 'The last squid is gone. Watch the bottom: there is a star nearby.',
    // Sound (resources/js/fosa/soundSwitch.js); the state words are shown in capitals.
    'hud.sound' => 'Sound',
    'hud.sound_on' => 'on',
    'hud.sound_off' => 'off',
    'hud.sound_hint' => 'Made live in your browser, no recordings. It plays where the school swims, once you touch the page. Best with headphones.',
    'hud.reset' => 'Start over',
    'hud.reset_confirm' => 'Forget your school on this device? The generation, the posts read and the squids go back to the start, and the sound turns off.',
    'hud.reset_yes' => 'Yes, start over',
    'hud.reset_no' => 'Keep it',
    'hud.reset_done' => 'Started over: generation 1.',
    'hud.privacy' => 'What is saved, and where',
];
