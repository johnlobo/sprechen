# Ejercicios, herramientas y formato de las lecciones

Borrador del 2026-12-19. Complementa [niveles.md](niveles.md): allí está qué se aprende; aquí, con qué
piezas se construye. Principio: **una lección o un test son solo datos**. Se cargan en un conjunto
pequeño de tipos de ejercicio y herramientas comunes, de modo que añadir contenido no exige código nuevo.

## 1. Tipos de ejercicio

| Paso | Tipo (`tipo:`) | Qué practica | Corrección |
|---|---|---|---|
| Vocabulario | `tarjeta` (de-es: tabla con 🔊, «Comprobar» (lee la palabra y muestra la traducción) y «La sabía / No la sabía»; juego de parejas con cronómetro; es-de: escribir solo las no sabidas (botones ä ö ü ß); audio→escribir) | Memoria, con artículo y plural | Autoevaluación o comparación; si sabía todas se salta la ronda de escribir; las falladas al escribir se repiten al final |
| | `articulo` (der/die/das contra reloj) | Género | Automática |
| | `emparejar` | Vocabulario nuevo | Automática |
| Gramática | `huecos` (escribir u opciones) | Conjugación, casos, terminaciones | Respuestas válidas |
| | `elegir` | Cualquier punto | Automática |
| | `ordenar` (fichas) | Posición del verbo, subordinadas | Automática, varios órdenes válidos |
| | `transformar` | Aplicar una regla | Respuestas válidas y, si no coincide, IA |
| | `tabla` (conjugación o declinación) | Paradigmas | Automática |
| | `corregir` (encontrar y corregir el error) | Detectar fallos típicos | Respuestas válidas y IA |
| Lectura y audio | `texto` (palabras tocables + preguntas) | Comprensión lectora | Automática |
| | `escuchar` (pregunta o dictado, audio de Piper) | Comprensión oral, ortografía | Automática, tolerante con diéresis. En las lecciones, dictado generado (ver «Oír y hablar») |
| Hablar y escribir | `repetir` (escuchar y decir) | Pronunciación, fluidez | Vosk + comparación palabra a palabra (generado, ver «Oír y hablar») |
| | `responder` (respuesta oral corta) | Producción guiada | IA |
| | `conversacion` (tutor con objetivos) | Hablar usando lo aprendido | El tutor marca objetivos y corrige |
| | `escribir` (email, mensaje) | Expresión escrita | IA con rúbrica |

Los tests (inicial, de subnivel y de nivel) son listas de estos mismos ejercicios con puntuación.

## 2. Herramientas comunes

| Herramienta | Para qué |
|---|---|
| **Formato de contenido** | Un fichero YAML por lección en `content/`, validado contra un esquema (sección 4) |
| **Un componente por tipo** | El mismo componente sirve en todos los niveles |
| **Corrector común** | Normaliza (mayúsculas, `ae` = `ä`, `ss` = `ß`, espacios, puntuación final), compara con las respuestas válidas y solo entonces pregunta a la IA |
| **Diccionario compartido** (`content/lexico/`) | Cada palabra una vez: lema, categoría, artículo, plural, traducción, nivel. Lo usan tarjetas, palabras tocables y ejercicios |
| **Etiquetas** | Nivel, tema de gramática y palabras en cada ejercicio: repaso de puntos flojos, test adaptativo, estadísticas |
| **Repaso espaciado (FSRS)** | Para palabras y para temas de gramática fallados |
| **Banco de errores** | Las correcciones del tutor se convierten en ejercicios `corregir` o `huecos` con los errores reales del usuario |
| **Generador con IA + validador** | Genera los ejercicios de una unidad a partir de su ficha; se revisan y se guardan como ficheros (no se generan en directo) |
| **Caché de audio** | El audio de Piper se genera una vez por frase y se reutiliza |

## 2b. Oír y hablar (generado, sin YAML)

Cada lección tiene un paso «Oír y hablar» entre la lectura y la conversación: 3 dictados y 3 frases para
repetir, alternados y elegidos al azar en cada intento (`web/src/lib/audio.js`). No se escriben a mano: las
frases salen de lo que la lección ya enseña (ejemplos de la teoría, huecos y `elegir` con `___` resueltos,
primera solución de `ordenar` y frases de la lectura). Solo valen frases completas de 3 a 10 palabras,
sin cifras, barras, paréntesis ni rastro de español (tildes, ñ, ¿¡, «»: así quedan fuera los enunciados en
español y los nombres como Sofía, que no se pueden adivinar al oído ni los reconoce Vosk). Si una lección
tiene menos de 6, se reutilizan entre dictado y repetir.

- **Dictado:** se oye con Piper (también 🐢 más despacio, sin límite de veces) y se escribe; vale si coinciden
  las palabras sin mirar mayúsculas, ä/ae… ni puntuación. Se muestra la frase con las palabras falladas.
- **Repetir:** se ve la frase, se oye y se dice; Vosk en streaming la transcribe y se marcan las palabras
  reconocidas (subsecuencia común más larga). Vale si falla como mucho una palabra o el 30 %; se puede repetir
  y cuenta si algún intento vale. «Ahora no puedo hablar» salta los que queden en la lección sin contar
  para la nota.
- **Pista para Vosk:** el navegador manda la frase esperada (`frases` en `/ws/stt`) y Vosk la usa como gramática,
  más `[unk]` para lo que no encaja (se ve como «…»). Medido con voces españolas sintéticas leyendo alemán: 30 % de
  palabras acertadas sin pista y 98 % con ella, sin aceptar otras frases. En el banco de errores van la frase correcta
  y la errónea, para que elija la que de verdad se ha dicho.
- **Micrófono** (`web/src/lib/mic.js`, también en la conversación): «¡Habla ahora!» solo sale cuando ya llega sonido
  (el micrófono tarda en abrirse y antes se perdían las primeras palabras), y tras «He terminado» se graban 0,35 s más.
- No entran en el repaso de fallos antes de la conversación.

## 2b bis. Responder: respuestas orales cortas

Paso «Responde en voz alta» (`pasos.hablar`), entre «Oír y hablar» y la conversación: 3 preguntas por lección,
escritas a mano, que se contestan de viva voz (`web/src/ex/Responder.svelte`).

```yaml
  hablar:
    - id: r1
      tipo: responder
      pregunta: "Wo wohnst du?"               # se lee en voz alta y se muestra
      es: "¿Dónde vives?"                     # tras «¿Qué significa?»
      pide: "Di en qué ciudad vives."         # siempre visible
      modelo: "Ich wohne in Madrid."          # tras «Ver un ejemplo»; también orienta a la IA
```

- **Transcripción:** mientras se habla se ve lo que va oyendo Vosk; al terminar, TinyASR transcribe la grabación entera
  (`preciso` en `/ws/stt`, 1-4 s) y ese es el texto que cuenta. Con la voz real de un alumno español (21 frases) falló el
  17 % de las palabras, y Vosk sin pista el 46 %. Si TinyASR falla, tarda más de 10 s o no oye nada (le pasa con un «Ja»
  suelto), vale lo de Vosk. Escribe lo que suena («mochte» por «möchte»).
- **Lo mal oído no es un error:** la IA «corrige» «mochte» aunque se le pida que no. Por eso el servidor compara palabra a
  palabra (`heard_as`): si la corrección solo cambia palabras por otras que suenan casi igual para un hispanohablante, no hay
  error; si hay además uno de verdad, al banco va la frase ya sin lo mal oído (`leida`). Los cambios de terminación,
  artículo, auxiliar o participio nunca se dan por mal oídos. Las cifras se pasan a palabras antes de corregir y
  no se alarga una respuesta corta correcta («In Madrid.»). El prompt no se tocó a propósito: cada frase añadida sobre la
  pronunciación hacía que la IA dejara pasar errores de verdad («ich habe gefahren»).
- **Corrección:** `POST /api/responder` pregunta a la IA si la
  respuesta contesta (`responde`) y cómo se diría bien (`corregida`, `explicacion`). A la IA solo le llega el texto.
- **Nota:** acierto si algún intento contesta a la pregunta, aunque tenga errores. Si la IA falla, se puede repetir la
  corrección o seguir sin que cuente. «Ahora no puedo hablar» salta también los ejercicios de repetir que queden.
- Las diferencias de mayúsculas o puntuación no se corrigen: la respuesta es hablada.
- Las frases corregidas van al banco de errores (`oral_errors`). «No dije eso» las quita al momento, para cuando el
  micrófono entendió mal. No entran en el repaso de fallos antes de la conversación.
- **Al escribirlas:** solo con lo enseñado hasta esa lección, y que se puedan contestar sin deletrear (el micrófono no lo entiende).

## 2c. Repaso espaciado

Sesión diaria en `#/repaso`, con acceso desde Inicio (`web/src/lib/srs.js`, `views/Repaso.svelte`).

- **Qué entra:** el vocabulario de las lecciones terminadas; antes las palabras que no se sabían en la tabla
  de la lección (`lesson_progress.unknown`). Máximo 10 nuevas al día y 20 palabras por sesión; lo atrasado va primero.
- **Calendario:** FSRS (`ts-fsrs`), sin pasos de minutos: un fallo vuelve mañana (y se repite al final de la
  sesión solo para practicar).
- **Cómo se pregunta:** se reconoce (alemán → «¿la sabías?») hasta llevar 2 aciertos seguidos, con esperas de
  7 días como mucho; después se escribe (español → alemán, con artículo). Un fallo vuelve a reconocer.
- **Datos:** `reviews` (una fila por usuario y palabra: `due` y `state` = {card, racha}) y `review_days` (una por
  día: `done`, `correct`, `fresh`), que también cuenta para la racha.

### Gramática

- **Tema:** cada pantalla de teoría de una lección terminada, con los ejercicios que la citan (`teoria: tN`) y su pregunta
  de control. En `reviews` la clave es `gr:<lección>:<pantalla>`. Las lecciones con `repaso: true` no aportan temas.
- **Cuántos:** 3 temas nuevos al día como mucho; antes, aquellos en los que se falló algo en la lección.
- **Cómo:** un ejercicio por repaso, rotando (`state.n`). Al fallar se puede abrir la teoría y el tema vuelve mañana.
  No tiene la espera máxima de 7 días de las palabras recientes.
- **Datos:** `/api/curso` lleva la lista de temas; `GET /api/gramatica?ids=…` da la teoría y los ejercicios de la sesión.
- Si se cambia el id de una pantalla de teoría, su repaso empieza de cero.

### Banco de errores

Las correcciones del tutor (`conversations.corrections`) y las de «Responde en voz alta» (`oral_errors`, una fila por
error, con la pregunta) entran en ese mismo repaso, 5 nuevas al día como mucho entre las dos (`web/src/lib/errors.js`).
En `reviews` la clave es `err:<id de la conversación o de la fila>:<posición>`; si se borra el origen, desaparece el error.

- **Corregir:** se ve la frase como la dijo el alumno y se rellena lo que estaba mal (`huecos`), o se ordena
  (`ordenar`) si fallaba el orden, sobraba algo o cambia casi todo. Lo genera el código, sin IA.
- **Decir:** tras 2 aciertos seguidos, se dice bien en voz alta sin ver la solución (frases de hasta 12 palabras).
  Vale como en `repetir`, pero además se tiene que oír bien justo lo que estaba mal.
- **No era un error:** se descarta (`state.off`), porque a menudo el fallo es del reconocimiento de voz. En
  «Mis errores» (`#/errores`, desde Historial) se ven todos y se pueden recuperar.
- No se usan correcciones con alternativas («a / b») ni las que quedan iguales salvo mayúsculas o puntuación.

## 2d. Reglas al escribir contenido

- **Opciones:** se barajan al mostrarlas (`optionOrder` en `web/src/lib/plan.js`), así que en el YAML la correcta puede ir
  siempre la primera. Una explicación no puede decir «la primera opción».
- **Vocabulario:** la tarjeta `es-de` necesita antes la `de-es`, porque solo se escriben las palabras no sabidas en la tabla
  (el validador lo exige).
- **Tutor:** en A1 habla solo con frases principales; desde A2 (`A2_RULES` en `server/prompts.py`) usa Perfekt y, si el
  `rol_tutor` lo pide, *weil* y *dass*.

## 3. Primera fase

Seis tipos cubren el 80 % de las lecciones: `tarjeta`, `huecos`, `elegir`, `ordenar`, `texto` y
`conversacion`. Con ellos, el formato, el diccionario y el corrector se monta la unidad 1 de A1.1
completa (4 lecciones) para validar el diseño antes de generar contenido en serie.

## 4. Formato

### Decisiones

- **YAML para escribir, JSON para servir.** El YAML se lee y se revisa mejor (textos largos,
  comentarios). Al construir la imagen, un script valida todo y lo convierte a JSON para el
  frontend. Un error en el contenido hace fallar el CI, como un test.
- **El contenido vive en el repo** (`content/`), no en PocketBase: se versiona con git, se revisa en
  los commits y es igual para todos. PocketBase solo guarda el progreso de cada usuario.
- **Ids estables** en lecciones, ejercicios y palabras: el progreso y el repaso se guardan por id,
  así que corregir un texto no borra el progreso de nadie.

### Estructura de carpetas

```
content/
  lexico/a1.yaml            # diccionario, por nivel
  a1.1/u1/l1.yaml           # lección 1 de la unidad 1 de A1.1
  a1.1/u1/l2.yaml
  …
  a1.1/unidades.yaml        # títulos y objetivos de las unidades del subnivel
```

### Diccionario

```yaml
- id: frau                  # único en todo el diccionario
  de: Frau
  cat: sust                 # sust | verbo | adj | adv | prep | frase | …
  art: die
  pl: Frauen
  es: mujer; señora
  nivel: A1
- id: kommen
  de: kommen
  cat: verbo
  es: venir
  formas: {er: kommt, perfekt: ist gekommen}
  nivel: A1
- id: wie-geht-es-ihnen
  de: Wie geht es Ihnen?
  cat: frase
  es: ¿Cómo está usted?
  nivel: A1
```

### Lección

```yaml
id: a1.1-u1-l1
titulo: Hallo! Ich bin Ana.
objetivos:
  - Saludar y despedirte
  - Decir tu nombre y preguntar el de otro
vocabulario: [hallo, guten-tag, tschuess, ich, du, sie-usted, heissen, sein, name, wie]
gramatica:
  tema: sein-presente          # etiqueta del tema
  teoria:                      # pantallas cortas antes de los ejercicios (y en el botón 📖 Teoría)
    - id: t1
      titulo: "Presentarte: sein y heißen"
      texto: |                 # Markdown mínimo; las líneas seguidas son un párrafo
        Para decir quién eres tienes dos verbos …
      cabecera: ["", "sein", "heißen"]
      tabla:                   # todas las filas con las mismas columnas que la cabecera
        - ["ich", "**bin**", "**heiße**"]
      ejemplos:                # cada uno con 🔊
        - {de: "Ich bin Ana.", es: "Soy Ana."}
      ojo: "Error típico …"
      check: {pregunta: "Ich ___ Lena.", opciones: [bin, bist], correcta: 0}   # opcional
pasos:
  vocabulario:                 # tarjetas generadas del campo `vocabulario`
    - {tipo: tarjeta, modo: de-es}
    - {tipo: tarjeta, modo: es-de}
  gramatica:
    - id: e1
      tipo: huecos
      teoria: t1               # pantalla que se ofrece repasar si fallas
      texto: "Ich [bin] Ana. Und wer [bist] du?"
    - id: e2
      tipo: elegir
      pregunta: "Wie ___ Sie?"
      opciones: [heißen, heißt, heiße]
      correcta: 0
      explicacion: Con *Sie* el verbo termina en *-en*.
    - id: e3
      tipo: ordenar
      fichas: [heißt, Wie, du]
      soluciones: ["Wie heißt du?"]
  lectura:
    - id: e4
      tipo: texto
      titulo: Im Deutschkurs
      texto: |
        A: Hallo! Ich bin Lena. Wie heißt du?
        B: Hallo, Lena! Ich heiße Marco.
      preguntas:
        - {tipo: vf, enunciado: "Die Frau heißt Lena.", correcta: true}
        - {tipo: elegir, enunciado: "Wie heißt der Mann?", opciones: [Lena, Marco], correcta: 1}
  conversacion:
    - id: e5
      tipo: conversacion
      escenario: Conoces a alguien en el primer día del curso de alemán.
      rol_tutor: Lena, compañera del curso, simpática, habla despacio.
      objetivos:                       # el tutor los vigila y los marca al final
        - {id: saludar, texto: Saluda, palabras: [hallo, guten-tag]}
        - {id: nombre, texto: Di tu nombre, estructura: "ich bin / ich heiße"}
        - {id: preguntar, texto: Pregunta su nombre, estructura: "Wie heißt du?"}
```

Reglas del formato:

- `[respuesta]` marca un hueco; `[bin|bin's]` da varias respuestas válidas; `[bin; sein]` añade una
  pista (el infinitivo) que se muestra junto al hueco.
- Las etiquetas de cada ejercicio se calculan solas (nivel y tema de la lección, palabras del
  diccionario que aparecen en el texto). Un ejercicio puede añadir `etiquetas:` propias.
- Las palabras de los textos que estén en el diccionario se vuelven tocables automáticamente.

### Progreso (en PocketBase, a definir)

- `lesson_progress`: usuario, lección, paso completado, puntuación, fecha.
- `exercise_attempts`: usuario, ejercicio, acierto, respuesta, fecha (alimenta repaso y estadísticas).
- `srs_cards`: usuario, palabra o tema, estado FSRS, próxima revisión.

## Tests de paso de subnivel (`content/<subnivel>/test.yaml`)

- Cuatro secciones fijas: `horen`, `lesen`, `schreiben`, `sprechen`. Cada una tiene `grupos`, y en cada
  intento se eligen al azar `elegir` items de cada grupo, así que cada intento es distinto.
- Tipos de item: `escuchar` (`audio` que se lee en voz alta, como máximo 2 veces, y `preguntas`),
  `texto`, `elegir`, `huecos`, `redaccion` (`consigna` y `puntos`, evaluada por la IA en `/api/evaluar`)
  y `conversacion` (como en las lecciones, puntúa por objetivos cumplidos).
- Cada item lleva `tema: uN` para recomendar qué unidades repasar.
- Puntos: 1 por pregunta o hueco; redacción, 1 por punto cumplido + 1 si se entiende; conversación,
  1 por objetivo. Nota de cada sección en %, nota final = media de las cuatro.
- Aprobado con `aprobado.total` (60 %) de media y ninguna sección por debajo de `aprobado.minimo` (40 %).
- Durante el test no se muestra si aciertas. Los intentos se guardan en `test_results` tras cada item
  (se puede seguir otro día). Aprobar desbloquea el subnivel siguiente en el curso.

## Test inicial de nivel (`content/nivelacion.yaml`)

- Un bloque por subnivel (`a1.1` … `b1.2`), en orden: 4 preguntas de gramática y 1 texto o audio con dos preguntas, al azar
  (tipos `elegir`, `huecos`, `texto`, `escuchar`; sin redacción ni conversación, para que sea corto y
  sin coste de IA).
- Se empieza en A1.1 y se sube mientras se consiga al menos `umbral` (65 %: 4 de 6) de los puntos del bloque.
  «No lo sé» cuenta 0 puntos.
  El resultado es el primer bloque que no se aprueba; si se aprueban todos, B1.2.
- Cada pregunta lleva `tema: uN`, la unidad de ese subnivel donde se enseña (lo exige el validador). Revisado el 2026-12-23
  contra el curso completo: solo se pregunta lo que enseña el bloque.
- Se guarda en `test_results` con `test: nivelacion` y `sections.nivel`. Desbloquea en el curso todos
  los subniveles hasta ese, sin marcar lecciones como hechas.
- Se ofrece al entrar al curso por primera vez («¿Ya sabes algo de alemán?») y queda siempre un enlace
  «📍 Test de nivel» en el curso.
