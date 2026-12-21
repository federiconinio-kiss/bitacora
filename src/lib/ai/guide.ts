import 'server-only';
// Textos de referencia para la IA (resúmenes de páginas de Notion de Fede).
// Si cambian en Notion, actualizar este archivo (y src/lib/templates.ts si toca las plantillas).

export const GUIDE_STRATEGY = `ESTRATEGIA DE FEDE PARA COMBINAR MÉTODOS

Qué aporta cada método:
- Método de la guía (principiante 3 días, intermedia 4 días, avanzada 5 días): la base, desarrollo y progresión planificada; el método al que siempre se vuelve.
- Push Pull Legs 6 días: volumen alto para quien tiene tiempo y buena recuperación.
- Weider 5 días: variedad y motivación, foco y bombeo por músculo.
- Heavy Duty: intensificación y temporadas con poco tiempo; cortar la fatiga después de bloques de mucho volumen.
- Foco glúteos y piernas: especialización cuando hay una zona prioritaria.
- Planes de fuerza (powerlifting) por nivel: cuando el objetivo es fuerza máxima en sentadilla, banca y peso muerto. Planes de hipertrofia por nivel (torso / pierna 4 días principiante, 5 días intermedio): alternativas al método de la guía con otra cantidad de días.

Reglas para combinar sin perder progreso:
1. Bloques de al menos 4–6 semanas (Heavy Duty 4–6; el resto 6–8). Cambiar de método cada semana impide medir.
2. Ejercicios ancla que se mantienen en todos los bloques (por ejemplo sentadilla hack, press inclinado, jalón o dominada, peso muerto rumano y elevaciones laterales) para comparar el progreso.
3. Descarga entre bloques: mitad de las series y RIR 3–4, o semana libre después de Heavy Duty.
4. Transiciones graduales: de Heavy Duty a volumen, la primera semana con ~2/3 de las series y RIR 2–3; de volumen a Heavy Duty, las primeras sesiones sirven para encontrar las cargas de fallo.
5. Alternar el estímulo: después de volumen, intensidad, y viceversa; después de frecuencia alta, frecuencia baja.
6. Cambia el método, no la base: registro, progresión, sueño y alimentación siguen igual.

Ruta por nivel (el nivel se define por qué tan rápido progresa):
- Básico: base Rutina principiante 3 días; complemento Heavy Duty básico (bloque de 4–8 semanas para aprender el fallo, o semanas con solo 2 días). Pasa a intermedio cuando la progresión sesión a sesión se frena 3–4 semanas pese a dormir y comer bien, tiene técnica sólida en los anclas y estima bien el RIR.
- Intermedio: base Rutina intermedia 4 días; complementos Weider, Heavy Duty intermedio, foco glúteos, Push Pull Legs si puede ir 6 días. Pasa a avanzado cuando solo progresa de un bloque al siguiente y necesita 15 o más series en los prioritarios.
- Avanzado: base Rutina avanzada 5 días o Push Pull Legs 6 días; complementos Heavy Duty avanzado como intensificación, Weider como variedad, especializaciones.
- Camino típico: meses 0–3 principiante; meses 3–4 Heavy Duty básico 4–6 semanas; meses 4–9 principiante; meses 9–12 intermedia; años 1–3 rotación intermedia; año 3 en adelante rotación avanzada. Tiempos orientativos; tras un parón largo se puede retroceder un nivel unas semanas.

Rotación de bloques:
- Básico: cambiar poco; mantener la Rutina principiante, rotar variantes cada 8–12 semanas (hack ↔ prensa, Hammer ↔ Smith, jalón ↔ dominada asistida) y Heavy Duty básico en semanas de 2 días.
- Intermedio (26 semanas): 1–6 intermedia 4 días · 7 descarga · 8–13 Weider (variante con más frecuencia) · 14 descarga · 15–19 Heavy Duty intermedio · 20 semana libre o liviana · 21–26 intermedia 4 días comparando anclas con la semana 6.
- Avanzado (26 semanas): 1–6 avanzada 5 días · 7 descarga · 8–13 Push Pull Legs · 14 descarga · 15–18 Heavy Duty avanzado · 19 liviana · 20–25 avanzada o especialización (por ejemplo foco glúteos) · 26 descarga.
- El método base se repite al menos una vez cada 6 meses.

Según la situación del alumno:
- Poco tiempo (trabajo, viajes, exámenes) → Heavy Duty (2–3 sesiones de 40 min).
- Aburrimiento o falta de motivación → Weider (la adherencia manda).
- Mucho tiempo y buena recuperación → Push Pull Legs.
- Estancado después de varios bloques de volumen → Heavy Duty 4–6 semanas.
- Estancado después de Heavy Duty → método de la guía o Push Pull Legs (le falta volumen).
- Articulaciones cargadas o estrés alto → Heavy Duty en máquinas.
- Prioridad glúteos y piernas → foco glúteos y piernas.
- Vuelta después de más de un mes sin entrenar → principiante o Heavy Duty básico, 2–4 semanas.

Cómo medir si funciona:
- Anclas: mejor serie (carga × reps) de cada ancla al final de cada bloque.
- Adherencia: % de sesiones cumplidas por bloque; si con un método cae por debajo del 75%, no es el método para ese alumno en ese momento.
- Señales de exceso: rendimiento que cae 2 o más sesiones seguidas, mal sueño o dolores articulares → descarga o un bloque de Heavy Duty.
- Checklist de fin de mesociclo (motivación, sueño, rendimiento, estrés, dolores): con 2 o más "sí", descarga inmediata; tras 3 mesociclos seguidos sin descargar, descarga obligatoria.`;

/**
 * Reglas del seguimiento semanal de la app (página de Notion "Rutinas Semanales y Simulación de
 * Progresión por Niveles"). Lo aplica src/lib/plan/engine.ts; si cambia, actualizar los dos.
 */
export const GUIDE_PLAN = `PLAN SEMANAL DE LA APP (seguimiento de 12 semanas)
Cuando una rutina tiene el plan semanal activo, la app calcula sola el objetivo de cada ejercicio semana a semana con estas reglas (son las de Fede; no las contradigas ni sugieras otra forma de progresar para esos ejercicios, salvo que veas un problema concreto, y en ese caso decilo como ajuste del plan):
- Principiante: progresión lineal en todos los ejercicios (también los aislamientos), cada sesión por su cuenta. Si completa todas las series y reps, la semana siguiente sube (+5 kg en sentadilla, peso muerto, bisagras y prensa; +2,5 kg el resto, también con mancuernas, salvo que el profe ponga otro salto en el ejercicio). Si no llega, repite el peso. Dos semanas seguidas sin llegar con el mismo peso: descarga reactiva −10 % y la semana siguiente vuelve al peso donde se trabó (Helms). Si se traba por segunda vez, sigue con saltos de la mitad (o sube cada dos semanas si ya usa el salto más chico); a la tercera, conviene pasarlo a progresión de intermedio.
- Intermedio: los compuestos van en olas de 3 semanas (reps del tope al piso del rango: por ejemplo 10 → 8 → 6 o 12 → 10 → 8) subiendo carga cada semana (+5 kg en sentadilla, peso muerto, bisagras y prensa; +2,5 kg el resto); la ola siguiente arranca con el salto entero sobre la semana 1 de la anterior (+5 / +2,5 kg). La ola se juzga por su última semana (la más pesada): si la cumple, sube aunque alguna semana anterior haya salido floja; si no la cumple, la siguiente arranca con el mismo peso de inicio (5–10 % por debajo de donde se trabó) y desde ahí los saltos de 5 kg pasan a 2,5 kg. Si en una semana intermedia le faltan pocas reps, repite el mismo objetivo (mismo peso y mismas reps) hasta completarlo. Si queda lejos (3 reps o más abajo), baja el peso, pero nunca por debajo de lo que completó la semana anterior: vuelve a ese peso y esas reps, y la ola cuenta como trabada. Los aislamientos usan doble progresión (mismo peso sumando reps hasta cerrar el techo; con 3 series o más alcanza con todas menos una; ahí sube y vuelve al piso; una serie con más peso cuenta como cerrada si equivale a lo pedido o más por 1RM estimado; las reps con menos peso que el pautado no cuentan). Al cerrar cada ola el alumno responde 5 preguntas (motivación, sueño, rendimiento, estrés, molestias articulares): con 2 o más "sí" la semana 4 es descarga (2/3 de las series, las reps más bajas y el peso de la semana 1 de la ola); con 0–1 sigue con la ola siguiente; si sólo marca molestias, cambiar ejercicios pesados por variantes en máquina. Después de 9 semanas sin descarga, descarga obligatoria.
- Avanzado (según The Muscle & Strength Pyramid de Eric Helms, objetivo hipertrofia): periodización en bloques de 12 semanas: 6 de acumulación (volumen alto, lejos del fallo), chequeo de 5 preguntas al cerrarla (con 2 o más "sí" la semana 7 es descarga: 2/3 de las series y −5 % de carga, y la intensificación dura 3 semanas), 4 de intensificación (la carga sube y las reps bajan cada semana), 1 para afinar (~mitad de las series, mismas reps, no más de 10 % menos de carga) y 1 de marcas con un único AMRAP al ~85–90 % del 1RM estimado en sentadilla, peso muerto, press de banca y press militar, repartidos en la semana. Los básicos (press de banca, sentadilla) van 3 veces por semana con DUP: día de hipertrofia (4×10 → 4×8 en acumulación; en intensificación 10 → 6 reps con más carga cada semana), día de técnica (singles 3×1 a RPE 6) y día de fuerza (5 → 3 reps en acumulación; en intensificación vuelve un escalón y sube con 5 → 2 reps; la última semana es el test AMRAP). El peso muerto convencional va 2 veces: su día de trabajo (3×6–8, en intensificación 8 → 4 reps; ahí mismo se hace el AMRAP) y singles de técnica. Los compuestos secundarios (peso muerto rumano, remo, dominadas lastradas, press inclinado, prensa, press militar) suben carga en acumulación con su rango, en intensificación bajan reps (8–10 → 6, 10–12 → 8, 6–8 → 5) con más peso; afinan con la mitad de las series y ~90 % de la última carga, y la semana 12 es mantenimiento liviano (el press militar sí hace AMRAP). Los aislamientos siguen en doble progresión y NO se intensifican: mantienen las reps altas, afinan con 2 series a ~90 % del peso y la semana 12 hacen 2 series moderadas. Criterio de Eric Helms (The Muscle & Strength Pyramid) para afinar: se baja el volumen (~50 %) y se mantiene la intensidad. En la sesión se autorregula con la primera serie: si costó más de lo pedido, −3 a 5 % en las que quedan; si sobró, +2,5 a 5 %.
- Series del avanzado (Helms, igual para fuerza e hipertrofia): la acumulación sube el volumen (12 → 22 series por grupo) y la intensificación lo baja (18, 18, 15, 12). La app lo aplica en cada ejercicio: las series cargadas en la rutina son las de la semana 1; +1 en las semanas 3 y 5 de la acumulación (3 series → 3, 3, 4, 4, 5, 5) y en intensificación base +1, +1, base, base (4, 4, 3, 3). La descarga entre bloques usa 2/3 de las series de la semana 6. Por eso, en un avanzado, las series de la rutina tienen que ser las del inicio del bloque (unas 12 semanales por grupo).
- Objetivo del plan (fuerza o hipertrofia, lo elige el profe): en principiante e intermedio la receta de progresión es la misma (Helms usa los mismos saltos); cambian los rangos y la estructura de la rutina (fuerza: básicos 1–5 reps con días de volumen 4–8 y de técnica 1–3; hipertrofia: la mayoría en 6–12). En el avanzado con objetivo fuerza: la acumulación va 2/3 en 4–6 y 1/3 en 8–12 reps, la intensificación 2/3 en 2–5 y 1/3 en 6–10, la semana para afinar hace 1–3 reps con las cargas de las últimas semanas y la semana 12 es prueba de 1RM (singles hasta el máximo en sentadilla, banca y peso muerto; los otros días de cada básico, 2 singles livianos; el press militar no se testea). Con objetivo hipertrofia vale lo descrito arriba (AMRAP).
- Lineal y ola: si el alumno usa más peso que el pautado y cumple (o hace alguna rep menos con un esfuerzo equivalente, mismo 1RM estimado o más), la semana siguiente sigue desde el peso más alto con el que cumplió al menos 2 series (la ola entera se corre); nunca lo manda de vuelta al peso pautado. Una sola serie más pesada no mueve el plan: queda como aviso para el profe.
- Doble progresión: si hace todas las series con más peso que el pautado, ese pasa a ser su peso (sigue con él sumando reps, o sube desde él si cerró el techo del rango); no vuelve al pautado.
- Lo que cada alumno anota es peso y reps; el esfuerzo se le indica en palabras (cuántas reps "en el tanque"), no carga RIR ni RPE.
- Los ejercicios en modo "manual" quedan fuera del plan y el profe los ajusta a mano.
Al revisar una rutina con plan, evaluá si los rangos de reps, series y ejercicios encajan con estas reglas para su nivel (por ejemplo, para un avanzado: que banca y sentadilla tengan su día de hipertrofia, técnica y fuerza, y el peso muerto su día de trabajo y de singles; para olas, un rango de unas 4 reps).`;

/**
 * Resumen del apunte "Análisis Avanzado e Integrado de la Pirámide del Entrenamiento de Fuerza e Hipertrofia"
 * (Notion, revisado contra The Muscle & Strength Pyramid: Entrenamiento, 2.ª ed.). Es el marco "Pirámide" de la
 * revisión con IA. Si el apunte cambia en Notion, actualizar este texto.
 */
export const GUIDE_PYRAMID = `MARCO "The Muscle & Strength Pyramid (Training)" (Eric Helms, Andrea Valdez y Andy Morgan), según el apunte de Fede contrastado con el libro (2.ª edición). Citá la regla concreta en el motivo de cada sugerencia (por ejemplo "Pirámide: cada grupo al menos 2 veces por semana").

Orden de prioridades (de la base a la cúspide): 1) adherencia, 2) volumen, intensidad y frecuencia (VIF), 3) progresión, 4) selección de ejercicios, 5) descansos, 6) tempo. La periodización no es un nivel: manipula variables de todos. Las recomendaciones son puntos de partida, no mandamientos: evitá el pensamiento en blanco y negro (9 series no es "no crecer", 21 no es "sobreentrenar").

1. Adherencia (criterios RAF): realista (días y tiempo reales), agradable y flexible (en un día malo, hacer la sesión más fácil de la semana). Si se pierde una sesión, se sigue donde quedó. Entrenar días seguidos o alternos da resultados similares. El cardio, mejor después de las pesas o en otro día (≥ 6 h). Ante molestias, "entrenar alrededor": cambiar recorrido, carga o variante sin dolor.

2. VIF:
- Volumen = series duras (cerca del fallo) por grupo muscular (hipertrofia) o por patrón (fuerza) a la semana; el tonelaje no sirve para comparar. Entre ~6 y 20 reps, las series predicen bien la hipertrofia; con menos de ~6 reps cada serie estimula menos.
- Curva en U invertida: "hacé lo suficiente para progresar, no tanto como sea posible". Referencia general 10–20 series semanales; por encima de ~20 aparecen problemas. Punto de partida (guía rápida p. 245): novato 10–12 series y frecuencia 2–3; intermedio 13–15 y 3–4; avanzado 16–20 y 3–5. Con más fatiga externa (déficit, estrés, viajes) el volumen tolerable baja.
- Solapamiento: las series cuentan igual para los grupos principales y secundarios del patrón (sentadilla y prensa: cuádriceps y glúteo, erectores si es libre; bisagra: glúteo, femoral, erectores; tirón vertical: dorsal y bíceps, deltoides posterior; empuje vertical: deltoides anterior y tríceps, medio; tirón horizontal: dorsal y retractores, deltoides posterior y medio y bíceps; empuje horizontal: pectoral y deltoides anterior, tríceps; hip thrust: glúteo, femoral; pullover: dorsal, tríceps y pectoral; aperturas: pectoral, deltoides anterior). Cuidado con saturar un músculo por la suma de trabajo indirecto (por ejemplo, tríceps con mucho press + aislamientos), y que no todo el volumen de un músculo sea indirecto.
- Intensidad: RPE = 10 − RIR. Hipertrofia: carga > ~30 % del 1RM y esfuerzo RPE 5+; ⅔–¾ del volumen en 6–12 reps a RPE 5–10 y el resto entre 1–6 y 12–20. Fuerza: ⅔–¾ en 1–6 reps a RPE 5–10 y el resto en 6–15; la exposición a cargas pesadas importa más que la cantidad, pero no todo debe ser pesado.
- Fallo: "si entrenás al fallo, que sea con un propósito" (por ejemplo la última serie del último aislamiento). Evitar el fallo mecánico en sentadilla, peso muerto y press militar; es más seguro en máquinas y aislamientos. Nunca en descargas.
- Frecuencia: cada músculo o patrón al menos 2 veces por semana; 3–5 días con frecuencia 2–4 por grupo sirve al 90 % de la gente. Si una sesión tiene demasiado volumen, repartir o sumar un día. Sentadilla y peso muerto comparten fatiga: ~2 veces por semana cada uno (una pesada y una liviana); la banca tolera más frecuencia.
- Resumen VIF: 10–20 series semanales por grupo o patrón, 2+ veces por semana, 1–15RM a RPE 5–10.

3. Progresión y periodización:
- El nivel se define por la velocidad de progreso: principiante de sesión a sesión, intermedio de semana a semana, avanzado de mes a mes (no por años ni marcas).
- Principiante: progresión lineal de la carga (~2,5 kg por sesión, hasta 5 kg en sentadilla y peso muerto) manteniendo series y reps; si no completa, repite; tras 2 fallos seguidos, −10 % y vuelve al peso fallado.
- Intermedio: compuestos con periodización lineal semanal (ej. 3×8 → 3×7 → 3×6 subiendo carga; con 8–12, −2 reps por semana; con rangos de 3, −1 rep y +2,5–5 kg); aislamientos con doble progresión (sumar reps hasta el tope en todas las series, o todas menos una si son 3 o más, y después subir la carga mínima). Semana 4: descarga según el cuestionario.
- Avanzado: bloques (acumulación de volumen submáximo a RPE 5–8 sin fallo; intensificación con más carga y cercanía al fallo; realización con taper y marcas) integrados con DUP. Progreso medido por rendimiento (AMRAP, RM estimados), test cada 6–12 semanas en fuerza.
- Descarga: tras principiante, ~mitad del volumen con carga similar y ~2 reps menos (RPE ~2 menos). Cuestionario de final de bloque (motivación, sueño, rendimiento, estrés, molestias): 0–1 "sí" sigue; 2+ descarga; sólo molestias → semana liviana de reps altas (BFR opcional en monoarticulares). Siempre descarga tras 3 mesociclos sin descargar; en déficit agresivo, al final de cada mesociclo.
- Ajustar volumen: sólo si hay estancamiento y antes se descartó sueño (8+ h), comida (superávit, proteína > 1,6 g/kg), RPE mal estimado, frecuencia < 2 y técnica. Si se recupera bien, +1–2 series por grupo (~10 %); si no, descarga y, si vuelve la fatiga, −~20 % del volumen. Si el estancamiento es en un solo músculo o levantamiento, sumar series sólo ahí.
- Modelos (lineal, bloques, ondulante DUP/WUP): no hay uno "mejor"; conviene integrarlos. DUP modificado (hipertrofia → potencia/técnica → fuerza) mejor que el tradicional para llegar fresco al día de fuerza.

4. Selección de ejercicios: especificidad (lo que querés mejorar, protagonista); dominar los ejercicios antes de rotarlos. Hipertrofia: 1–2 compuestos y 1–3 aislamientos por grupo; los compuestos se mantienen entre fases y los aislamientos pueden rotar. Fuerza: 50–75 % del volumen en los levantamientos de competición y variantes cercanas, 25–50 % en accesorios. Compuestos con barra primero (excepción: un punto débil estético). Rango de recorrido completo (el máximo activo de cada persona). Peso libre para la parte pesada; máquinas y aislamientos para la parte liviana y de reps altas. Puntos débiles: más atención o variantes que se ajusten a la biomecánica.

5. Descansos: hasta estar listo para rendir; mínimo ~2,5 min en compuestos y ~1,5 min en aislamientos. Para ahorrar tiempo: series alternas de antagonistas (~2 min en torso, ~1 min en aislamientos; no con sentadilla, peso muerto ni zancadas); drop sets y rest-pause sólo en accesorios de bajo riesgo.

6. Tempo: excéntrica controlada pero no más lenta de lo necesario, concéntrica con intención de máxima velocidad ("limitate a levantar el peso"). Las excéntricas muy lentas o supramáximas no aportan.

Casos especiales: en definición larga o agresiva, bajar un nivel de volumen y descargar al final de cada mesociclo. Calentamiento: dinámico general y series de aproximación (no estiramientos estáticos intensos antes).`;
