"""Resume uno o varios informes JUnit XML en una tabla Markdown.

En GitHub Actions se manda a $GITHUB_STEP_SUMMARY para que el resultado de
cada tipo de test (backend, frontend, end-to-end) se vea en la página de la
ejecución, sin abrir los logs:

    python tests/ci/resumen_junit.py "Backend" resultados-backend.xml >> "$GITHUB_STEP_SUMMARY"

Lee el formato JUnit que generan pytest (--junitxml) y Node
(--test-reporter=junit). Sin dependencias: solo la librería estándar.
"""
from __future__ import annotations

import sys
import xml.etree.ElementTree as ET


def casos(ruta: str):
    raiz = ET.parse(ruta).getroot()
    for caso in raiz.iter("testcase"):
        if caso.find("skipped") is not None:
            estado = "omitido"
        elif caso.find("failure") is not None or caso.find("error") is not None:
            estado = "fallo"
        else:
            estado = "ok"
        nombre = caso.get("name", "?")
        clase = caso.get("classname", "")
        yield (f"{clase}::{nombre}" if clase else nombre), estado, float(caso.get("time") or 0)


def main() -> int:
    # El resumen lleva emojis (✅/❌): UTF-8 siempre, también en Windows (cp1252).
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    titulo, rutas = sys.argv[1], sys.argv[2:]
    todos = [c for r in rutas for c in casos(r)]
    ok = sum(1 for _, e, _ in todos if e == "ok")
    fallos = [n for n, e, _ in todos if e == "fallo"]
    omitidos = sum(1 for _, e, _ in todos if e == "omitido")
    tiempo = sum(t for _, _, t in todos)

    icono = "✅" if not fallos else "❌"
    print(f"### {icono} {titulo}\n")
    print("| Total | Pasan | Fallan | Omitidos | Tiempo |")
    print("|------:|------:|-------:|---------:|-------:|")
    print(f"| {len(todos)} | {ok} | {len(fallos)} | {omitidos} | {tiempo:.1f} s |\n")
    if fallos:
        print("**Tests que fallan:**\n")
        for nombre in fallos:
            print(f"- `{nombre}`")
        print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
