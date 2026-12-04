"""Genera el JSON del observatorio R-MOVE (dashboard).

Lee los ficheros que ya exporta el análisis (no recalcula ningún modelo):
  - data/processed/rmove/resultados/dashboard_resultados.json  (notebook 03: resultados del clustering por municipios)
  - data/processed/rmove/resultados/barrios_resultados.json         (notebook 04: barrios con y sin estación)
  - data/processed/rmove/conectividad_municipios.parquet     (alternativa en transporte público por municipio)
Opcional (si existen, el observatorio los muestra; los genera el notebook 05):
  - data/processed/rmove/observatorio/vulnerabilidad.json          (motorización y renta por municipio)
  - data/processed/rmove/observatorio/vulnerabilidad_resumen.json  (modelo, robustez y terciles)
Opcional (lo genera el notebook 06):
  - data/processed/rmove/observatorio/bus_cambio_medio.json        (cambio de medio al bus del AMB: Gavà, Montcada,
                                                                    días de caos, tendencia del R2 Sud y corredores)
  Si existe, se copia tal cual en "bus" (sin recalcular nada) y "hay_bus" es true.

Salida: data/processed/rmove/observatorio/observatorio.json

Uso, desde la raíz del repositorio:  python src/dashboard-v2/build_observatorio.py
Para ejecutar antes los notebooks y comprobarlo todo:  python scripts/actualizar_dashboard.py
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parents[2]
DATA = RAIZ / "data" / "processed" / "rmove"
SALIDA = DATA / "observatorio" / "observatorio.json"

FECHA_AVERIA = "2024-05-13"
FECHA_HUELGA = "2025-03-17"
FECHAS_ANUNCIADA = ["2025-03-26", "2025-04-01"]

# Evidencia sobre la duración (vida media): event study por municipios (notebook 03) e incidencia larga por barrios (notebook 04).
DURACION = {
    "dia_siguiente": "En los cuatro días de caos, al día siguiente los viajes vuelven a la normalidad (días +1 a +3 sin caída).",
    "pendiente": "La curva de vida media día a día (Montcada 2024, Gavà 2023) está pendiente de calcular.",
}


def fmt_pct(x):
    return f"{x:+.1f}".replace(".", ",").replace("-", "−") + " %"


def num(x, d=2):
    if x is None:
        return None
    x = float(x)
    if not math.isfinite(x):
        return None
    return round(x, d)


def requerir(condicion, mensaje):
    """Validación de entradas que no se desactiva con python -O (a diferencia de assert)."""
    if not condicion:
        raise ValueError(mensaje)


def coef(efecto, ic_inf, ic_sup, p, observado=True, fuente=""):
    return {"efecto": num(efecto), "ic_inf": num(ic_inf), "ic_sup": num(ic_sup),
            "p": num(p, 4), "observado": observado, "fuente": fuente}


BUS_CLAVES = {
    "gava": ("periodo", "grupos", "lineas", "serie_diaria", "vs_antes", "vs_despues", "persistencia",
             "persistencia_exceso", "rescate"),
    "montcada": ("periodo", "metodo_principal", "comparacion_anios"),
    "tendencia_r2s": ("demanda", "indice_mensual", "oferta_y_demanda_expres", "cambios_oferta", "carga_grupo",
                      "carga_lineas", "viajes"),
}
LIMITACIONES_BUS = [
    "Bus (notebook 06): son validaciones, no viajeros (un transbordo bus-bus cuenta dos veces), y solo del bus de "
    "gestión indirecta del AMB: no están TMB ni el bus interurbano de la Generalitat.",
    "Bus: en el Barcelonès Nord hay validaciones desplazadas (se cargan otro día) que dejan sin datos válidos el "
    "corredor de la R1 en días clave.",
    "Bus: un solo corte largo analizable (Gavà, 2023) y cuatro corredores para comparar: es una comparación descriptiva.",
    "Bus: asociación, no causalidad. Sin datos de viajeros de Rodalies no se puede descartar que parte del cambio al "
    "bus venga del coche.",
]


def leer_bus():
    """Resultados del notebook 06 para el navegador, o None si no se ha ejecutado."""
    path = DATA / "observatorio" / "bus_cambio_medio.json"
    if not path.exists():
        return None
    bus = json.loads(path.read_text(encoding="utf-8"))
    for bloque, claves in BUS_CLAVES.items():
        requerir(bloque in bus, f"bus_cambio_medio.json no trae '{bloque}': vuelve a ejecutar el notebook 06 (B.4)")
        for k in claves:
            requerir(k in bus[bloque], f"bus_cambio_medio.json no trae '{bloque}.{k}': vuelve a ejecutar el notebook 06")
    for k in ("dias_caos", "corredores", "incidencias_registro", "ruido_diario"):
        requerir(k in bus, f"bus_cambio_medio.json no trae '{k}': vuelve a ejecutar el notebook 06")
    requerir(any(g["corredor"] == "R2S" and g["tipo"] == "a Barcelona" for g in bus["gava"]["grupos"]),
             "bus_cambio_medio.json: falta el grupo «R2 Sud · a Barcelona» en gava.grupos")
    return bus


def main():
    res = json.loads((DATA / "resultados" / "dashboard_resultados.json").read_text(encoding="utf-8"))
    inc = {i["fecha"]: i for i in res["incidencias"]}
    for f in [FECHA_AVERIA, FECHA_HUELGA, *FECHAS_ANUNCIADA]:
        requerir(f in inc, f"Falta la incidencia {f} en dashboard_resultados.json")

    f_barrios = DATA / "resultados" / "barrios_resultados.json"
    requerir(f_barrios.exists(), "Falta barrios_resultados.json: ejecuta el notebook 04 hasta el final (anexo B.4)")
    res_barrios = json.loads(f_barrios.read_text(encoding="utf-8"))
    averias = res.get("averias", [])

    conect = pd.read_parquet(DATA / "conectividad_municipios.parquet")
    requerir("alternativa" in res, "dashboard_resultados.json no trae 'alternativa': vuelve a ejecutar el notebook 03 (B.8)")

    # ------------------------------------------------------------------ coeficientes del simulador
    def grupos_de(fecha):
        return {g["grupo"]: g for g in inc[fecha]["grupos"]}

    def lineas_de(fecha):
        return {x["linea"]: x for x in inc[fecha]["lineas_dependientes"]}

    # Avería sin aviso: corte de una línea. Observado solo en la R1 (13/05/2024).
    r1 = lineas_de(FECHA_AVERIA)["R1"]
    g_av = grupos_de(FECHA_AVERIA)
    averia = {
        "dependiente_linea_cortada": coef(r1["efecto_pct"], r1["ic_inf"], r1["ic_sup"], r1["p_valor"],
                                          True, "Dependientes de la R1, avería 13/05/2024"),
        "dependiente_otra_linea": coef(g_av["dependientes"]["efecto_pct"], g_av["dependientes"]["ic_inf"],
                                       g_av["dependientes"]["ic_sup"], g_av["dependientes"]["p_valor"],
                                       True, "Todos los dependientes, 13/05/2024 (incluye líneas que funcionaban)"),
        "cercanos": coef(*(g_av["cercanos"][k] for k in ("efecto_pct", "ic_inf", "ic_sup", "p_valor")),
                         True, "Cercanos sin metro/FGC, 13/05/2024"),
        "metro_fgc": coef(*(g_av["metro_fgc"][k] for k in ("efecto_pct", "ic_inf", "ic_sup", "p_valor")),
                          True, "Con metro/FGC, 13/05/2024"),
        "lineas_observadas": ["R1"],
    }

    # Huelga general (como el 17/03/2025): coeficiente por línea de los dependientes.
    def coef_medio(vals, fuente):
        """Media de efecto e IC de varios días; p conservador (el mayor)."""
        n = len(vals)
        return coef(sum(v["efecto_pct"] for v in vals) / n, sum(v["ic_inf"] for v in vals) / n,
                    sum(v["ic_sup"] for v in vals) / n, max(v["p_valor"] for v in vals), True, fuente)

    def tabla_huelga(fechas, etiqueta):
        lin = [lineas_de(f) for f in fechas]
        grp = [grupos_de(f) for f in fechas]
        return {
            "lineas": {clave: coef_medio([x[clave] for x in lin], f"Dependientes de {clave}, {etiqueta}")
                       for clave in lin[0]},
            "grupos": {g: coef_medio([x[g] for x in grp], f"Grupo {g}, {etiqueta}")
                       for g in ("dependientes", "cercanos", "metro_fgc")},
        }

    huelga = tabla_huelga([FECHA_HUELGA], "huelga 17/03/2025")
    anunciada = tabla_huelga(FECHAS_ANUNCIADA, "media de las huelgas 26/03 y 01/04/2025")

    casos_barrios = res_barrios["barrios"]
    for caso in ("Todos los días de caos", "Huelga 17/03/2025", "Avería 13/05/2024", "Huelga 26/03/2025", "Huelga 01/04/2025"):
        requerir(any(b["caso"] == caso for b in casos_barrios), f"barrios_resultados.json no trae el caso «{caso}»")
    duracion = dict(DURACION)
    larga = res_barrios.get("duracion_incidencia_larga")
    if larga:
        y, mth, dd = larga["fecha"].split("-")
        duracion["incidencia_larga"] = (f"{larga['caso']} ({dd}/{mth}/{y}): {fmt_pct(larga['total'])} en el análisis por barrios, "
                                        + ("no significativo" if larga["p"] >= 0.05 else "significativo")
                                        + ". La gente se adapta: el efecto se diluye en pocos días.")

    tipos = [
        {"id": "averia", "nombre": "Avería sin aviso", "detalle": "Corte de una línea todo el día, sin tiempo para organizarse (como la R1 el 13/05/2024).",
         "requiere_linea": True, "coeficientes": averia, "referencia": [FECHA_AVERIA],
         "barrios": [b for b in casos_barrios if b["caso"].startswith("Avería")]},
        {"id": "huelga", "nombre": "Huelga general", "detalle": "Toda la red con servicios mínimos y gran afectación (como el 17/03/2025).",
         "requiere_linea": False, "coeficientes": huelga, "referencia": [FECHA_HUELGA],
         "barrios": [b for b in casos_barrios if b["caso"] == "Huelga 17/03/2025"]},
        {"id": "anunciada", "nombre": "Huelga anunciada", "detalle": "Huelga conocida con antelación: la gente se adapta (media del 26/03 y el 01/04/2025).",
         "requiere_linea": False, "coeficientes": anunciada, "referencia": FECHAS_ANUNCIADA,
         "barrios": [b for b in casos_barrios if b["caso"] in ("Huelga 26/03/2025", "Huelga 01/04/2025")]},
    ]

    # ------------------------------------------------------------------ municipios
    vuln_path = DATA / "observatorio" / "vulnerabilidad.json"
    vulnerabilidad = json.loads(vuln_path.read_text(encoding="utf-8")) if vuln_path.exists() else {}
    resumen_path = DATA / "observatorio" / "vulnerabilidad_resumen.json"
    vuln_resumen = json.loads(resumen_path.read_text(encoding="utf-8")) if resumen_path.exists() else None

    base = {m["codigo"]: m for m in inc[FECHA_AVERIA]["municipios"]}
    municipios = []
    for codigo, m in base.items():
        efectos = {}
        for f, i in [*inc.items(), *((a["fecha"], a) for a in averias)]:
            x = next((y for y in i["municipios"] if y["codigo"] == codigo), None)
            if x is not None:
                efectos[f] = {"efecto": num(x["efecto_pct"]), "p": num(x["p_valor"], 4)}
        c = conect.loc[codigo] if codigo in conect.index else None
        alt = None
        if c is not None:
            alt = {
                "clase": c["alternativa"],
                "mejor": None if pd.isna(c["mejor_alt"]) else c["mejor_alt"],
                "t_alt": num(c["t_alt"], 0),
                "t_rodalies": num(c["t_rodalies"], 0),
                "penalizacion": num(c["penalizacion"], 0),
                "salidas_h_alt": num(c["salidas_h_alt"], 1),
                "salidas_h_rodalies": num(c["salidas_h_rodalies"], 1),
            }
        vals = [e["efecto"] for f, e in efectos.items() if f in inc and e["efecto"] is not None]   # solo días de caos
        municipios.append({
            "codigo": codigo, "nombre": m["nombre"], "grupo": m["grupo"],
            "lineas": m["lineas"].split("+"), "lineas_clave": m["lineas"],
            "dist_km": num(m["dist_km"], 1), "lat": m["lat"], "lon": m["lon"],
            "viajes_referencia": num(m["viajes_referencia"], 0),
            "efectos": efectos,
            "efecto_medio": num(sum(vals) / len(vals)) if vals else None,
            "alternativa": alt,
            "vulnerabilidad": vulnerabilidad.get(codigo),
        })

    # Índice de vulnerabilidad (provisional): efecto medio en los 4 días de caos. Rango 1 = más vulnerable.
    orden = sorted([m for m in municipios if m["efecto_medio"] is not None], key=lambda m: m["efecto_medio"])
    for i, m in enumerate(orden, 1):
        m["rango_vulnerabilidad"] = i

    bus = leer_bus()

    # ------------------------------------------------------------------ resto (relato y laboratorio)
    incidencias = []
    for i in inc.values():
        incidencias.append({k: i[k] for k in ("fecha", "titulo", "tipo", "descripcion", "tramo", "lineas", "lectura",
                                              "grupos", "perdidos", "serie", "banda_normal", "tramos",
                                              "lineas_dependientes", "evento")})

    # Efecto según la alternativa en transporte público (clustering, notebook 03)
    alternativa = [{"grupo": a["grupo"], "dia": a["dia"], "municipios": a["municipios"], "efecto": num(a["efecto_pct"]),
                    "ic_inf": num(a["ic_inf"]), "ic_sup": num(a["ic_sup"]), "p": num(a["p_valor"], 4)}
                   for a in res["alternativa"]]

    salida = {
        "version_esquema": 2,
        "fuente": res["fuente"],
        "periodo": res["periodo"],
        "respuesta": res["respuesta"],
        "kpis": res["kpis"],
        "conclusiones": res["conclusiones"],
        "tipos": tipos,
        "municipios": municipios,
        "incidencias": incidencias,
        "averias": [{k: a[k] for k in a if k != "municipios"} for a in averias],
        "barrios_averias": res_barrios.get("averias", []),
        "barrios_contraste": res_barrios.get("contraste"),
        "grupos": res["grupos"],
        "distancia": res["distancia"],
        "evento": res["evento"],
        "placebo": res["placebo"],
        "barrios": casos_barrios,
        "perdidos_media": res["perdidos_media"],
        "comparacion_metodos": res["comparacion_metodos"],
        "muestra": res["muestra"],
        "alternativa": alternativa,
        "duracion": duracion,
        "metodo": res["metodo"] | ({"barrios": "Por barrios (notebook 04): " + res_barrios["metodo"] + "."}
                                   if res_barrios.get("metodo") else {}),
        "limitaciones": res["limitaciones"] + ([
            "Motorización y renta: asociación entre 62 municipios, no causalidad. Los turismos se registran en el domicilio "
            "del titular (algunas flotas de empresa) y no sabemos qué parte de cada municipio viaja en tren."
        ] if vuln_resumen else []) + (LIMITACIONES_BUS if bus else []),
        "hay_vulnerabilidad": bool(vulnerabilidad),
        "vulnerabilidad_resumen": vuln_resumen,
        "hay_bus": bus is not None,
        "bus": bus,
    }
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_text(json.dumps(salida, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"OK · {SALIDA.relative_to(RAIZ)} · {len(municipios)} municipios · {len(tipos)} escenarios · "
          f"{len(incidencias)} días de caos · {len(averias)} averías de una línea · "
          f"{'con' if bus else 'sin'} cambio de medio al bus")


if __name__ == "__main__":
    main()
