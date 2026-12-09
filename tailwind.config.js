import defaultTheme from 'tailwindcss/defaultTheme';
import forms from '@tailwindcss/forms';
import plugin from 'tailwindcss/plugin';

/** @type {import('tailwindcss').Config} */
export default {
    content: [
        './vendor/laravel/framework/src/Illuminate/Pagination/resources/views/*.blade.php',
        './storage/framework/views/*.php',
        './resources/views/**/*.blade.php',
        './resources/views/*.blade.php',
        './resources/js/**/*.js',
    ],

    theme: {
        extend: {
            fontFamily: {
                sans: ['Figtree', ...defaultTheme.fontFamily.sans],
                'skl-nunito': ['"Nunito Sans"', 'serif'],
                'skl-titles': ['"Chakra Petch"', 'serif'],
                // Long-form reading (blog posts, summaries, the home intro).
                'skl-reading': ['Literata', 'Georgia', 'serif']
            },
            colors: {
                'skl-black': {
                    DEFAULT: '#0A090B',
                    '90': 'rgba(10, 9, 11, 0.9)',
                    '50': 'rgba(10, 9, 11, 0.5)',
                },
                'skl-grey': '#101828',
                'skl-white': {
                    DEFAULT: '#D9D9D9',
                    'pink': '#EBE9FE',
                    'true': '#FFFFFF',
                },
                'skl-pink': {
                    DEFAULT: '#DC105F',
                },
                'skl-yellow': {
                    DEFAULT: '#FFC030',
                },
                'skl-purple': '#301770',
                // Deep-sea background of the dark reading pages (darker than skl-grey).
                'skl-abyss': '#060A13',
            },
            maxWidth: {
                '10/12': '83.333333%',
                '11/12': '88.888889%',
            },
        },
    },
    darkMode: 'class',

    plugins: [
        forms,
        // Touch-first copy ("Tap" vs "Click"): pointer-coarse:hidden / pointer-coarse:inline.
        plugin(({ addVariant }) => {
            addVariant('pointer-coarse', '@media (pointer: coarse)');
        }),
    ],
};
