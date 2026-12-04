# R-MOVE · El efecto dominó de Rodalies en la movilidad

R-MOVE mide cuánto se reducen los viajes hacia Barcelona cuando Rodalies sufre una incidencia grave (averías y huelgas), en qué municipios y en qué barrios. Cruza los datos de movilidad de Telefónica con el registro de incidencias y con la oferta de transporte público de cada municipio. El resultado es un análisis reproducible y un dashboard, el **Observatorio**, pensados para quien planifica la respuesta a una incidencia: dónde actuar primero y con qué.

Desarrollado para **Telefónica Tech** en el Mobile Data Challenge 2026.

**Observatorio (dashboard): <https://martinafrisach.github.io/R-MOVE/>**

## Resultados clave

Periodo analizado: enero de 2023 – agosto de 2025. Todas las cifras son agregadas y salen de los notebooks 03, 04 y 05.

- **Solo deja de viajar quien no tiene alternativa.** En los 4 días de caos analizados, los 35 municipios que dependen de Rodalies (a 20 km o más de Barcelona y sin metro ni FGC) hacen un **−6,2 % de viajes a Barcelona** (intervalo del 95 %: −8,8 % a −3,3 %), unos **4.400 viajes menos al día**. Los municipios con metro o FGC no cambian, y los cercanos caen un poco (−2,2 %).
- **Cuanto más lejos, más impacto:** +0,2 % a menos de 15 km, −5,4 % entre 15 y 30 km y −7,3 % a más de 30 km.
- **Depende de dónde falla el tren.** En la avería del 13/05/2024 cae la línea cortada (Maresme R1, −13,5 %; Osona R3, −28 %). En la huelga del 17/03/2025 caen casi todos los corredores (−8,9 %). En las huelgas anunciadas el efecto es menor y desigual.
- **No basta con que haya muchos viajeros afectados.** La avería del 05/06/2025, la mayor del registro oficial entre los días analizables, duró menos de dos horas por la tarde y no redujo los viajes (0,0 %). Lo que hace caer la movilidad es quedarse sin tren para ir.
- **Una avería de una sola línea también cuenta** si la deja sin servicio normal durante horas: −11,6 % en los dependientes de la R2 Sud (02/05/2023) y −10,3 % en los de la R4 Nord (22/11/2024).
- **La caída se concentra en los barrios de Barcelona con estación de Rodalies:** −14,6 % de los viajes de los dependientes hacia esos barrios, frente a −4,5 % hacia el resto. Con aviso previo, parte de la gente cambia de destino.
- **El efecto dura un día:** al día siguiente los viajes vuelven a la normalidad.
- **Quien tiene menos coche lo nota más.** Entre los dependientes, el tercio con menos turismos por habitante cae un −7,1 %. La renta no marca diferencias.

## Dashboard: el Observatorio

Una web estática con tres modos:

- **Relato:** recorrido guiado sobre el mapa de municipios. Va de un día normal a los días de caos, las averías de una línea, adónde fue la gente (el bus del AMB en el corte de Gavà), cuánto dura el efecto y quién lo sufre.
- **Planificador:** simulador de incidencias. Se elige el tipo (avería sin aviso, huelga general o huelga anunciada), la línea, la duración y, si se quiere, un municipio. Muestra los viajes perdidos, los municipios afectados, cuáles no tienen alternativa, una lista de dónde actuar primero (lanzadera, reforzar la alternativa o informar) y el perfil de cada municipio. En los municipios de la R2 Sud indica también las líneas de bus exprés del AMB. El plan se puede descargar en CSV y compartir con un enlace.
- **Laboratorio:** cada caso con sus gráficos, las validaciones (placebos y comparación con la regresión), qué explica el impacto, el cambio de medio al bus del AMB en la R2 Sud (*Laboratorio → Cambio de medio*) y el método con sus limitaciones.

Desde la cabecera se abre también la **Demo «R-MOVE en operación»**: una maqueta de cómo se usaría R-MOVE para preparar y activar los planes alternativos de transporte (sala de seguimiento, plan alternativo, evaluación y fichas municipales). Mezcla datos reales del Observatorio con datos ficticios de operación, separados en `demo_data.json`.

No tiene cifras escritas a mano: todo sale de los resultados que exportan los notebooks 03 a 06 (salvo los datos ficticios de la Demo). Se puede ver en línea en el enlace de arriba o en local (ver [Cómo ejecutarlo](#cómo-ejecutarlo)). Detalle técnico: [`src/dashboard-v2/README.md`](src/dashboard-v2/README.md).

## Datos

> **Los datos de movilidad son propiedad de Telefónica Tech y no se incluyen en este repositorio por confidencialidad.** Tampoco se incluyen sus derivados en parquet. Se comparten aparte, en una [carpeta de Google Drive de acceso restringido](https://drive.google.com/drive/folders/11yZ-7nVN6X3M1jrC575gSMeeTqP1MWx-?usp=sharing): hay que solicitar acceso y el equipo aprueba cada solicitud. En el repositorio solo están los resultados agregados que muestra el Observatorio.

| Fuente | Uso | Origen |
|---|---|---|
| Movilidad de Telefónica (Smart Steps) | Viajes diarios entre municipios y entre municipios y barrios de Barcelona, 2023–2025 | Telefónica Tech, Mobile Data Challenge 2026 (confidencial) |
| Registro oficial de incidencias | Excluir de la referencia los días con incidencias | Generalitat de Catalunya, por solicitud de información pública |
| Ranking de incidencias graves | Elegir los días de caos | Elaborado por el equipo a partir de noticias de prensa |
| Catálogo de incidencias R-MOVE | Primera aproximación (notebook 02) | Elaborado por el equipo |
| GTFS de Rodalies, FGC, AMB y bus interurbano | Alternativa en transporte público de cada municipio | Operadores de cada red, descargados del archivo de Transitland (versiones de marzo de 2025) |
| Límites municipales | Mapas | Institut Cartogràfic i Geològic de Catalunya (ICGC) |
| Parque de vehículos, Padrón y renta | Motorización y renta por municipio | DGT e INE |
| Meteorología | Descartar días de lluvia | Open-Meteo |

Qué ficheros hacen falta, su esquema y dónde colocarlos: [`data/README.md`](data/README.md).

## Metodología

1. **Integración.** El notebook 01 valida la calidad de los datos de Telefónica (nulos, duplicados, fechas, coherencia geográfica, regla de privacidad) y prepara los viajes diarios de cada municipio hacia Barcelona. Cada municipio se clasifica según si tiene Rodalies, la distancia a Barcelona y la alternativa en transporte público (GTFS): **dependientes**, **cercanos** o **con metro/FGC**. Los municipios sin estación de Rodalies forman el grupo de **control**.
2. **Referencia de un día normal.** Se usan solo días «limpios»: laborables sin festivos, verano, eventos, mal tiempo ni incidencias en el registro oficial. Cada año, estos días se agrupan en 4 tipos con K-means según el volumen del grupo de control y la época del año. El día normal de un grupo es la mediana de sus viajes en los días limpios del mismo tipo.
3. **Detección del efecto.** Para cada día de incidencia: efecto = (viajes del grupo ÷ su día normal) ÷ (lo mismo para el control) − 1. Es una diferencia en diferencias: descuenta lo que le pasa a todo el mundo ese día (tiempo, estacionalidad).
4. **Incertidumbre y validación.** Cada día limpio se trata como un falso día de incidencia (placebo) para medir el ruido; de ahí salen el valor p y el intervalo. Como comprobación se usa una regresión de diferencias en diferencias con efectos fijos, que da la misma dirección y significación.

**Asociación, no causalidad demostrada.** El método mide cuánto se apartan los viajes de lo esperado el día de la incidencia, frente a municipios que no tienen Rodalies. Las validaciones refuerzan que el efecto es del tren: la caída se concentra en las líneas cortadas y en los barrios con estación, y los días anteriores no muestran nada. Aun así, es una asociación temporal, y los datos no identifican el medio de transporte. Detalle completo en el notebook 03 y en *Laboratorio → Método y límites*.

## Casos de estudio

Están en [`notebooks/03_impacto_municipios.ipynb`](notebooks/03_impacto_municipios.ipynb) (por municipios) y [`notebooks/04_impacto_barrios.ipynb`](notebooks/04_impacto_barrios.ipynb) (por barrios). También se pueden ver en *Laboratorio → Casos* del Observatorio.

| Fecha | Incidencia | Tipo | Sección del notebook 03 |
|---|---|---|---|
| 13/05/2024 | Robo de cobre en Montcada | Avería sin aviso (día de caos) | 1.1 y 4.4 |
| 17/03/2025 | Huelga de Rodalies | Huelga (día de caos) | 1.2 y 4.4 |
| 26/03/2025 | Huelga de 24 horas | Huelga anunciada (día de caos) | 4.1–4.3 |
| 01/04/2025 | Huelga de 24 horas | Huelga anunciada (día de caos) | 4.1–4.3 |
| 02/05/2023 | Incendio del enclavamiento de Gavà (R2 Sud) | Avería de una sola línea | 4.6 |
| 22/11/2024 | Robo de cobre entre Sabadell y Terrassa (R4 Nord) | Avería de una sola línea | 4.6 |
| 05/06/2025 | Tren detenido entre Pl. Catalunya y Bif. Vilanova | Contraste: avería corta por la tarde | 4.5 |

## Cómo ejecutarlo

Hace falta **Python 3.12 o superior**. Las versiones de las librerías están fijadas en `requirements.txt` y las semillas aleatorias del análisis también, así que se obtienen exactamente las mismas cifras.

### Sin datos: ver los resultados

- **Dashboard:** en línea, en el enlace de arriba.
- **Notebooks:** se guardan ya ejecutados, así que GitHub los muestra con todas sus tablas y gráficos.

Para ver el dashboard en local:

```bash
git clone https://github.com/martinafrisach/R-MOVE.git
cd R-MOVE
python -m http.server 8000         # http://localhost:8000/src/dashboard-v2/  (el mapa necesita Internet)
```

No hay un conjunto de datos sintético: sin los datos de Telefónica no se pueden volver a ejecutar los notebooks.

### Con los datos reales: ejecutar todo el análisis

**1. Instalar** (una sola vez)

```bash
python -m venv .venv
.venv\Scripts\activate             # Windows  (Mac/Linux: source .venv/bin/activate)
pip install -r requirements.txt
```

**2. Colocar los datos.** Solicita acceso a la [carpeta `data` de Google Drive](https://drive.google.com/drive/folders/11yZ-7nVN6X3M1jrC575gSMeeTqP1MWx-?usp=sharing), descárgala y cópiala en la raíz del repo, con las mismas rutas. La lista de ficheros está en [`data/README.md`](data/README.md). Después, comprueba que no falta nada:

```bash
python scripts/datos.py comprobar
```

**3. Ejecutar.** Un solo comando comprueba los datos de cada notebook y ejecuta del 01 al 06 en orden, guardándolos ya ejecutados. Después regenera el dashboard, lo valida y muestra qué cifras han cambiado. Si no están los CSV originales de Telefónica pero sí `movilidad_municipios.parquet`, se salta el 01. El 06 es opcional: si faltan los datos del AMB, se salta con un aviso y el dashboard usa el último `bus_cambio_medio.json`.

```bash
python scripts/actualizar_dashboard.py --desde 01   # todo (≈ 10 min con los CSV originales)
python scripts/actualizar_dashboard.py              # solo del 03 al 06, los que alimentan el dashboard
```

**4. Ver el resultado.** Los notebooks se abren con `jupyter lab` (o en VS Code, con el intérprete de `.venv`). El dashboard regenerado se ve con `python -m http.server 8000`.

Tests y validación:

```bash
python -m unittest src.analysis.test_rmove_general
python src/dashboard-v2/build_pages.py --check
```

## Estructura del repositorio

```
R-MOVE/
├── notebooks/                                Análisis, en orden de ejecución
│   ├── 01_calidad_y_preparacion_datos        Calidad de los datos de Telefónica y preparación de la movilidad
│   ├── 02_exploracion_y_referencia_mediana   Patrones de movilidad y primera referencia (mediana)
│   ├── 03_impacto_municipios                 Análisis principal: efecto por municipio, línea y día
│   ├── 04_impacto_barrios                    Efecto por barrio de destino en Barcelona
│   ├── 05_vulnerabilidad_motorizacion_renta  Relación del efecto con la motorización y la renta
│   └── 06_cambio_medio_bus                   Cambio de medio al bus del AMB (validaciones) en la R2 Sud
├── src/
│   ├── analysis/                             Funciones del notebook 02 (catálogo de incidencias y mediana), con test
│   └── dashboard-v2/                         Observatorio: web (HTML, JS, CSS) y scripts que generan sus datos
├── scripts/
│   ├── actualizar_dashboard.py               Ejecuta los notebooks, regenera y valida el dashboard
│   └── datos.py                              Comprueba qué datos hay y qué se puede ejecutar
├── data/
│   ├── README.md                             Datos necesarios, esquema y dónde colocarlos
│   ├── raw/                                  Datos originales (no están en Git)
│   └── processed/rmove/                      En Git solo están los resultados agregados y la conectividad (GTFS)
├── .github/workflows/deploy-dashboard.yml    Instala y prueba el proyecto; valida y publica el Observatorio
├── requirements.txt                          Dependencias con versiones fijadas
└── CONTRIBUTING.md                           Cómo trabaja el equipo en el repositorio
```

## Limitaciones y próximos pasos

### Limitaciones
- **Datos diarios de todos los medios de transporte:** no identifican el tren ni la hora, así que se mide cuántos viajes dejan de hacerse, no el cambio de medio. El notebook 06 lo aproxima con las validaciones del bus del AMB (gestión indirecta, sin TMB), solo para el corredor de la R2 Sud.
- **Pocos días de caos válidos (4)** y algunas líneas con pocos municipios (R3, R2 Nord): sus márgenes de error son amplios. Las averías de una sola línea se miden en solo 4 municipios cada una.
- **El registro oficial** solo recoge incidencias con más de 10.000 viajeros afectados, y solo su primer día: los días limpios pueden contener incidencias menores.
- **El control** (municipios sin Rodalies) puede notar el caos de forma indirecta, por ejemplo por el tráfico: el efecto real podría ser algo mayor.
- **Los municipios muy pequeños quedan fuera**, porque los flujos de menos de 15 viajes se publican como 0.
- **Los viajes perdidos son una aproximación** (efecto medio × volumen de un día normal). El simulador extrapola a líneas y duraciones no observadas, y lo indica en cada caso.
- **Motorización y renta:** asociación entre 62 municipios, no causalidad.
- **La clasificación por alternativa en transporte público y la asignación de estaciones a municipios** (`conectividad_municipios.parquet`, `estaciones_rodalies_municipio.csv`) se calcularon a partir de los GTFS en una versión anterior del análisis. El código actual las lee, pero no las regenera.

### Integración en el entorno de Telefónica
- **Nuevos meses de datos:** añadir los CSV mensuales en `data/raw/telefonica/AAAA-MM/`, borrar `data/processed/telefonica/movilidad_municipios.parquet` para que el notebook 01 lo regenere, ampliar el periodo (`INICIO`, `FIN`) en la sección A.1 del notebook 03 y ejecutar `python scripts/actualizar_dashboard.py --desde 01`.
- **Nuevas incidencias:** añadir su fecha en `DIAS_CAOS` (incidencias de toda la red) o en `AVERIAS_LINEA` (una sola línea), en la sección A.1 del notebook 03, y actualizar el registro oficial de incidencias. El dashboard se regenera con los resultados nuevos.
- **Publicación:** el Observatorio es una web estática. `python src/dashboard-v2/build_pages.py` genera en `dist/dashboard-pages` una carpeta que se puede servir desde cualquier servidor web o desde el entorno interno de Telefónica.

### Próximos pasos
- **Datos horarios** de Telefónica y validaciones de billetes (T-mobilitat), para separar el tren de los demás medios y medir el efecto por franja horaria.
- **Más incidencias** a medida que se acumulen datos, para reducir los márgenes de error por línea.
- **Otras líneas y ciudades:** el método solo necesita la movilidad diaria hacia una ciudad central, un registro de incidencias y la oferta de transporte (GTFS). Habría que adaptar los grupos de municipios, las líneas (`LINEAS`) y el código de la ciudad central (`BCN_CODE`).
- **Índice de vulnerabilidad combinado** (dependencia del tren, alternativa, motorización y renta) y **curva de duración** del efecto en los cortes largos.

## Equipo y contacto

Equipo 202_E (Universitat Pompeu Fabra):

- Martina Frisach Perona (Project Manager)
- Anna Vilacís Sala
- Marc Vidal Mensa
- Bernat Sivill
- Mònica Díaz Morros

Contacto: martina.frisach01@estudiant.upf.edu

Cómo trabaja el equipo en el repositorio (ramas, notebooks y datos): [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Anexo: correspondencia con el plan de proyecto (WBS)

| ID | Entregable | Dónde está |
|---|---|---|
| 1.1 | Base de datos integrada de movilidad | `notebooks/01_calidad_y_preparacion_datos.ipynb`, [`data/README.md`](data/README.md), `scripts/datos.py` |
| 1.2 | Análisis de anomalías de movilidad | `notebooks/02` a `06` (el 06, cambio de medio al bus), `src/analysis/` |
| 1.3 | Dashboard interactivo | `src/dashboard-v2/`, `scripts/actualizar_dashboard.py`, `.github/workflows/deploy-dashboard.yml` |
| 1.4 | Casos de estudio | Notebook 03 (secciones 1, 4.4–4.6), notebook 04 y notebook 06 (corte de Gavà en el bus del AMB); *Laboratorio → Casos* y *Laboratorio → Cambio de medio* del Observatorio |
| 1.5 | Documentación y presentación final | Este README, [`data/README.md`](data/README.md), [`CONTRIBUTING.md`](CONTRIBUTING.md), [`src/dashboard-v2/README.md`](src/dashboard-v2/README.md). |
