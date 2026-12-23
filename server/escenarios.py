"""Situaciones a medida (docs/escenarios.md): la ficha que genera la IA y su validación.

La ficha se guarda en PocketBase y vuelve desde el navegador en cada petición, así que se valida siempre: lo que sale
de aquí tiene la misma forma que el ejercicio de conversación de una lección."""

SUBNIVELES = ("A1.1", "A1.2", "A2.1", "A2.2", "B1.1", "B1.2")
MAX_SITUACION = 600
MAX_OBJETIVOS, MAX_EXPRESIONES = 4, 8


def _text(v, limit: int, name: str) -> str:
    if not isinstance(v, str) or not v.strip():
        raise ValueError(f"falta «{name}»")
    return " ".join(v.split())[:limit]


def _list(v, name: str, low: int, high: int) -> list:
    if not isinstance(v, list) or len(v) < low:
        raise ValueError(f"«{name}» necesita al menos {low}")
    return v[:high]


def clean(raw) -> dict:
    """Ficha limpia y con longitudes limitadas. ValueError si le falta algo."""
    if not isinstance(raw, dict):
        raise ValueError("la ficha no es válida")
    objetivos = []
    for i, o in enumerate(_list(raw.get("objetivos"), "objetivos", 2, MAX_OBJETIVOS), 1):
        objetivos.append({"id": f"o{i}", "texto": _text(o.get("texto") if isinstance(o, dict) else o, 160, "objetivo")})
    expresiones = []
    for x in _list(raw.get("expresiones"), "expresiones", 3, MAX_EXPRESIONES):
        if not isinstance(x, dict):
            raise ValueError("expresión no válida")
        expresiones.append({"de": _text(x.get("de"), 120, "de"), "es": _text(x.get("es"), 120, "es")})
    return {"titulo": _text(raw.get("titulo"), 80, "titulo"),
            "descripcion": _text(raw.get("descripcion"), 300, "descripcion"),
            "rol_tutor": _text(raw.get("rol_tutor"), 900, "rol_tutor"),
            "objetivos": objetivos, "expresiones": expresiones}


def subnivel(v) -> str | None:
    return v if v in SUBNIVELES else None


def as_lesson(raw, sub) -> dict:
    """La ficha con la forma que esperan los prompts de las lecciones."""
    f = clean(raw)
    return {**f, "subnivel": subnivel(sub) or "A1.2", "vocabulario": []}
