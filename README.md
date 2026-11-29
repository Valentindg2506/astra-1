# ASTRA-1 · Simulador de despegue

Simulador de lanzamiento espacial. Estás en la cabina de una lanzadera al estilo de la NASA (orbitador, tanque externo y dos aceleradores sólidos) en Cabo Cañaveral: cuenta atrás, despegue, giro gravitatorio hacia el este, Max Q, línea de Kármán (100 km) y, si lo haces bien, órbita. Durante todo el vuelo pilotas con **gestos de las manos**, con **órdenes de voz** o con el **teclado y el ratón**.

## Pruébalo

Está publicado en **https://valentindg2506.github.io/astra-1/**. Ábrelo en **Google Chrome**, que es el navegador que reconoce voz.

## Cómo ejecutarlo en local

Los módulos de JavaScript y la cámara necesitan un servidor local:

```bash
python3 -m http.server 8090
```

Después abre `http://localhost:8090` en **Google Chrome**, que es el navegador que reconoce voz. Hace falta conexión a internet para cargar Three.js, las imágenes de la Tierra, las teselas de satélite y el modelo de MediaPipe. Se recomienda un ordenador con tarjeta gráfica.

## Controles

El mando es **fly-by-wire**, como en los cohetes reales: la palanca no mueve la nave directamente, sino que pide una velocidad de giro. Al soltarla, el ordenador mantiene la actitud. Para girar se usan las toberas orientables cuando el motor está encendido y los propulsores de maniobra en el espacio.

| Acción | Gestos | Voz | Teclado |
|---|---|---|---|
| Despegar | 👍 pulgar arriba | «despegue» | Espacio |
| Cabeceo y guiñada | mover la mano derecha | — | W/S, A/D |
| Alabeo | inclinar la mano derecha | — | Q/E |
| Potencia | altura de la mano izquierda | «más / menos potencia», «potencia máxima» | R/F |
| Cortar motor | — | «corta el motor» | X |
| Piloto automático | ✌️ victoria | «piloto automático» | T |
| Apuntar hacia donde vas (prógrado) | — | «progrado» | P |
| Apuntar hacia atrás para frenar (retrógrado) | — | «retrógrado» | O |
| Posición de reentrada, de panza | — | «reentrada» | I |
| Mantener actitud | ✊ puño (palanca suelta) | «mantener» | C |
| Reiniciar | — | «reinicia» | N |
| Confirmar / cancelar | — | «sí» / «no» | Intro / Esc |
| Cámara interior / exterior | — | «cámara exterior», «cámara interior» | V |
| Mirar alrededor | — | — | arrastrar con el ratón (doble clic centra) |
| Acercar la cámara exterior | — | — | rueda del ratón |

La palanca de gestos se centra donde levantas la mano derecha. Tiene zona muerta, suavizado y una respuesta progresiva para afinar cerca del centro. Si tocas los mandos, el piloto automático se desconecta, como en un avión.

En el cristal se proyectan tres marcas: la retícula (hacia dónde apunta el morro), el círculo **⊕** (hacia dónde se mueve la nave) y el rombo **◇** (la guía de ascenso). Para volar a mano, basta con mantener la retícula sobre el rombo.

## Qué aplica de la unidad

- **Varios canales combinados.** Gestos (MediaPipe), voz (Web Speech API) y teclado acaban todos en la misma *intención* (`DESPEGAR`, `CORTAR_MOTOR`…), que ejecuta una sola función.
- **La interfaz separada de la lógica.** `interprete.js` convierte texto en intención sin depender del micrófono ni de la pantalla, así que se puede probar con texto escrito.
- **Estados visibles.** El panel del asistente muestra siempre `IDLE`, `LISTENING`, `PROCESSING`, `CONFIRMATION_REQUIRED`, `EXECUTED` o `ERROR`, y enseña la transcripción de lo que se ha oído.
- **Confianza y confirmaciones.** Si la voz se reconoce con menos de 0,80 de confianza, la nave pregunta antes de actuar. Las acciones peligrosas (cortar el motor, reiniciar) se confirman siempre.
- **Gestos estables.** Un gesto solo cuenta con una confianza de al menos 0,70 y tras verse 4 fotogramas seguidos. Así se evitan acciones por parpadeos del modelo.
- **Privacidad.** La cámara y el micrófono solo se piden si el usuario los marca, y se explica qué se hace con cada uno. Las imágenes se analizan en el navegador y no se guardan. El teclado es siempre la alternativa manual.
- **Feedback.** Avisos en pantalla y por voz (síntesis de voz), sonido del motor y vibración de la cámara según la potencia.

## Vistas y escenario

Todo lo que se ve sale de datos reales:

- **La lanzadera** son los modelos 3D oficiales de la NASA (orbitador, tanque externo y acelerador sólido), montados con sus medidas reales: 56 m de altura total y la cabina a 38 m sobre la base de los aceleradores. Las llamas brillan con posprocesado: los aceleradores dan un chorro anaranjado y los motores principales de hidrógeno, uno casi transparente con discos de Mach que en el vacío apenas se ve. El humo forma la nube de la plataforma y la columna blanca del ascenso, y las piezas se sueltan y caen.
- **El Centro Espacial Kennedy**: alrededor de la plataforma 39A real (28,608° N, 80,604° O) el suelo son imágenes de satélite de Esri, en seis niveles de detalle (de 25 cm por píxel junto a la plataforma hasta toda Florida), proyectadas sobre la esfera terrestre. Encima está el complejo 39A de la época de la lanzadera: la losa con la zanja de llamas; la plataforma de lanzamiento móvil, con sus huecos de escape y los mástiles de cola; la torre de servicio, con grúa, pararrayos, la pasarela de la tripulación con la «sala blanca» y la capucha sobre el tanque; la estructura de servicio giratoria; y el depósito de agua. En sus coordenadas reales están el Edificio de Ensamblaje de Vehículos (160 m, con la bandera y el logotipo de la NASA) y unos 400 edificios reales levantados en 3D con datos de OpenStreetMap, además de unos 25.000 árboles plantados donde la imagen de satélite muestra bosque. El sol proyecta sombras y los materiales reflejan el cielo.
- **La Tierra** usa las imágenes Blue Marble de la NASA. Un shader propio dibuja el relieve, la luz del día, las sombras de las nubes, las luces de las ciudades en el lado nocturno, el reflejo del sol solo sobre el agua, la neblina azul del borde y el tono anaranjado del terminador. Encima van una capa de nubes y el halo de la atmósfera.
- **El espacio**:
  - La Vía Láctea y estrellas de colores.
  - El sol, que deslumbra en el vacío.
  - La Luna, a su distancia y tamaño reales.
  - Venus, Júpiter y Marte, que desde órbita baja se ven como puntos brillantes.
  - Satélites reales de la NASA en 3D, a su tamaño real (Hubble, Landsat 8, CloudSat, TDRS y GOES), en órbitas cercanas a la de llegada. El cristal marca el más cercano con su nombre y distancia.
  - Decenas de satélites lejanos que cruzan el cielo como puntos de luz.
  - La Estación Espacial Internacional (modelo de la NASA), que espera en la órbita de llegada.
- **Cabina 3D**, como la cubierta de vuelo de la lanzadera: seis ventanas delanteras, dos en el techo y dos traseras; nueve pantallas (las cinco del centro muestran vuelo, actitud, mando, motor y órbita); cientos de interruptores de palanca en 3D en el salpicadero, el panel de techo y los paneles laterales; paneles de avisos sobre la visera; teclado de los ordenadores en la consola central; disyuntores en el techo; puesto de popa; asiento del piloto; y una palanca y un acelerador que se mueven con las órdenes. Está cerrada por todos lados.
- **Cámara exterior** (V): por defecto, desde el oeste y con el lomo del orbitador de frente. Muestra la telemetría como en las retransmisiones.

**Créditos:**

- Modelos 3D: NASA (dominio público).
- Tierra: NASA Blue Marble y Black Marble.
- Imágenes de satélite: Esri, Maxar, Earthstar Geographics.
- Edificios: © colaboradores de OpenStreetMap (licencia ODbL).
- Vía Láctea y Luna: ejemplos de Three.js.

## Estructura

```
index.html            HUD, paneles de la interfaz natural y pantalla de inicio
css/estilos.css
js/main.js            une las piezas y contiene el bucle del juego
js/nave.js            física del vuelo, fases de la lanzadera y mando fly-by-wire
js/guiado.js          guía de ascenso y piloto automático
js/escena.js          une el mundo 3D, las cámaras, la luz y el posprocesado
js/atmosfera.js       shader del cielo
js/tierra.js          planeta con shader propio, nubes y atmósfera
js/terreno.js         imágenes de satélite alrededor de la plataforma 39A
js/vegetacion.js      árboles 3D plantados según la imagen de satélite
js/plataforma.js      plataforma de lanzamiento móvil y torre de servicio
js/edificios.js       Edificio de Ensamblaje de Vehículos, Centro de Control y plataforma 39B
js/modelos.js         carga de los modelos 3D de la NASA
js/cohete.js          lanzadera montada con los modelos de la NASA, llamas y piezas que se sueltan
js/humo.js            humo del despegue y estela (una sola nube de partículas)
js/explosion.js       bola de fuego, destello y humo cuando la nave se destruye
js/plasma.js          plasma incandescente de la reentrada
js/cabina.js          interior 3D de la cabina
js/pantallas.js       dibujo de las pantallas del salpicadero
js/espacio.js         Vía Láctea, Luna, planetas, satélites y Estación Espacial Internacional
modelos/              modelos 3D de la NASA (lanzadera, estación y satélites)
datos/                edificios del Centro Kennedy (OpenStreetMap)
js/interfaz.js        HUD del cristal, telemetría y paneles del asistente
js/sonido.js          motor y síntesis de voz
js/entrada/
  interprete.js       texto → intención
  asistente.js        estados y confirmaciones
  voz.js              reconocimiento de voz
  gestos.js           seguimiento de manos y gestos
  teclado.js
  raton.js            mirar alrededor y mover la cámara exterior
```

## Física

- La Tierra tiene su tamaño real y la gravedad sigue la ley de Newton. La densidad del aire baja con la altura y el rozamiento depende de la velocidad.
- La lanzadera pesa unas 2.100 t y vuela en tres fases:
  1. Aceleradores sólidos junto a los motores principales: 30 MN de empuje, una relación empuje/peso de 1,5 al despegar.
  2. Motores principales alimentados por el tanque externo: 6,8 MN.
  3. Maniobra orbital con el orbitador solo.

  Los aceleradores se sueltan al agotarse. El tanque externo se suelta al apagar los motores principales ya en órbita. El ordenador de vuelo limita la aceleración a 3 G, como en la lanzadera real.
- Si se vuela de lado a mucha presión dinámica (presión dinámica × ángulo de ataque por encima de 350 kPa·grados), la estructura se rompe. El panel avisa a partir de 150.
- **Guía de ascenso.** Empieza a inclinarse a 300 m, cuando la presión dinámica aún es baja. Con los aceleradores sigue un programa de giro gravitatorio, y con el tanque externo calcula el cabeceo en cada instante para llegar a unos 135 km sin caer. Mientras el aire es denso, no deja que el morro se separe mucho de la trayectoria. El piloto automático apaga los motores cuando el perigeo supera los 125 km.

Simulado con el piloto automático:

- Max Q de unos 35 kPa.
- Separación de los aceleradores a los 114 s, a 37 km.
- Separación del tanque externo hacia los 9,5 minutos.
- Órbita de 135 × 124 km, sin gastar el combustible de maniobra.

Un piloto que solo pulsa W/S para seguir el rombo también llega a órbita sin romper la nave.

### Reentrada

Para volver hay que frenar: se apunta hacia atrás (O), se enciende el motor hasta que el perigeo baja a la atmósfera y se pone la nave de panza (I), con el morro 40° por encima de la trayectoria, como la lanzadera real. Al bajar de unos 90 km a 7,5 km/s, el aire se comprime delante de la nave y forma plasma. Por fuera se ve una envoltura incandescente y una estela; por dentro, las ventanas se tiñen de naranja, la cabina tiembla y el aire ruge.

- El calentamiento sigue √densidad · velocidad³.
- De panza, el orbitador frena con toda su superficie inferior y sus alas lo sostienen en aire fino. Así el calor máximo ronda 0,8 (en la unidad del juego) hacia los 78 km.
- Si se entra de morro, el calor llega a 4 y la nave se desintegra.
