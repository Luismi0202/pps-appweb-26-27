"""Resumen del análisis de dependencias (vulnerabilidades + licencias).

Lee los JSON de `pip-audit` y de `pip-licenses`, escribe una tabla Markdown
(para $GITHUB_STEP_SUMMARY) y aplica la política del proyecto:

- Una vulnerabilidad conocida en las dependencias de **producción** → falla.
- Las de **pruebas** se informan, pero no bloquean (no se despliegan).
- Una licencia *copyleft* fuerte (GPL / AGPL) en producción → falla, porque
  obligaría a publicar el código con esa licencia.

Uso:
    python tests/ci/resumen_dependencias.py \
        --produccion audit-prod.json --pruebas audit-test.json \
        --licencias licencias-prod.json >> "$GITHUB_STEP_SUMMARY"

Devuelve 0 si se cumple la política y 1 si no. Solo librería estándar.
"""
from __future__ import annotations

import argparse
import json
import re
import sys

COPYLEFT = re.compile(r"\b(A?GPL|GNU (Affero )?General Public)", re.IGNORECASE)


def vulnerables(ruta: str | None) -> tuple[int, list[dict]]:
    """Devuelve (nº de paquetes auditados, paquetes con vulnerabilidades)."""
    if not ruta:
        return 0, []
    datos = json.load(open(ruta, encoding="utf-8"))["dependencies"]
    return len(datos), [d for d in datos if d.get("vulns")]


def tabla_vulnerables(paquetes: list[dict]) -> None:
    print("| Paquete | Versión | Vulnerabilidades | Corregido en |")
    print("|---------|---------|-----------------:|--------------|")
    for p in paquetes:
        ids = sorted({v["id"] for v in p["vulns"]})
        arreglos = sorted({f for v in p["vulns"] for f in v.get("fix_versions", [])})
        print(f"| `{p['name']}` | {p['version']} | {len(ids)} ({', '.join(ids[:3])}{'…' if len(ids) > 3 else ''}) "
              f"| {', '.join(arreglos[-2:]) or 'sin versión corregida'} |")
    print()


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--produccion", required=True, help="JSON de pip-audit de requirements.txt")
    ap.add_argument("--pruebas", help="JSON de pip-audit de requirements-test.txt")
    ap.add_argument("--licencias", help="JSON de pip-licenses del entorno de producción")
    a = ap.parse_args()

    n_prod, v_prod = vulnerables(a.produccion)
    n_test, v_test = vulnerables(a.pruebas)
    licencias = json.load(open(a.licencias, encoding="utf-8")) if a.licencias else []
    prohibidas = [x for x in licencias if COPYLEFT.search(x.get("License", ""))]
    ok = not v_prod and not prohibidas

    print(f"### {'✅' if ok else '❌'} Análisis de dependencias\n")
    print("| Comprobación | Paquetes | Resultado |")
    print("|--------------|---------:|-----------|")
    print(f"| Vulnerabilidades en producción (`requirements.txt`) | {n_prod} | "
          f"{'✅ ninguna' if not v_prod else f'❌ {len(v_prod)} paquete(s) vulnerable(s)'} |")
    if a.pruebas:
        print(f"| Vulnerabilidades en pruebas (`requirements-test.txt`) | {n_test} | "
              f"{'✅ ninguna' if not v_test else f'⚠️ {len(v_test)} paquete(s) (no bloquea)'} |")
    if a.licencias:
        print(f"| Licencias copyleft (GPL/AGPL) en producción | {len(licencias)} | "
              f"{'✅ ninguna' if not prohibidas else f'❌ {len(prohibidas)}'} |")
    print()

    if v_prod:
        print("**Producción – paquetes vulnerables:**\n")
        tabla_vulnerables(v_prod)
    if v_test:
        print("**Pruebas – paquetes vulnerables (no bloquean):**\n")
        tabla_vulnerables(v_test)
    if prohibidas:
        print("**Licencias no permitidas:** " + ", ".join(f"`{x['Name']}` ({x['License']})" for x in prohibidas) + "\n")

    if licencias:
        print("<details><summary>Inventario de licencias de producción</summary>\n")
        print("| Paquete | Versión | Licencia |")
        print("|---------|---------|----------|")
        for x in sorted(licencias, key=lambda x: x["Name"].lower()):
            print(f"| {x['Name']} | {x['Version']} | {x['License']} |")
        print("\n</details>\n")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
