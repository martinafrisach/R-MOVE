# Observatorio R-MOVE (dashboard)

**Dashboard del proyecto**, publicado en GitHub Pages.
Todas las cifras salen del **clustering** del notebook 03 (la regresión se usa como comprobación) y del notebook 04 (análisis por barrios).
Tiene tres modos:

1. **El relato** — scrollytelling: mapa coroplético de municipios (límites ICGC, sin teselas) a pantalla completa, con tarjetas que pasan por encima, anotaciones sobre el mapa, leyenda por paso y barra de progreso. Recorrido: un día normal → avería R1 (13/05/2024) → huelga general (17/03/2025) → huelgas anunciadas (redistribución por barrios) → una sola línea (averías de una línea, sección 4.6 del notebook 03) → cuánto dura → quién lo sufre (alternativa en transporte público).
2. **Planificador** — une los antiguos «¿Y si…?» y «Mi municipio» en una herramienta de gestión. Mapa a pantalla completa y panel lateral: tipo de incidencia (pestañas), línea, duración y, opcionalmente, un municipio (buscador o clic en el mapa).
   - **Sin municipio (vista de red, para quien gestiona):** viajes perdidos, municipios afectados, cuántos no tienen alternativa y orden de magnitud de autobuses para cubrirlos; lista «Dónde actuar primero» (primero los municipios sin alternativa, después por viajes perdidos) con la acción recomendada (lanzadera, reforzar la alternativa o informar); descarga del plan en CSV y enlace para compartir el escenario.
   - **Con municipio:** pestaña «Este escenario» (impacto, acción recomendada y rutas alternativas dibujadas sobre el mapa) y pestaña «Perfil del municipio» (posición en el índice, los tres escenarios, historial de los días de caos, cómo llegar a Barcelona y vulnerabilidad social).
   - Enlazable: `#planificador?tipo=huelga&linea=todas&mun=08307&vista=perfil`. Los enlaces antiguos `#simulador?…` y `#municipio/08006` redirigen aquí.
3. **Laboratorio** — gráficos con el titular de la conclusión: casos (días de caos y averías de una línea: mapa del día, grupos, líneas, serie con el rango normal, tramos frente a su rango normal), validaciones (placebo y cuánto dura), qué lo explica (distancia, grupos y mapa de calor por alternativa) y método y límites.

## Uso

```bash
# 0) Todo de una vez: ejecuta los notebooks 03, 04 y 05, genera el JSON y valida (recomendado)
python scripts/actualizar_dashboard.py
# 1) Solo generar el JSON del observatorio (lee los resultados exportados por los notebooks 03 y 04; no recalcula modelos)
python src/dashboard-v2/build_observatorio.py
# 1b) Solo una vez: cartografía de los mapas (municipios de la provincia de Barcelona y perímetro de Cataluña, ICGC; requiere shapely y pyproj)
python src/dashboard-v2/build_contorno.py
# 2) Servir el repositorio desde la raíz y abrir http://localhost:8000/src/dashboard-v2/
python -m http.server 8000
# 3) Validar y empaquetar para GitHub Pages (lo mismo que hace el workflow)
python src/dashboard-v2/build_pages.py --check
python src/dashboard-v2/build_pages.py
```

Enlaces directos: `#relato`, `#planificador`, `#planificador?mun=08006&vista=perfil`, `#laboratorio`.

## Datos

- Entrada: `data/processed/rmove/resultados/dashboard_resultados.json` (notebook 03, celda B.8: resultados del clustering, incluido el efecto según la alternativa en transporte público, las averías de una línea, la comparación con la regresión de la sección B.6 y el tamaño de la muestra), `data/processed/rmove/resultados/barrios_resultados.json` (notebook 04, anexo B.4: mismos días y método que el 03; efecto hacia barrios con y sin estación, ida y vuelta, averías de una línea y contraste) y `conectividad_municipios.parquet` (alternativa de cada municipio, GTFS).
- Salida: `data/processed/rmove/observatorio/observatorio.json` (el navegador solo lee este fichero, `municipios_mapa.geojson` y la red de Rodalies `railway-network.geojson` de esta carpeta).
- No hay cifras copiadas a mano: si cambia un notebook, `python scripts/actualizar_dashboard.py` lo propaga todo.
- **Motorización y renta** (notebook 05, opcional): `observatorio/vulnerabilidad.json` (por municipio: turismos por 1.000 hab., renta neta por persona, turismos por hogar, conductores y nivel bajo/medio/alto según los terciles de los dependientes) y `observatorio/vulnerabilidad_resumen.json` (regresión, robustez, efecto por día y terciles). Fuentes: DGT 2023–2025, INE Padrón 2023–2025 e INE ADRH 2023–2024.
- **Cambio de medio al bus** (notebook 06, opcional): `observatorio/bus_cambio_medio.json` (validaciones del bus de gestión indirecta del AMB, sin TMB: efecto del corte de Gavà de 2023 por corredor y por línea, persistencia, rescate, días de caos, tendencia de la R2 Sud 2023–2025, oferta y carga de las exprés y comparación de corredores). Si no está, `build_observatorio.py` pone `hay_bus: false` y el dashboard se ve como antes. Son **validaciones, no viajeros**, y los resultados solo se muestran para el corredor de la R2 Sud (Castelldefels, Gavà y Viladecans).

## Motorización y renta: dónde aparece

- **Relato**, paso «¿Quién lo sufre?»: barras de los dependientes por terciles de motorización.
- **Planificador**, vista de red, «Más datos del escenario»: viajes de los dependientes con pocos coches y viajes perdidos.
- **Planificador**, municipio → «Perfil del municipio» → «Vulnerabilidad social»: motorización y renta del municipio, su nivel y la lectura.
- **Laboratorio → Qué lo explica**: terciles de motorización y renta, regresión ponderada y comprobaciones de robustez. **Método y límites**: decisión de datos y limitación.

## Cambio de medio (bus): dónde aparece

- **Relato**, paso «¿Adónde fue la gente?» (después de «Una sola línea»): efecto del corte de Gavà en las validaciones del bus del corredor a Barcelona, barras por línea y validaciones de más al día. Paso «¿Cuánto dura?»: una línea con la persistencia en el bus. Paso «Cuando falla siempre…» (después de «¿Quién lo sufre?»): bus, viajes a Barcelona y tren del corredor, 2023 frente a 2025.
- **Planificador**, municipio de la R2 Sud con una incidencia que corta la R2 Sud: recuadro «Bus exprés AMB» con lo observado en Gavà y las líneas del municipio. Vista de red: etiqueta «+ exprés AMB» en esos municipios y acción de reforzar las exprés.
- **Laboratorio → Cambio de medio** (`#laboratorio/bus`): el corte de Gavà (corredores, líneas, día a día, rescate), los días de caos sin efecto en el bus, la tendencia, la oferta y la carga de las exprés, los viajes y la comparación de corredores. **Método y límites**: sección «Cambio de medio: el bus» y sus limitaciones.

## Demo «R-MOVE en operación»

Maqueta de cómo funcionaría R-MOVE como herramienta para preparar y activar los planes alternativos de transporte cuando falla Rodalies. Se abre con el botón «Demo: R-MOVE en operación» de la cabecera (`demo.html`, con `demo.js` y `demo.css`). Tiene cuatro pestañas, cada una con su enlace directo:

- **Sala de seguimiento** (`#sala`), operativo: la incidencia en curso, el avance del plan frente al límite de 90 minutos, el estado de las estaciones y el mapa del corte, la flota de las concesionarias, la ocupación de las exprés, el registro de actuaciones y los avisos a los ayuntamientos.
- **Plan alternativo** (`#plan`), táctico: se eligen línea, tramo, tipo de incidencia, inicio y días, y se calcula el plan (viajes expuestos y perdidos, adónde irán los viajeros, rutas de bus y municipios por atender). Se descarga en CSV.
- **Evaluación** (`#evaluacion`), estratégico: indicadores por línea y periodo, recuperación tras un corte largo y coste por viaje de cada medida.
- **Fichas municipales** (`#ficha?mun=<código INE>`): una ficha por municipio para su ayuntamiento, con por qué es vulnerable, un día de corte hora a hora, cómo le fue en cada incidencia, sus alternativas, qué debe hacer y quién se queda sin plan B.

- **Ficticio** (en `demo_data.json`, y solo ahí): la incidencia, sus horas y actuaciones, los indicadores en tiempo real (validaciones, ocupación, flota), el reparto de viajeros entre modos, las reglas para dimensionar las rutas, el perfil horario y la evaluación por línea, la recuperación y el coste de las medidas.
- **Real**, leído de `observatorio.json` y de la red de Rodalies: los municipios, su grupo, distancia, viajes y alternativa; los viajes perdidos y la acción de cada municipio (misma regla que el Planificador); el efecto de cada incidencia por municipio; la subida del bus del AMB en el corte de Gavà; el efecto de la avería de la R2 Sud en los barrios con estación (notebook 04), y la motorización y la posición en el índice del Observatorio. Los nombres de los barrios de cada estación están en `demo_data.json` (`estaciones_barrio`, sacados del Geoportal), porque `observatorio.json` no los trae.
- Respecto a los mockups originales: no hay índice de vulnerabilidad combinado (se muestra la posición real en el índice del Observatorio), ni códigos de ruta, ni concesionarias o declaraciones con nombre propio.
- `demo.js` repite `coefMunicipio`, `simular` y `accionGestion` de `observatorio.js`: si cambian allí, hay que cambiarlas también aquí.

## Simulador: cómo calcula

Viajes perdidos = viajes de un día normal × coeficiente del escenario (totales sobre los municipios dependientes). Los coeficientes son los efectos del clustering.

| Escenario | Dependientes | Cercanos y con metro/FGC |
|---|---|---|
| Avería sin aviso | Coeficiente de la R1 el 13/05/2024 (dependientes de la R1). Otras líneas: **extrapolado** (se avisa). Dependientes con otra línea: efecto del grupo ese día. | Efecto del grupo el 13/05 |
| Huelga general | Coeficiente por línea del 17/03/2025 | Efecto del grupo el 17/03 |
| Huelga anunciada | Media por línea del 26/03 y el 01/04/2025 | Media del grupo |

Duración > 1 día: no observado. Se da un rango entre «solo el primer día» y «N × primer día».

## Trabajo futuro

- **Índice de vulnerabilidad combinado** (dependencia, alternativa, motorización y renta): el rango actual sigue siendo el efecto medio en los días de caos.
- **Vida media de una disrupción** (Montcada 2024, Gavà 2023): en los viajes se muestra la evidencia cualitativa; en el bus del AMB, la persistencia del corte de Gavà está en *Laboratorio → Cambio de medio*.
- **Flujos animados** entre municipios y barrios (última prioridad de la propuesta).
