-- ============================================================
-- PNB - Murcia - Junio 2026 - Junio
-- ============================================================

WITH new_exam AS (
  INSERT INTO exams (
    title,
    region,
    year,
    month,
    pdf_url,
    license_type
  )
  VALUES (
    'PNB - Murcia - Junio 2026',
    'Murcia',
    2026,
    'Junio',
    'https://lizdcgchdwoejgvsywnn.supabase.co/storage/v1/object/public/exams/pnb/murcia/2026/pnb-murcia-junio-2026.pdf',
    'PNB'::public.license_type
  )
  ON CONFLICT (title, region, year, month) DO UPDATE SET title = EXCLUDED.title
  RETURNING id
)

INSERT INTO questions (
  exam_id,
  module,
  question_text,
  options,
  correct_index,
  explanation,
  image_url,
  question_order,
  license_type
)
SELECT
  new_exam.id,
  t.module,
  t.question_text,
  t.options::jsonb,
  t.correct_index,
  t.explanation,
  t.image_url,
  t.question_order,
  t.license_type::public.license_type
FROM (VALUES
    ('Nomenclatura náutica', 'Una hélice dextrogira es la que:', '["Gira hacia la izquierda en la marcha avante.","Gira hacia la derecha en la marcha atrás.","Gira hacia la derecha en la marcha avante.","No gira por estar averiada."]'::jsonb, 2, 'Una hélice dextrógira gira en sentido horario (hacia la derecha) vista desde popa hacia proa cuando el barco avanza. Una hélice levógira gira en sentido contrario. El sentido de giro influye en el efecto evolutivo de la hélice.', NULL, 1, 'PNB'),
    ('Nomenclatura náutica', 'La obra muerta es:', '["La parte del casco que queda sumergida.","La parte del casco situada a proa.","La parte del casco que emerge.","La superestructura."]'::jsonb, 2, 'La obra muerta es la parte del casco que queda por encima de la línea de flotación, es decir, la que emerge. La obra viva es la sumergida; la superestructura son las construcciones sobre cubierta.', NULL, 2, 'PNB'),
    ('Nomenclatura náutica', 'Los orificios que permiten la evacuación de agua desde cubierta, se denomina:', '["Manguerotes.","Barbotenes.","Imbornales.","Lumbreras."]'::jsonb, 2, 'Los imbornales son los orificios de cubierta que permiten evacuar el agua acumulada. Los manguerotes son tubos de ventilación y las lumbreras son aberturas de luz o ventilación.', NULL, 3, 'PNB'),
    ('Nomenclatura náutica', 'El asiento de un barco es apopante cuando:', '["El calado de proa es menor que el de popa.","El calado de proa es mayor que el de popa.","El calado de proa y de popa son iguales.","El calado de popa es menor que el de proa."]'::jsonb, 0, 'El asiento apopante significa que el barco está más hundido de popa que de proa: el calado de proa es menor que el de popa. Si ocurre al revés, el asiento es aproante.', NULL, 4, 'PNB'),
    ('Elementos de amarre y fondeo', 'Si queremos amarrar una defensa al pasamanos utilizaremos un:', '["As de guía.","Ballestrinque.","Nudo llano.","Vuelta de rezón."]'::jsonb, 1, 'El ballestrinque es un nudo de amarre rápido y fácil de deshacer que se usa para fijar una defensa al pasamanos o candelero. El as de guía forma un ojo fijo y el nudo llano une dos cabos.', NULL, 5, 'PNB'),
    ('Elementos de amarre y fondeo', 'La rueda acanalada por donde corre un cabo se denomina…', '["Bita.","Guiacabos.","Roldana.","Cornamusa."]'::jsonb, 2, 'La roldana es la rueda acanalada que gira dentro de un motón o al pie del palo y por la que corre un cabo. La bita y la cornamusa son elementos de amarre, y el guiacabos conduce el cabo.', NULL, 6, 'PNB'),
    ('Seguridad', 'El balance se define como la oscilación de la embarcación que se produce en…', '["Sentido trasversal (proa-popa) debido al estado de la mar.","Sentido trasversal (babor-estribor) debido al estado de la mar.","Sentido longitudinal (babor-estribor) debido al estado de la mar.","Sentido longitudinal (proa-popa) debido al estado de la mar."]'::jsonb, 1, 'El balance es la oscilación transversal de la embarcación, de babor a estribor, provocada por el estado de la mar. La oscilación longitudinal se llama cabeceo.', NULL, 7, 'PNB'),
    ('Seguridad', 'La estabilidad estática transversal inicial depende de la separación entre…', '["el centro de flotación y el centro de gravedad.","el centro de carena y el metacentro.","el centro de gravedad y el metacentro.","el centro de carena y el centro de gravedad."]'::jsonb, 2, 'La estabilidad estática transversal inicial depende de la altura metacéntrica, es decir, de la separación entre el centro de gravedad y el metacentro (GM). Cuanto mayor es GM, mayor es la estabilidad inicial, aunque el balance resulta más brusco.', NULL, 8, 'PNB'),
    ('Seguridad', 'Si rescatamos a una persona del agua que presenta un cuadro de hipotermia es recomendable:', '["Obligarle a caminar y a moverse para que recupere la temperatura corporal.","Trasladarle a un lugar seco y ventilado, quitarle la ropa mojada, secarlo y darle fricciones con alcohol. A continuación, se le tapara con mantas.","Quitarle la ropa mojada y facilitarte ropa seca y bebida con alcohol.","Darle una ducha de agua caliente, manteniéndolo erguido."]'::jsonb, 1, 'Ante una hipotermia, retire la ropa mojada, seque y abrigue; no obligue a caminar ni dé alcohol. La opción b es la que marca la plantilla oficial del examen, pero incluye fricciones con alcohol, una recomendación desactualizada y potencialmente perjudicial: hoy no deben aplicarse fricciones ni dar alcohol. Seque y abrigue con mantas.', NULL, 9, 'PNB'),
    ('Seguridad', '¿Qué se entiende por correr el temporal?', '["Navegar rumbo al puerto más cercano a velocidad máxima cuando hay un temporal.","Navegar a máxima velocidad para tratar de alejarse lo antes posible del temporal.","Navegar por la aleta cuando hay un temporal muy fuerte.","Ponerse popa a la mar dando atrás cuando hay un temporal muy fuerte."]'::jsonb, 2, 'Correr el temporal consiste en navegar con el temporal por la popa o por la aleta, según las condiciones y la maniobra, alejándose del centro de la borrasca y evitando el impacto directo de las olas. No significa ir a máxima velocidad ni poner la popa a la mar dando atrás.', NULL, 10, 'PNB'),
    ('Legislación', 'La bandera “Bravo” modificada, significa que:', '["Existe un episodio de contaminación marina.","Hay un naufragio reciente.","Hay buzos sumergidos y se deberán tomar precauciones.","Un buque tiene avería."]'::jsonb, 2, 'La bandera “Bravo” modificada (roja con franja blanca diagonal) indica que hay buzos sumergidos; los buques deben mantenerse alejados y navegar con precaución. No es la señal de contaminación ni de avería.', NULL, 11, 'PNB'),
    ('Legislación', 'La bandera autonómica en las embarcaciones de recreo actualmente:', '["Se puede usar dependiendo de la legislación vigente en la Unión Europea.","Se debe usar al mismo tiempo que la del Pabellón nacional.","Siempre sin la exhibición del Pabellón nacional.","Su uso depende de los Convenios internacionales firmados por nuestro país."]'::jsonb, 1, 'La bandera autonómica puede exhibirse en las embarcaciones de recreo, pero siempre junto al pabellón nacional, no en sustitución de él. La normativa no permite izarla sola.', NULL, 12, 'PNB'),
    ('Balizamiento', 'Cuál es la marca de tope, que tienen las marcas laterales de estribor, en la región A:', '["Un cono verde con el vértice hacia arriba.","Un cilindro verde.","Un cilindro rojo.","Un cono verde con el vértice hacia abajo."]'::jsonb, 0, 'La marca lateral de estribor lleva un cono con el vértice hacia arriba. La plantilla oficial da por válida la opción a), un cono verde con el vértice hacia arriba, que es la forma que hay que asociar a la marca de estribor en este examen.', NULL, 13, 'PNB'),
    ('Balizamiento', 'Una marca de tope consistente en dos conos negros superpuestos con los vértices hacia abajo, se deberá pasar por el cuadrante:', '["Este.","Oeste.","Norte.","Sur."]'::jsonb, 3, 'Dos conos negros superpuestos con los vértices hacia abajo identifican una marca cardinal Sur. Debe pasarse al sur de la marca, dejándola por el norte.', NULL, 14, 'PNB'),
    ('Balizamiento', 'Para indicar peligros aislados de dimensiones limitadas enteramente rodeados de aguas navegables, se utilizan las…', '["Marcas cardinales.","Marcas de peligro aislado.","Marcas especiales.","Marcas de aguas navegables."]'::jsonb, 1, 'Las marcas de peligro aislado señalan un peligro de dimensiones limitadas rodeado de aguas navegables; son negras y rojas, con dos esferas negras y luz blanca. Las cardinales indican el cuadrante seguro, no un peligro aislado.', NULL, 15, 'PNB'),
    ('Balizamiento', 'Una marca esférica con franjas verticales rojas y blancas es:', '["Una marca lateral que indica canal principal a babor.","Una marca cardinal Norte.","Una marca de aguas navegables.","Una marca especial."]'::jsonb, 2, 'La marca esférica con franjas verticales rojas y blancas es una marca de aguas navegables. Indica que hay agua navegable alrededor de la marca y puede señalar canales principales, pasos centrales o la recalada, pero no significa necesariamente que indique un canal principal.', NULL, 16, 'PNB'),
    ('Balizamiento', '¿Qué marcas están pintadas únicamente de amarillo?', '["Las marcas especiales.","Las de aguas navegables.","Las de cardinal Este.","Las marcas laterales."]'::jsonb, 0, 'Las marcas especiales se pintan de amarillo y suelen llevar una cruz o una X en el tope; señalan zonas o instalaciones especiales. Las de aguas navegables son rojas y blancas, y las cardinales negras y amarillas.', NULL, 17, 'PNB'),
    ('Reglamento (RIPA)', 'REGLA 21. Las "luces de costado" son:', '["una luz verde en la banda de babor y una luz roja en la banda de estribor.","una luz verde en la banda de estribor y una luz roja en la banda de babor.","una luz amarilla en la banda de estribor y una luz roja en la banda de babor.","una luz verde en la banda de estribor y una luz amarilla en la banda de babor."]'::jsonb, 1, 'Las luces de costado son verde a estribor y roja a babor, cada una con un arco de 112,5°. Sirven para identificar la banda por la que se ve el buque y orientar su rumbo.', NULL, 18, 'PNB'),
    ('Reglamento (RIPA)', 'REGLA 3. Un buque de vela que, además de las velas, está utilizando su máquina para propulsarse, es considerado como….', '["Buque de vela.","Buque de propulsión mecánica.","Buque de vela restringida.","Buque de vela en navegación."]'::jsonb, 1, 'Un buque de vela que navega con las velas y además con el motor se considera buque de propulsión mecánica a efectos del RIPA, aunque lleve velas izadas. Por tanto, debe cumplir las reglas de los buques de motor.', NULL, 19, 'PNB'),
    ('Reglamento (RIPA)', 'REGLA 10. Los buques que utilicen un dispositivo de separación de tráfico, deberán…', '["Navegar siguiendo la dirección general de la corriente de tráfico indicada.","Mantener el rumbo dentro de la zona de separación de tráfico.","Al entrar o salir de una vía de circulación, hacerlo por los laterales con el mayor ángulo posible.","Fondear dentro del dispositivo de separación del tráfico o en las zonas próximas a sus extremos."]'::jsonb, 0, 'En un dispositivo de separación de tráfico se debe navegar en el sentido general de la corriente de tráfico. Al incorporarse o salir de una vía hay que hacerlo con un ángulo pequeño y no atravesar la zona de separación.', NULL, 20, 'PNB'),
    ('Reglamento (RIPA)', 'REGLA 12. En caso de riesgo de abordaje de dos veleros que reciben el viento por la misma banda…', '["El que reciba el viento por babor se mantendrá apartado de la derrota del otro.","El que esté a sotavento se mantendrá apartado de la derrota del que esté a barlovento.","El que esté a barlovento se mantendrá apartado de la derrota del que esté a sotavento.","El que reciba el viento por estribor se mantendrá apartado de la derrota del otro."]'::jsonb, 2, 'Si dos veleros reciben el viento por la misma banda, el que está a barlovento debe mantenerse apartado de la derrota del que está a sotavento. Es la regla de prioridad entre veleros en el mismo bordo.', NULL, 21, 'PNB'),
    ('Reglamento (RIPA)', 'REGLA 18. Los buques de vela, en navegación, se mantendrán apartados de la derrota de:', '["Los buques de propulsión mecánica.","Ninguno, tiene prioridad sobre cualquier tipo de buque.","Los pesqueros en navegación no dedicados a pescar.","Un buque sin gobierno."]'::jsonb, 3, 'Los buques de vela deben mantenerse apartados de los buques sin gobierno, con capacidad de maniobra restringida, dedicados a la pesca y restringidos por su calado. La opción d recoge el buque sin gobierno.', NULL, 22, 'PNB'),
    ('Reglamento (RIPA)', 'REGLA 1. El RIPA será de aplicación:', '["Solo a los buques que naveguen exclusivamente en alta mar.","A todos los buques en alta mar y en todas las aguas que tengan comunicación con ella y sean navegables por los buques de navegación marítima.","Solo a los buques que naveguen exclusivamente por la zona contigua y en todas las aguas que tengan comunicación con ella.","Solo a los buques que naveguen exclusivamente por la zona contigua y las aguas interiores."]'::jsonb, 1, 'El RIPA se aplica en alta mar y en todas las aguas comunicadas con ella que sean navegables por buques de navegación marítima. No se limita a las aguas interiores ni a la zona contigua.', NULL, 23, 'PNB'),
    ('Reglamento (RIPA)', 'REGLA 21. La luz de tope muestra una luz sin interrupción en un arco de horizonte de:', '["112,5º","135º","225º","360º"]'::jsonb, 2, 'La luz de tope es una luz blanca que cubre un arco de horizonte de 225°, proyectada hacia la proa. Las luces de costado cubren 112,5° y la de alcance 135°.', NULL, 24, 'PNB'),
    ('Reglamento (RIPA)', 'REGLA 25. Un buque de vela, mayor de 7 metros, en navegación deberá exhibir obligatoriamente:', '["Luces de tope, costados y alcance.","Luces de costados y alcance.","Luces de tope y costados.","Luces de tope, costados, alcance y dos luces todo horizonte de color rojo y verde, en el tope del palo."]'::jsonb, 1, 'Un velero mayor de 7 metros en navegación debe exhibir luces de costado y luz de alcance; no está obligado a llevar luz de tope, que es propia de los buques de motor. Puede llevar un farol combinado en el tope del palo.', NULL, 25, 'PNB'),
    ('Reglamento (RIPA)', 'REGLA 34. ¿Qué tipo de señal emitiremos para indicar que caemos a babor, estando a la vista de otros buques?', '["Una pitada larga.","Dos pitadas cortas.","Por lo menos cinco pitadas, cortas y rápidas.","Dos pitadas largas."]'::jsonb, 1, 'Dos pitadas cortas significan “estoy cayendo a babor”. Una pitada corta indica caer a estribor; tres cortas, que se va avante con la máquina; y cinco o más rápidas, peligro o duda.', NULL, 26, 'PNB'),
    ('Reglamento (RIPA)', 'REGLA 30. Un buque fondeado de eslora mayor de 50 metros mostrará de noche…', '["Una luz blanca todo horizonte a proa.","Dos luces blancas todo horizonte, una a proa y otra a popa.","Dos luces blancas todo horizonte, una a proa y otra a popa y la luz de alcance.","Dos luces blancas todo horizonte, una a proa y otra a popa y las luces de costado."]'::jsonb, 1, 'Un buque fondeado de eslora superior a 50 metros debe mostrar de noche dos luces blancas todo horizonte, una a proa y otra a popa. No muestra luces de costado ni de alcance.', NULL, 27, 'PNB')
  ) AS t(module, question_text, options, correct_index, explanation, image_url, question_order, license_type),
  new_exam
WHERE NOT EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = new_exam.id);

