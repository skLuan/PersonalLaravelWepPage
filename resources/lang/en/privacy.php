<?php

// The privacy policy (resources/views/privacy-policy.blade.php). Placeholders
// (:site, :email, :link, :policy, :optout) are links built in the view.
return [
    'title' => 'Privacy Policy',
    'updated' => 'Last updated: :date',
    'updated_date' => 'December 19, 2026',

    'intro.heading' => 'Introduction',
    'intro.body' => 'This Privacy Policy explains how Luan Erazo ("I") collects, uses, and shares information when you visit our website :site. As a web designer, I use analytics tools to improve user interactions and experiment with these tools in a safe environment. I am committed to protecting your privacy and being transparent about my practices.',

    'collected.heading' => 'Information I Collect',
    'collected.lead' => 'I collect information automatically through third-party analytics services when you visit my site. This includes:',
    'collected.behavior' => 'Behavioral metrics, such as page views, clicks, scrolls, and session duration.',
    'collected.device' => 'Device and browser information, such as IP address, browser type, operating system, and approximate location.',
    'collected.interaction' => 'Interaction data, including heatmaps and session replays (recordings of user actions without capturing sensitive inputs like passwords).',
    'collected.no_forms' => 'We do not collect personal information through forms or accounts on this site unless explicitly stated otherwise.',

    'use.heading' => 'How We Use Your Information',
    'use.lead' => 'We use the collected data to:',
    'use.improve' => 'Analyze and improve user interactions on our website.',
    'use.optimize' => 'Optimize site performance and design.',
    'use.experiment' => 'Experiment with analytics tools in a controlled, safe environment.',
    'use.no_ads' => 'We do not use this data for advertising, marketing products/services, or any commercial purposes beyond site improvement.',

    'cookies.heading' => 'Cookies and Tracking Technologies',
    'cookies.body' => 'Our site uses first- and third-party cookies and similar tracking technologies (e.g., pixels, scripts) to collect usage data. These help us understand site popularity and user behavior. You can manage cookies through your browser settings, but disabling them may affect site functionality.',

    'device.heading' => 'Stored on Your Device: La Fosa',
    'device.lead' => 'The animated sea behind the home page and the blog is a small game, La Fosa: a school of squids that lives on across your visits. To remember it, the site keeps a small record in your browser\'s local storage (under the key "fosa"), on your device only. It contains:',
    'device.read' => 'which posts you have read to the end (one entry per post, whichever language you read it in) and which projects you opened from the portfolio;',
    'device.school' => 'the state of your school: how many squids are alive, their generation, and points;',
    'device.visits' => 'when you first and last visited, how many visits you made, and how long you were away (a longer absence brings more predators);',
    'device.sound' => 'whether you turned on La Fosa\'s sound (off unless you choose it; the sound is generated in your browser, not streamed);',
    'device.subscribed' => 'whether you subscribed to the newsletter (not available yet, so always "no").',
    'device.not_sent' => 'The record holds no personal information. The site\'s code never sends it anywhere: it is only read in your browser, to draw the game and the La Fosa panel in the menu. It is not used for analytics, although Microsoft Clarity\'s session replays (see below) can show that panel like any other part of the page.',
    'device.reset' => 'The record stays until you clear it: use "Start over" in the La Fosa panel of the menu, or delete this site\'s data in your browser settings.',
    'device.other' => 'The site also remembers your theme choice (the key "theme" in local storage) and, if you pick a language in the switcher, that language (a cookie named "locale"), only to show the site the way you chose.',

    'third.heading' => 'Third-Party Services',
    'third.body' => 'We partner with third-party providers to analyze website usage. These services may collect and process data on our behalf, and their practices are governed by their own privacy policies.',
    'clarity.heading' => 'Microsoft Clarity',
    'clarity.body' => 'We partner with Microsoft Clarity to capture how you use and interact with our website through behavioral metrics, heatmaps, and session replays to improve user interactions and experiment with the tool. Data is captured using first- and third-party cookies and other tracking technologies. For more information about how Microsoft collects and uses your data, visit the :link.',
    'clarity.link' => 'Microsoft Privacy Statement',
    'analytics.heading' => 'Google Analytics',
    'analytics.body' => 'We use Google Analytics, a web analytics service provided by Google, to collect and analyze information about how users interact with our website. Google Analytics uses cookies to collect data such as the number of users, session statistics, approximate geolocation, and browser information. This data helps us understand website usage trends and improve our site. For more details on how Google Analytics collects and processes data, please refer to Google\'s Privacy Policy at :policy. You can opt out of Google Analytics tracking by installing the Google Analytics Opt-out Browser Add-on, available at :optout.',

    'sharing.heading' => 'Sharing Your Information',
    'sharing.body' => 'We do not sell your data. We share information only with the third-party providers mentioned above (Microsoft and Google) for the purposes described. These providers may store data on servers outside your country, subject to their privacy practices.',

    'rights.heading' => 'Your Rights and Choices',
    'rights.lead' => 'Depending on your location, you may have rights to access, correct, or delete your data. To exercise these rights or opt out of tracking, contact me at :email. You can also:',
    'rights.analytics' => 'Opt out of Google Analytics as described above.',
    'rights.clarity' => 'For Microsoft Clarity, refer to the Microsoft Privacy Statement for options.',
    'rights.fosa' => 'Clear La Fosa\'s record on your device at any time, as described above.',

    'security.heading' => 'Security',
    'security.body' => 'We take reasonable measures to protect data, but no method is 100% secure. We encourage you to use caution when sharing information online.',

    'changes.heading' => 'Changes to This Policy',
    'changes.body' => 'We may update this policy periodically. Changes will be posted here with the updated date.',

    'contact.heading' => 'Contact Me',
    'contact.body' => 'If you have questions, contact me at :email.',
];
