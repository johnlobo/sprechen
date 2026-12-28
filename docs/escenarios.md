# Escenarios a medida

Desde la v0.24.0 (2026-12-23). El alumno describe una situación real y la ensaya con el tutor.

## Recorrido
1. **Hablar → «Crear mi situación».** Un cuadro de texto en español (hasta 600 caracteres), con 3 ejemplos para tocar.
2. **Ficha.** La IA devuelve título, quién es el tutor, situación, 3-4 objetivos y 8 expresiones útiles (alemán, español y 🔊).
   Se puede pedir otra versión o cambiar la descripción. Nada se guarda hasta pulsar «Guardar y empezar».
3. **Conversación.** La pantalla actual (`Talk.svelte`), con los objetivos a la vista y las expresiones en un desplegable.
4. **Final.** Objetivos cumplidos y correcciones, que entran en el banco de errores como las de cualquier conversación.
5. **Mis situaciones.** Las guardadas salen en Hablar para repetirlas o borrarlas.

## Nivel
El tutor se adapta al subnivel del alumno en el curso (A1.1-B1.2), con las mismas reglas que en las lecciones. Se puede
cambiar en la ficha. Los 4 escenarios fijos usan hoy siempre reglas de A1-A2: pasan a usar también el subnivel.

## Servidor (sigue sin estado)
- `POST /api/escenario` `{situacion, subnivel}` → `{titulo, descripcion, rol_tutor, objetivos, expresiones}`. JSON validado, un
  reintento y longitudes limitadas. Solo con OpenRouter o, si falla, Gemini: el modelo local no da calidad suficiente para esto.
- `/api/chat` y `/api/correct` aceptan `ficha`, validada con los mismos límites, y la convierten en la estructura que ya usan las
  lecciones (`rol_tutor`, `objetivos`, `vocabulario`, `subnivel`).
- La descripción del alumno se trata como datos: las reglas de idioma, longitud y nivel las pone siempre el servidor.

## Datos
Colección nueva `scenarios`: `owner`, `titulo`, `situacion`, `subnivel`, `ficha` (json), fechas. Cada usuario solo ve, crea y borra
las suyas. En `conversations.scenario` se guarda `mio:<id>` (cabe en los 40 caracteres). `conversations` gana `title`, para que el
historial conserve el nombre aunque se borre la situación.

## Privacidad
La voz no sale del servidor (Vosk). La descripción y el texto de la conversación sí van a OpenRouter (o a Gemini si OpenRouter falla), como ya ocurre con el tutor.
La pantalla avisa de no poner nombres de clientes ni datos confidenciales.

## Pruebas
Servidor: validación de la ficha, límites, reintento, nivel correcto en el prompt. Web: crear, repetir, borrar, historial y móvil.

## Fuera de esta versión
Compartir situaciones entre usuarios, adjuntar documentos, varios interlocutores y cronómetro.
