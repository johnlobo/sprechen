"""Contenido del curso: carga y valida los YAML de content/ (ver docs/ejercicios.md).

Al arrancar se carga todo una vez; si algo no cumple el formato, el servicio no arranca y el test
`test_content_valido` falla en el CI, así que un error en una lección nunca llega a producción.
"""
import re
from pathlib import Path

import yaml

from . import config

STEPS = ("vocabulario", "gramatica", "lectura", "conversacion")
TYPES = {"tarjeta", "huecos", "elegir", "ordenar", "texto", "conversacion"}
GAP = re.compile(r"\[([^\]]+)\]")
ID = re.compile(r"^[a-z0-9][a-z0-9.-]*$")


class ContentError(ValueError):
    pass


def _fail(where: str, msg: str):
    raise ContentError(f"{where}: {msg}")


def parse_gap(raw: str) -> dict:
    """«bin|bin's; sein» -> {"answers": ["bin", "bin's"], "hint": "sein"}"""
    answers, _, hint = raw.partition(";")
    return {"answers": [a.strip() for a in answers.split("|") if a.strip()], "hint": hint.strip() or None}


def _words(s: str) -> list[str]:
    return re.sub(r"[.,!?¿¡;:«»\"]", " ", s).split()


def _check_options(where: str, ops):
    """Opciones de texto y sin repetir (una coma sin comillas en YAML parte una opción en dos)."""
    if any(not isinstance(o, str) for o in ops) or len(set(ops)) != len(ops):
        _fail(where, f"opciones repetidas o que no son texto (¿falta entrecomillar?): {ops}")


def _check_exercise(where: str, ex: dict, lex: dict):
    t = ex.get("tipo")
    for obj in [ex, *(ex.get("preguntas") or [])]:
        if obj.get("opciones"):
            _check_options(where, obj["opciones"])
    if t not in TYPES:
        _fail(where, f"tipo desconocido {t!r}")
    if t == "tarjeta":
        if ex.get("modo") not in ("de-es", "es-de"):
            _fail(where, "tarjeta necesita modo de-es o es-de")
        return
    if not ID.match(str(ex.get("id", ""))):
        _fail(where, "falta un id válido")
    if t == "huecos":
        gaps = GAP.findall(ex.get("texto", ""))
        if not gaps:
            _fail(where, "huecos sin ningún [hueco]")
        if any(not parse_gap(g)["answers"] for g in gaps):
            _fail(where, "hueco sin respuesta")
    elif t == "elegir":
        ops = ex.get("opciones") or []
        if not ex.get("pregunta") or len(ops) < 2 or not 0 <= ex.get("correcta", -1) < len(ops):
            _fail(where, "elegir necesita pregunta, 2+ opciones y correcta dentro del rango")
    elif t == "ordenar":
        fichas, sols = ex.get("fichas") or [], ex.get("soluciones") or []
        if len(fichas) < 2 or not sols:
            _fail(where, "ordenar necesita 2+ fichas y soluciones")
        tiles = sorted(w for f in fichas for w in f.split())
        for s in sols:
            if sorted(_words(s)) != tiles:
                _fail(where, f"la solución {s!r} no usa exactamente las fichas")
    elif t == "texto":
        if not ex.get("texto") or not ex.get("preguntas"):
            _fail(where, "texto necesita texto y preguntas")
        for i, q in enumerate(ex["preguntas"]):
            w = f"{where} pregunta {i + 1}"
            if q.get("tipo") == "vf":
                if not isinstance(q.get("correcta"), bool) or not q.get("enunciado"):
                    _fail(w, "vf necesita enunciado y correcta true/false")
            elif q.get("tipo") == "elegir":
                ops = q.get("opciones") or []
                if not q.get("enunciado") or len(ops) < 2 or not 0 <= q.get("correcta", -1) < len(ops):
                    _fail(w, "elegir necesita enunciado, 2+ opciones y correcta dentro del rango")
            else:
                _fail(w, "tipo de pregunta desconocido")
    elif t == "conversacion":
        if not ex.get("escenario") or not ex.get("rol_tutor"):
            _fail(where, "conversacion necesita escenario y rol_tutor")
        objs = ex.get("objetivos") or []
        if not objs or len({o.get("id") for o in objs}) != len(objs) or any(not o.get("texto") for o in objs):
            _fail(where, "conversacion necesita objetivos con id único y texto")


def load_lexicon(root: Path) -> dict:
    lex = {}
    for f in sorted((root / "lexico").glob("*.yaml")):
        for e in yaml.safe_load(f.read_text()) or []:
            where = f"{f.name} {e.get('id')}"
            if not ID.match(str(e.get("id", ""))) or not e.get("de") or not e.get("es") or not e.get("cat"):
                _fail(where, "cada palabra necesita id, de, es y cat")
            if e["id"] in lex:
                _fail(where, "id repetido")
            if e["cat"] == "sust" and e.get("art") and e["art"] not in ("der", "die", "das"):
                _fail(where, "artículo no válido")
            e["formas"] = [str(x) for x in e.get("formas") or []]
            lex[e["id"]] = e
    return lex


def _check_theory(where: str, screens) -> set:
    """Pantallas de teoría: id, titulo y algo de contenido; tabla rectangular; check como un elegir."""
    if not isinstance(screens, list):
        _fail(where, "teoria debe ser una lista de pantallas")
    ids = set()
    for t in screens:
        w = f"{where} teoria {t.get('id')}"
        if not t.get("id") or not t.get("titulo"):
            _fail(w, "cada pantalla necesita id y titulo")
        if t["id"] in ids:
            _fail(w, "id de pantalla repetido")
        ids.add(t["id"])
        if not (t.get("texto") or t.get("tabla") or t.get("ejemplos")):
            _fail(w, "la pantalla necesita texto, tabla o ejemplos")
        rows = ([t["cabecera"]] if t.get("cabecera") else []) + (t.get("tabla") or [])
        if rows and (not all(isinstance(r, list) for r in rows) or len({len(r) for r in rows}) != 1):
            _fail(w, "todas las filas de la tabla (y la cabecera) deben tener las mismas columnas")
        for e in t.get("ejemplos") or []:
            if not (isinstance(e, dict) and e.get("de") and e.get("es")):
                _fail(w, "cada ejemplo necesita de y es")
        c = t.get("check")
        if c is not None:
            _check_options(w, c.get("opciones") or [])
            ops = c.get("opciones") or []
            if not c.get("pregunta") or len(ops) < 2 or not isinstance(c.get("correcta"), int) \
                    or not 0 <= c["correcta"] < len(ops):
                _fail(w, "check necesita pregunta, 2+ opciones y correcta dentro del rango")
    return ids


def load_lesson(path: Path, lex: dict) -> dict:
    data = yaml.safe_load(path.read_text())
    sub, unit, name = path.parent.parent.name, path.parent.name, path.stem
    expected = f"{sub}-{unit}-{name}"
    where = str(path.relative_to(path.parent.parent.parent))
    if data.get("id") != expected:
        _fail(where, f"el id debe ser {expected!r}")
    if not data.get("titulo") or not data.get("objetivos"):
        _fail(where, "falta titulo u objetivos")
    for w in data.get("vocabulario") or []:
        if w not in lex:
            _fail(where, f"la palabra {w!r} no está en el diccionario")
    gram = data.get("gramatica") or {}
    if not gram.get("tema") or not gram.get("teoria"):
        _fail(where, "gramatica necesita tema y teoria")
    screens = _check_theory(where, gram["teoria"])
    pasos = data.get("pasos") or {}
    if set(pasos) - set(STEPS):
        _fail(where, f"pasos desconocidos: {set(pasos) - set(STEPS)}")
    ids = set()
    for step in STEPS:
        for ex in pasos.get(step) or []:
            _check_exercise(f"{where} {step} {ex.get('id', ex.get('tipo'))}", ex, lex)
            if "teoria" in ex and ex["teoria"] not in screens:
                _fail(where, f"{ex.get('id')}: la pantalla de teoría {ex['teoria']!r} no existe")
            if ex.get("id"):
                if ex["id"] in ids:
                    _fail(where, f"id de ejercicio repetido {ex['id']!r}")
                ids.add(ex["id"])
    if not pasos.get("conversacion"):
        _fail(where, "cada lección termina con una conversación")
    data["subnivel"] = sub.upper()
    data["unidad"] = unit
    return data


def load(root: Path | None = None) -> dict:
    """Devuelve {"lexico": {...}, "subniveles": [...], "lecciones": {id: leccion}}."""
    root = root or config.CONTENT_DIR
    lex = load_lexicon(root)
    lessons, subs = {}, []
    for sub_dir in sorted(p for p in root.iterdir() if p.is_dir() and p.name != "lexico"):
        meta = yaml.safe_load((sub_dir / "unidades.yaml").read_text())
        units = []
        for u in meta.get("unidades") or []:
            ls = [load_lesson(f, lex) for f in sorted((sub_dir / u["id"]).glob("l*.yaml"))] \
                if (sub_dir / u["id"]).is_dir() else []
            for l in ls:
                lessons[l["id"]] = l
            units.append({**u, "lecciones": [{"id": l["id"], "titulo": l["titulo"], "objetivos": l["objetivos"],
                                              "repaso": bool(l.get("repaso"))} for l in ls]})
        subs.append({"id": sub_dir.name, "nivel": meta.get("nivel"), "subnivel": meta.get("subnivel"),
                     "titulo": meta.get("titulo"), "puede_hacer": meta.get("puede_hacer"), "unidades": units})
    return {"lexico": lex, "subniveles": subs, "lecciones": lessons}


def conversation(curso: dict, lesson_id: str, ex_id: str) -> dict | None:
    """El ejercicio de conversación de una lección, con el vocabulario de la lección."""
    l = curso["lecciones"].get(lesson_id)
    if not l:
        return None
    for ex in (l["pasos"].get("conversacion") or []):
        if ex.get("id") == ex_id:
            return {**ex, "subnivel": l["subnivel"],
                    "vocabulario": [curso["lexico"][w]["de"] for w in l.get("vocabulario") or []]}
    return None
