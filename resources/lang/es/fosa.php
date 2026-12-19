<?php

// La Fosa: el ecosistema detrás del inicio y del blog (docs/ecosystem.md).
return [
    'name' => 'La Fosa',

    // Final de una publicación (resources/js/fosa/reading.js); :max = el nuevo límite del cardumen.
    'read.counted' => 'Contada como leída en La Fosa: tu cardumen ya tiene espacio para :max calamares.',

    // HUD (components/fosa/hud.blade.php + stats.blade.php, resources/js/fosa/hud.js)
    'hud.open' => 'La Fosa: tu cardumen de calamares',
    'hud.close' => 'Cerrar',
    'hud.intro' => 'Un cardumen de calamares vive detrás del inicio y del blog. Nunca lo manejas: sigue tu luz, come el plancton que sueltas y encuentra el resto por su cuenta.',
    'hud.squids' => 'Calamares',
    'hud.of' => 'de',
    'hud.fed' => 'Alimentados',
    'hud.generation' => 'Generación',
    'hud.read' => 'Publicaciones leídas',
    'hud.light' => 'Luz',
    'hud.day' => 'Día',
    'hud.night' => 'Noche',
    'hud.grow' => 'Lee una publicación hasta el final y podrá nacer un calamar más (hasta 10).',
    'hud.full' => 'Tu cardumen tiene espacio para los 10 calamares.',
    'hud.elsewhere' => 'El cardumen nada en el inicio y en el blog.',
    'hud.ending' => 'Se fue el último calamar. Mira al fondo: hay una estrella cerca.',
    // Sonido (resources/js/fosa/soundSwitch.js); el estado se muestra en mayúsculas.
    'hud.sound' => 'Sonido',
    'hud.sound_on' => 'encendido',
    'hud.sound_off' => 'apagado',
    'hud.sound_hint' => 'Se genera en vivo en tu navegador, sin grabaciones. Suena donde nada el cardumen, cuando toques la página. Mejor con audífonos.',
    'hud.reset' => 'Empezar de nuevo',
    'hud.reset_confirm' => '¿Olvidar tu cardumen en este dispositivo? La generación, las publicaciones leídas y los calamares vuelven al inicio, y el sonido se apaga.',
    'hud.reset_yes' => 'Sí, empezar de nuevo',
    'hud.reset_no' => 'Conservarlo',
    'hud.reset_done' => 'Empezaste de nuevo: generación 1.',
    'hud.privacy' => 'Qué se guarda, y dónde',
];
