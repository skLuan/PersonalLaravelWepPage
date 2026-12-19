<?php

// La política de privacidad (resources/views/privacy-policy.blade.php). Los
// marcadores (:site, :email, :link, :policy, :optout) son enlaces que arma la vista.
return [
    'title' => 'Política de privacidad',
    'updated' => 'Última actualización: :date',
    'updated_date' => '19 de diciembre de 2026',

    'intro.heading' => 'Introducción',
    'intro.body' => 'Esta política de privacidad explica cómo Luan Erazo ("yo") recopila, usa y comparte información cuando visitas nuestro sitio web :site. Como diseñador web, uso herramientas de analítica para mejorar las interacciones de los usuarios y experimentar con estas herramientas en un entorno seguro. Me comprometo a proteger tu privacidad y a ser transparente sobre mis prácticas.',

    'collected.heading' => 'Información que recopilo',
    'collected.lead' => 'Recopilo información de forma automática mediante servicios de analítica de terceros cuando visitas mi sitio. Esto incluye:',
    'collected.behavior' => 'Métricas de comportamiento, como páginas vistas, clics, desplazamientos y duración de la sesión.',
    'collected.device' => 'Información del dispositivo y del navegador, como la dirección IP, el tipo de navegador, el sistema operativo y la ubicación aproximada.',
    'collected.interaction' => 'Datos de interacción, incluidos mapas de calor y grabaciones de sesión (grabaciones de las acciones del usuario que no capturan datos sensibles como contraseñas).',
    'collected.no_forms' => 'No recopilamos información personal mediante formularios ni cuentas en este sitio, salvo que se indique expresamente.',

    'use.heading' => 'Cómo usamos tu información',
    'use.lead' => 'Usamos los datos recopilados para:',
    'use.improve' => 'Analizar y mejorar las interacciones de los usuarios en nuestro sitio web.',
    'use.optimize' => 'Optimizar el rendimiento y el diseño del sitio.',
    'use.experiment' => 'Experimentar con herramientas de analítica en un entorno controlado y seguro.',
    'use.no_ads' => 'No usamos estos datos para publicidad, para promocionar productos o servicios ni para ningún fin comercial más allá de mejorar el sitio.',

    'cookies.heading' => 'Cookies y tecnologías de seguimiento',
    'cookies.body' => 'Nuestro sitio usa cookies propias y de terceros, y tecnologías de seguimiento similares (por ejemplo, píxeles y scripts) para recopilar datos de uso. Nos ayudan a entender la popularidad del sitio y el comportamiento de los usuarios. Puedes gestionar las cookies desde la configuración de tu navegador, aunque desactivarlas puede afectar el funcionamiento del sitio.',

    'device.heading' => 'Guardado en tu dispositivo: La Fosa',
    'device.lead' => 'El mar animado detrás del inicio y del blog es un pequeño juego, La Fosa: un cardumen de calamares que sigue vivo entre tus visitas. Para recordarlo, el sitio guarda un pequeño registro en el almacenamiento local de tu navegador (con la clave "fosa"), solo en tu dispositivo. Contiene:',
    'device.read' => 'qué publicaciones leíste hasta el final (una entrada por publicación, sin importar el idioma en que la leas) y qué proyectos abriste desde el portafolio;',
    'device.school' => 'el estado de tu cardumen: cuántos calamares están vivos, su generación y los puntos;',
    'device.visits' => 'cuándo fue tu primera y tu última visita, cuántas visitas hiciste y cuánto tiempo estuviste fuera (una ausencia más larga trae más depredadores);',
    'device.sound' => 'si activaste el sonido de La Fosa (apagado salvo que lo elijas; se genera en tu navegador, no se transmite);',
    'device.subscribed' => 'si te suscribiste al boletín (todavía no existe, así que siempre es "no").',
    'device.not_sent' => 'El registro no contiene información personal. El código del sitio nunca lo envía a ninguna parte: solo se lee en tu navegador, para dibujar el juego y el panel de La Fosa en el menú. No se usa para analítica, aunque las grabaciones de sesión de Microsoft Clarity (ver más abajo) pueden mostrar ese panel como cualquier otra parte de la página.',
    'device.reset' => 'El registro se queda hasta que lo borres: usa "Empezar de nuevo" en el panel de La Fosa del menú, o borra los datos de este sitio en la configuración de tu navegador.',
    'device.other' => 'El sitio también recuerda el tema que elijas (la clave "theme" en el almacenamiento local) y, si eliges un idioma en el selector, ese idioma (una cookie llamada "locale"), solo para mostrarte el sitio como lo elegiste.',

    'third.heading' => 'Servicios de terceros',
    'third.body' => 'Trabajamos con proveedores externos para analizar el uso del sitio web. Estos servicios pueden recopilar y procesar datos en nuestro nombre, y sus prácticas se rigen por sus propias políticas de privacidad.',
    'clarity.heading' => 'Microsoft Clarity',
    'clarity.body' => 'Trabajamos con Microsoft Clarity para registrar cómo usas nuestro sitio web e interactúas con él mediante métricas de comportamiento, mapas de calor y grabaciones de sesión, con el fin de mejorar las interacciones de los usuarios y experimentar con la herramienta. Los datos se recopilan mediante cookies propias y de terceros y otras tecnologías de seguimiento. Para saber más sobre cómo Microsoft recopila y usa tus datos, consulta la :link.',
    'clarity.link' => 'Declaración de privacidad de Microsoft',
    'analytics.heading' => 'Google Analytics',
    'analytics.body' => 'Usamos Google Analytics, un servicio de analítica web de Google, para recopilar y analizar información sobre cómo los usuarios interactúan con nuestro sitio web. Google Analytics usa cookies para recopilar datos como el número de usuarios, estadísticas de sesión, geolocalización aproximada e información del navegador. Estos datos nos ayudan a entender las tendencias de uso del sitio y a mejorarlo. Para más detalles sobre cómo Google Analytics recopila y procesa los datos, consulta la política de privacidad de Google en :policy. Puedes desactivar el seguimiento de Google Analytics instalando el complemento de inhabilitación para navegadores de Google Analytics, disponible en :optout.',

    'sharing.heading' => 'Cómo compartimos tu información',
    'sharing.body' => 'No vendemos tus datos. Solo compartimos información con los proveedores externos mencionados (Microsoft y Google) para los fines descritos. Estos proveedores pueden almacenar datos en servidores fuera de tu país, según sus prácticas de privacidad.',

    'rights.heading' => 'Tus derechos y opciones',
    'rights.lead' => 'Según dónde vivas, puedes tener derecho a acceder a tus datos, corregirlos o eliminarlos. Para ejercer estos derechos o desactivar el seguimiento, escríbeme a :email. También puedes:',
    'rights.analytics' => 'Desactivar Google Analytics como se describe arriba.',
    'rights.clarity' => 'Para Microsoft Clarity, consultar las opciones en la Declaración de privacidad de Microsoft.',
    'rights.fosa' => 'Borrar en cualquier momento el registro de La Fosa en tu dispositivo, como se describe arriba.',

    'security.heading' => 'Seguridad',
    'security.body' => 'Tomamos medidas razonables para proteger los datos, pero ningún método es 100 % seguro. Te recomendamos tener cuidado al compartir información en línea.',

    'changes.heading' => 'Cambios en esta política',
    'changes.body' => 'Podemos actualizar esta política periódicamente. Los cambios se publicarán aquí con la fecha de actualización.',

    'contact.heading' => 'Contacto',
    'contact.body' => 'Si tienes preguntas, escríbeme a :email.',
];
