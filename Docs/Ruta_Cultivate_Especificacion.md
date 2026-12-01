# Ruta Cultívate — Especificación funcional y técnica

**Proyecto:** Lindas y Lunáticas  
**Versión del documento:** 1.5 — 1 de diciembre de 2026 (agrega la sección 4, creación de tarjeta mediante código QR, con 4.5 ícono de pantalla de inicio; la sección 5, otorgamiento de sticker mediante código QR; y en la 10, eliminación de tarjeta (10.4), registro detallado por sticker (10.5) y visor de metadatos (10.6))  
**Estado:** prototipo visual; no es una aplicación productiva.  
**Prototipo de referencia:** `cultivate_fuegos_integrados.html`  
**Referencia aprobada del festejo:** `prueba_fuegos.html`.

## 1. Propósito

Crear una tarjeta de fidelización digital para el salón Lindas y Lunáticas, denominada Ruta Cultívate. La experiencia debe conservar el carácter gráfico de una tarjeta física, permitir explorar sus dos caras y mostrar visualmente el avance de la clienta mediante una ruta iluminada, stickers y premios sorpresa.

La experiencia está orientada principalmente al celular. El atractivo visual, las animaciones y la sensación de descubrir un premio son parte central del producto, no elementos accesorios.

## 2. Alcance y estados de definición

- **Implementado en el prototipo:** tarjeta de dos caras, giro 3D, tres tramos LED, tres stickers, secuencia animada, festejo Canvas y controles de prueba.
- **Implementado para la creación de tarjeta:** generación de código QR desde una pantalla de recepcionista y protocolo de alta (alias, celular y autorización del salón) que activa la tarjeta en el celular de la clienta y la guarda en IndexedDB. Ver sección 4.
- **Implementado para el borrado de tarjeta:** acción "Eliminar tarjeta", distinta de "Reiniciar", que borra por completo el registro en IndexedDB (alias, celular y avance) previa autorización. Ver 9.4.
- **Aprobado visualmente:** efecto de fuegos artificiales de la prueba independiente.
- **Previsto para la aplicación:** sincronización futura con Google Sheets.
- **Pendiente de definir:** reglas comerciales, identificación de clientas, autorización para entregar stickers, canje, vigencia, estaciones posteriores y operación multiusuario.

La aprobación del efecto independiente no equivale a una validación de toda la aplicación integrada.

## 3. Diseño de la tarjeta

### 3.1 Identidad gráfica

Utilizar como referencia maestra el arte original de Illustrator, con sus dos caras. Mantener composición, proporciones, ilustraciones, tipografías y recorrido de la ruta. No rediseñar ni sustituir el arte sin aprobación. Las capas interactivas deben alinearse con el arte, no desplazarlo.

### 3.2 Presentación

La tarjeta debe adaptarse al ancho disponible en el celular conservando su relación de aspecto. El prototipo utiliza un sistema de coordenadas de referencia de 860 × 1400 para ubicar los stickers. Debe poder verse también desde un navegador de escritorio.

### 3.3 Dos caras y giro

- Cara de enunciado o presentación.
- Cara de ruta, con estaciones y avance.
- Tocar la tarjeta o utilizar el control de giro alterna las caras mediante una transformación CSS 3D.
- El prototipo admite Enter y barra espaciadora sobre la escena y una inclinación suave al mover el puntero.
- Durante la entrega animada de un sticker se bloquea el giro para no interrumpir la secuencia.

## 4. Creación de tarjeta mediante código QR

### 4.1 Propósito

Permitir que una clienta nueva, o que nunca ha tenido tarjeta, active su tarjeta Ruta Cultívate directamente en su propio celular, sin que el salón deba crearla manualmente por ella.

### 4.2 Generación del código QR

La recepcionista accede a una pantalla propia del ecosistema Kivor, "QR Creación Tarjeta Cultívate" (`qr-creacion-tarjeta-cultivate.html`), protegida por la misma sesión del sistema. Al presionar "Generar código QR" se dibuja un código que codifica la URL de `ruta-cultivate.html` con el parámetro `?accion=crear`. El código se muestra en pantalla para que la clienta lo escanee con la cámara de su propio celular.

Esta pantalla todavía no está enlazada desde el menú de Kivor, porque el menú se arma dinámicamente desde el backend (`/api/menu`), fuera del alcance de este frontend. Queda pendiente agregar esa entrada cuando corresponda.

El código QR no incluye ningún dato de la clienta ni un token de un solo uso: es una URL fija y reutilizable. No se ha definido un mecanismo de expiración o invalidación.

### 4.3 Protocolo en el celular de la clienta

Al escanear el código, el navegador de la clienta abre `ruta-cultivate.html?accion=crear`. Si ese celular ya tiene una tarjeta creada en su almacenamiento local, se ignora el parámetro y se muestra la tarjeta existente con su avance, para no duplicar ni perder datos.

Si no existe una tarjeta previa, se presenta el siguiente protocolo:

1. La clienta ingresa su Alias y su número de Celular. El celular se solicita con el formato de referencia `+56 9 XXXX XXXX`.
2. Se le indica que debe entregar el celular a la persona a cargo del salón para autorizar la creación.
3. La persona a cargo ingresa el código de autorización. En el prototipo este código es un valor fijo de prueba.
4. Si el código es incorrecto, se muestra un aviso de error y se puede reintentar sin perder el alias y celular ya ingresados.
5. Si el código es correcto, se crea la tarjeta, se guarda en IndexedDB y se retira el parámetro de la URL para que un refresco de página no vuelva a disparar el protocolo.

El número de celular de la clienta no puede obtenerse automáticamente del sistema operativo o del navegador: no existe una API web para leer el número propio del dispositivo. Por eso lo ingresa manualmente la clienta.

El alias ingresado queda impreso visualmente sobre la cara de presentación de la tarjeta.

### 4.4 Datos registrados en la creación

Al crear la tarjeta se guardan en IndexedDB:

- Alias de la clienta.
- Número de celular ingresado por la clienta.
- Fecha de creación, en formato de mes (`AAAA-MM`).
- Marca de tiempo completa de creación (`AAAA-MM-DD HH:MM:SS`, 24 horas).
- Fecha de término, calculada como el mismo mes de creación más un año.

### 4.5 Agregar el ícono a la pantalla de inicio

Inmediatamente después de autorizar la creación, y antes de mostrar la tarjeta, se presenta un paso para que la clienta agregue un acceso directo a su pantalla de inicio, aprovechando que el celular ya está en sus manos en ese momento.

- La aplicación cuenta con un manifest (`manifest-cultivate.json`) e íconos (192×192, 512×512, y un `apple-touch-icon` de 180×180) recortados del logo de la marca registrada (la guirnalda floral, sin el texto "lindas y lunáticas").
- En Android/Chrome, si el navegador llega a ofrecer el instalador nativo (`beforeinstallprompt`), se muestra un botón que lo dispara directamente.
- En iPhone/Safari no existe una API para disparar esto por código: se muestran instrucciones en pantalla para que la recepcionista guíe a la clienta (tocar el ícono de compartir y luego "Agregar a pantalla de inicio").
- Si ninguna de las dos condiciones anteriores aplica, se muestran instrucciones genéricas de respaldo.
- Este paso no incluye Service Worker ni caché sin conexión: cada vez que se abre la tarjeta, incluso desde el ícono agregado, la página sigue cargándose desde la red. Solo el avance de la clienta ya guardado (ver 9.1) es local y no depende de conexión; cargar la aplicación en sí, sí depende de ella.

### 4.6 Pendiente de definir

- Reemplazar el código de autorización fijo por un mecanismo real de autorización antes de producción.
- Definir si el código QR debe ser de un solo uso, tener expiración, o llevar un identificador de sesión o de la recepcionista que lo generó.
- Agregar la entrada de esta pantalla en el menú de Kivor, lo que requiere un cambio en el backend que administra `/api/menu`.
- Validar el formato del número de celular más allá del placeholder visual.
- Definir qué ocurre si la clienta cierra la pestaña o pierde conexión entre el ingreso de sus datos y la autorización.
- Sin Service Worker, el botón de instalación automático en Android no está garantizado en todas las versiones de Chrome; siempre debe quedar disponible la alternativa de instrucciones manuales.
- Evaluar si conviene agregar caché sin conexión (Service Worker) en una fase posterior, dado que hoy cargar la aplicación depende de la red aunque el avance ya guardado no.

## 5. Otorgamiento de sticker mediante código QR

### 5.1 Propósito

Permitir que la recepcionista otorgue el siguiente sticker de la ruta a una clienta que ya tiene tarjeta, sin depender de contarle manualmente el avance ni de prestarle su propio celular.

### 5.2 Generación del código QR

Desde la misma pantalla "QR Ruta Cultívate" (`qr-creacion-tarjeta-cultivate.html`) usada para la creación de tarjeta, la recepcionista puede generar un segundo código QR con el botón "Generar QR: Otorgar sticker". Este código codifica la URL de `ruta-cultivate.html` con el parámetro `?accion=sticker`.

Igual que el QR de creación, es una URL fija y reutilizable, sin token de un solo uso ni expiración.

### 5.3 Protocolo en el celular de la clienta

Al escanear el código:

- Si la clienta **no tiene tarjeta creada** en ese celular, se le indica que debe crear su tarjeta primero (con el QR de creación) y no se otorga nada.
- Si la clienta **ya tiene tarjeta**, se le pide el código de autorización — el mismo valor fijo de prueba que se usa para crear la tarjeta (ver 4.3) — con el mismo aviso de entregar el celular a la persona a cargo del salón.
- Un código incorrecto muestra un aviso de error y permite reintentar. Cancelar no otorga nada.
- Con el código correcto, se otorga el siguiente sticker disponible reutilizando la misma lógica de entrega ya implementada (ver 7): si corresponde premio, se ejecuta el festejo descrito en la sección 8. El parámetro `?accion=sticker` se retira de la URL al finalizar.

### 5.4 Pendiente de definir

- Reemplazar el código de autorización fijo por un mecanismo real antes de producción (mismo pendiente que 4.6).
- Definir si corresponde un único QR de "otorgar sticker" reutilizable para todas las clientas, o uno distinto por visita o por clienta.
- Definir qué debe pasar si la clienta ya completó todas las estaciones, o si su tarjeta está vencida, al escanear este QR. Hoy no se muestra ningún aviso adicional en esos casos: se aplica la misma validación silenciosa que ya tenía el botón de prueba "Asignar premio".

## 6. Ruta, estaciones y stickers

El prototipo implementa tres estaciones consecutivas. Cada estación tiene un tramo de ruta asociado y un sticker. Los tramos se identifican como `b1`, `b2` y `b3`.

| Estación | Posición de referencia del sticker | Resultado del prototipo |
|---|---|---|
| 1 | (132, 302) | Primer tramo encendido y sticker 1 |
| 2 | (322, 378) | Segundo tramo encendido y sticker 2 |
| 3 | (533, 270) | Tercer tramo encendido, sticker 3 y festejo de premio |

Las posiciones son coordenadas del prototipo, no una definición de estaciones comerciales adicionales. El símbolo provisional del sticker es `✿`; su arte definitivo queda por confirmar.

## 7. Secuencia de entrega de un sticker

1. Recibir una acción válida para ganar el siguiente sticker. En el prototipo la acción proviene de un botón de prueba.
2. Bloquear nuevas entregas, giro y reinicio mientras la secuencia esté en curso.
3. Si se está mostrando el enunciado, girar automáticamente a la ruta. El prototipo espera aproximadamente 1.250 ms.
4. Encender progresivamente el tramo correspondiente, con una chispa o punto luminoso que recorre el trazado durante aproximadamente 1.600 ms.
5. Mantener iluminado el tramo ya recorrido.
6. Hacer aparecer o caer el sticker en su estación y actualizar el avance.
7. Si corresponde premio, ejecutar el festejo descrito en la sección siguiente.
8. Actualizar el estado y habilitar las acciones permitidas.

No deben entregarse dos stickers por pulsaciones repetidas durante una animación. En el prototipo, después del tercer sticker se deshabilita la entrega de más stickers.

## 8. Festejo de premio — efecto aprobado

**Requisito esencial:** fuegos artificiales animados en tiempo real. No usar una fotografía, video, GIF ni una imagen estática como sustituto del efecto.

La referencia visual aprobada es la prueba independiente `prueba_fuegos.html`: cohetes ascendentes, explosiones grandes y densas, partículas multicolores, estelas luminosas y desvanecimiento gradual. El efecto debe sentirse abundante y ocupar visualmente la tarjeta.

### 8.1 Disparo y duración

En el prototipo, la estación 3 otorga un premio. Tras colocar el sticker se espera aproximadamente 650 ms y comienza el festejo, que dura 5.000 ms. El mensaje es:

> ¡Felicitaciones!  
> Tienes un premio sorpresa

Al terminar, desaparece la capa del festejo y vuelve a quedar visible la tarjeta con sus tres stickers y tramos encendidos. No se exige sonido.

### 8.2 Implementación de referencia

Canvas 2D y JavaScript, con `requestAnimationFrame`. La integración crea temporalmente una capa oscura sobre el rectángulo de la tarjeta, dibuja cohetes y partículas con composición luminosa y elimina la capa al finalizar. El prototipo lanza pares de cohetes aproximadamente cada 350 ms durante la primera parte del festejo y genera 240 partículas por explosión. Estos valores son parámetros de implementación ajustables: prevalecen la apariencia aprobada y la duración.

La capa oscura es una decisión del prototipo, no una aprobación independiente del diseño final. Debe comprobarse su alineación al cambiar orientación, desplazar la página o redimensionar la ventana.

## 9. Controles del prototipo

- **Ver mi ruta / Ver enunciado:** gira la tarjeta.
- **Ganar sticker 1, 2 o 3:** simula la entrega secuencial.
- **Reiniciar:** elimina stickers, apaga tramos y vuelve el contador a cero.
- **Estado:** informa el tramo en curso, sticker ganado o premio.

Estos controles sirven para probar el diseño. No constituyen una interfaz autorizada para que una clienta se asigne premios. El reinicio del prototipo no define una política de eliminación de datos reales.

En la implementación actual del repositorio, el equivalente productivo de "Ganar sticker" ya no es un botón de prueba: es el QR de otorgar sticker descrito en la sección 5, con autorización de la persona a cargo del salón.

## 10. Datos y persistencia

### 10.1 Situación actual

La tarjeta completa, incluidos los datos de creación (alias, celular y fechas; ver 4.4), se guarda en IndexedDB. El avance se recupera al volver a abrir la aplicación en el mismo navegador y origen. No existe todavía sincronización con Google Sheets.

### 10.2 Objetivo previsto

La persistencia local debe distinguirse de una copia de seguridad: borrar datos del navegador, cambiar de dispositivo u origen impide recuperar los registros locales.

Se prevé sincronización futura con Google Sheets. Aún no están definidos el esquema, el mecanismo de autenticación, la fuente de verdad, la frecuencia de sincronización ni la resolución de conflictos.

### 10.3 Modelo conceptual propuesto, no aprobado

Como base de diseño, considerar además de lo ya implementado en 4.4: identificador único de tarjeta, identificador de clienta, versión de campaña, estación, fecha de entrega, identificador único del evento, estado de premio y estado de sincronización. Registrar entregas como eventos permitiría detectar duplicados y reconstruir el avance. Este modelo requiere validación antes de implementarse.

### 10.4 Eliminación de tarjeta

Existe un control "Eliminar tarjeta", distinto de "Reiniciar". "Reiniciar" conserva el alias y el celular y solo borra el avance (stickers, tramos y fechas de progreso). "Eliminar tarjeta" borra el registro completo de IndexedDB: alias, celular, fechas y avance — no queda ningún rastro de la tarjeta después de usarlo.

Requiere el mismo código de autorización que la creación (ver 4.3), en un paso de confirmación que advierte que la acción no se puede deshacer. Un código incorrecto no borra nada; cancelar tampoco.

Esta acción solo actúa sobre el almacenamiento local del navegador y dispositivo donde se ejecuta: debe realizarse desde el propio celular de la clienta. El salón no tiene, hoy, ninguna forma de eliminar remotamente una tarjeta desde otro equipo, porque no existe backend ni sincronización (ver 10.1).

### 10.5 Registro detallado por sticker entregado

Cada sticker entregado (por el botón de prueba o por el QR de otorgar sticker, ver sección 5) guarda, además del mes y la forma del arte:

- Marca de tiempo completa de la entrega (`AAAA-MM-DD HH:MM:SS`, 24 horas).
- Número de estación que completó ese sticker.
- Si esa estación otorga premio o no.

Esto permite reconstruir cuándo y en qué circunstancias se entregó cada sticker, sin depender solo de la posición del sticker dentro del arreglo de estaciones.

### 10.6 Visor de metadatos

Existe un visor oculto, pensado para uso interno del salón, que muestra alias, celular, fechas de creación y vencimiento, el timestamp completo de creación, y el detalle de cada sticker entregado (estación, si fue con premio, y su timestamp; ver 10.5).

Se activa con un doble tap sobre una franja invisible ubicada en la zona del alias y la fecha de vigencia, en la cara de presentación. Esa franja es más grande que el propio texto, para que el gesto sea confiable, pero a cambio nunca gira la tarjeta al tocarla —ni con un toque simple ni con dos—, aunque esté dentro del área que normalmente activa el giro.

Pide el mismo código de autorización que la creación de tarjeta y el otorgamiento de sticker (ver 4.3). Un código incorrecto muestra un aviso de error y permite reintentar; "Cancelar" no muestra nada. Si el celular no tiene tarjeta creada, el doble tap no hace nada.

Pendiente de definir: si este visor debe requerir un código distinto al de creación y otorgamiento de sticker, dado que expone datos más sensibles (el celular completo de la clienta y su historial); y si debe ofrecer alguna forma de exportar o copiar esos datos.

## 11. Reglas comerciales pendientes

Definir expresamente antes de producción:

- Qué compra, servicio, monto o visita permite obtener un sticker.
- Quién autoriza la entrega y cómo se verifica (hoy, el mismo código fijo de prueba del QR de creación; ver 5.3).
- Quién puede generar un código QR de creación de tarjeta, y cómo se reemplazará el código de autorización fijo del prototipo (ver 4.6) antes de producción.
- Si existe una sola ruta por clienta o varias campañas simultáneas.
- Cuántas estaciones tiene la ruta completa y cuáles otorgan premios.
- Contenido, disponibilidad, vigencia y condiciones de cada premio.
- Diferencia entre premio ganado y premio canjeado; responsable del canje.
- Reglas para anulaciones, devoluciones, correcciones y reinicios.
- Qué ocurre al completar la ruta, perder el dispositivo o cambiar de navegador.
- En qué casos corresponde eliminar una tarjeta por completo (ver 10.4) en lugar de solo reiniciar su avance, y quién lo autoriza en producción.
- Si el visor de metadatos (ver 10.6) debe requerir un código distinto al de creación y otorgamiento de sticker, dado que expone el celular completo de la clienta.

No se debe interpretar el límite de tres estaciones del prototipo como una regla definitiva de la campaña.

## 12. Seguridad y privacidad — requisitos propuestos

Separar la vista de clienta de las acciones autorizadas del salón. No confiar exclusivamente en un contador local para acreditar premios con valor comercial. Validar entregas y canjes en un componente controlado por el negocio cuando se habilite operación real. Evitar credenciales privadas dentro del HTML. Definir acceso, respaldo, conservación y eliminación de datos personales, así como un registro de cambios y protección contra duplicados. Estas medidas no están implementadas en el prototipo.

## 13. Compatibilidad y experiencia móvil

Probar al menos en Chrome para Android, Samsung Internet y Safari para iPhone. Verificar giro, alineación, interacción táctil, legibilidad, fluidez de Canvas, consumo de recursos y recuperación del estado cuando exista persistencia. Como mejora propuesta, respetar la preferencia de movimiento reducido y ofrecer una confirmación de premio accesible sin depender de la animación.

## 14. Criterios de aceptación

- [ ] El arte de ambas caras mantiene sus proporciones y no se recorta indebidamente.
- [ ] El giro funciona con toque y control explícito, sin alterar el avance.
- [ ] Cada entrega enciende únicamente el siguiente tramo y coloca un solo sticker.
- [ ] Los tramos anteriores permanecen iluminados.
- [ ] El sticker 3 activa el festejo después de su colocación.
- [ ] El festejo reproduce la intensidad del efecto aprobado, dura 5 segundos y muestra el mensaje correcto.
- [ ] No se usa video, GIF ni foto para simular los fuegos artificiales.
- [ ] Al finalizar se retira la capa y permanece visible el avance correcto.
- [ ] Las pulsaciones repetidas no duplican stickers ni premios.
- [ ] La experiencia funciona en los navegadores móviles acordados.
- [x] El avance se recupera tras recargar, porque la tarjeta se guarda en IndexedDB.
- [ ] Cuando se implemente sincronización, se prueban desconexiones, reintentos, conflictos y duplicados.
- [ ] Las reglas comerciales y autorizaciones están aprobadas antes de usar premios reales.
- [x] El código QR de creación abre la tarjeta en modo de alta sin afectar una tarjeta ya existente en ese celular.
- [x] El protocolo de creación exige alias, celular y código de autorización antes de activar la tarjeta.
- [x] Los datos de creación (alias, celular, fechas) quedan guardados en IndexedDB y el alias se ve impreso en la tarjeta.
- [ ] El código de autorización fijo de prueba se reemplaza por un mecanismo real antes de producción.
- [x] "Eliminar tarjeta" borra por completo el registro en IndexedDB (alias, celular y avance), a diferencia de "Reiniciar", que solo borra el avance.
- [x] Un código de autorización incorrecto, o cancelar, no borra nada al intentar eliminar una tarjeta.
- [x] Tras autorizar la creación, se ofrece agregar el ícono a la pantalla de inicio, con instrucciones distintas para Android/Chrome e iPhone/Safari.
- [ ] Evaluar e implementar caché sin conexión (Service Worker) si se decide que cargar la aplicación tampoco debe depender de la red.
- [x] El QR de otorgar sticker, en una clienta sin tarjeta, no otorga nada y le pide crear la tarjeta primero.
- [x] El QR de otorgar sticker, en una clienta con tarjeta, exige el mismo código de autorización que la creación antes de entregar el sticker.
- [x] Un código de autorización incorrecto, o cancelar, no otorga ningún sticker al escanear ese QR.
- [x] El timestamp de creación se guarda con segundos (`AAAA-MM-DD HH:MM:SS`).
- [x] Cada sticker entregado guarda su propio timestamp, número de estación y si fue con premio.
- [x] El visor de metadatos se activa con doble tap sobre la zona de alias/vigencia, sin girar la tarjeta, y exige el código de autorización.
- [x] Sin tarjeta creada, el doble tap sobre esa zona no abre el visor.

## 15. Limitaciones y trazabilidad

Esta especificación consolida las decisiones conversadas y la inspección del código de `cultivate_fuegos_integrados.html`. No certifica que el prototipo haya superado pruebas visuales o funcionales en dispositivos reales. El efecto independiente fue aprobado por el usuario; la integración completa sigue pendiente de validación. Las propuestas de modelo de datos, seguridad y accesibilidad se incluyen para revisión y no se presentan como decisiones ya tomadas. No se inspeccionó el archivo fuente de Illustrator ni se verificó una conexión operativa con Google Sheets.

La sección 4 se agregó el 1 de diciembre de 2026, a partir de la implementación y verificación funcional (en navegador, con datos reales de IndexedDB) de la creación de tarjeta mediante código QR, en `ruta-cultivate.html`, `js/ruta-cultivate.js` y `qr-creacion-tarjeta-cultivate.html`. El código de autorización documentado en 4.3 es un valor fijo de prueba y no debe usarse en producción. Esta especificación conserva, sin resolver, la diferencia ya señalada entre el número de estaciones y el tipo de festejo descritos en las secciones 5 a 7 (prototipo de referencia `cultivate_fuegos_integrados.html`, 3 estaciones y fuegos artificiales) y la implementación actual del repositorio (15 estaciones y festejo de lluvia de flores); esa discrepancia sigue pendiente de decisión por el negocio.

La sección 10.4 se agregó el mismo día, a partir de la implementación y verificación funcional del control "Eliminar tarjeta" en `ruta-cultivate.html` y `js/ruta-cultivate.js`.

La sección 4.5 se agregó también el mismo día, a partir de la implementación y verificación funcional (detección de Android e iPhone por user agent, en navegador real) del paso para agregar el ícono a la pantalla de inicio, en `ruta-cultivate.html`, `js/ruta-cultivate.js` y `manifest-cultivate.json`. Los íconos se generaron recortando `Docs/logo marca registrada-01.png` (la guirnalda floral, sin texto), con aprobación del usuario sobre el recorte específico.

La sección 5 se agregó el mismo día, a partir de la implementación y verificación funcional del QR para otorgar sticker, en `qr-creacion-tarjeta-cultivate.html`, `js/qr-creacion-tarjeta-cultivate.js`, `ruta-cultivate.html` y `js/ruta-cultivate.js`. La decisión de no otorgar nada cuando la clienta no tiene tarjeta (5.3) fue un criterio técnico razonable, no una regla de negocio confirmada; queda sujeta a corrección.

Las secciones 10.5 y 10.6 se agregaron el mismo día, a partir de la implementación y verificación funcional (en navegador, incluyendo el gesto de doble tap) del registro detallado por sticker y del visor de metadatos, en `ruta-cultivate.html`, `js/ruta-cultivate.js` y `css/ruta-cultivate.css`. El uso del mismo código de autorización que la creación de tarjeta para proteger el visor fue una decisión explícita del usuario.
