import { readFileSync, writeFileSync } from 'fs';

// Respuestas confirmadas desde la hoja de soluciones oficial
const ANSWERS = {
  1:'c', 2:'d', 3:'b', 4:'b', 5:'a',
  6:'b', 7:'d', 8:'d', 9:'d', 10:'c',
  11:'c', 12:'c', 13:'d', 14:'d', 15:'b',
  16:'d', 17:'b', 18:'d', 19:'b', 20:'c',
  21:'b', 22:'b', 23:'c', 24:'b', 25:'a',
  26:'c', 27:'c', 28:'d', 29:'d', 30:'c',
  31:'b', 32:'c', 33:'d', 34:'a', 35:'a',
  36:'b', 37:'b', 38:'d', 39:'d', 40:'c',
  41:'b', 42:'a', 43:'b', 44:'c', 45:'c',
};

const EXPLANATIONS = {
  1:  'Los manguerotes son conductos curvados que captan el aire exterior y lo dirigen al interior de la embarcación para ventilarlo.',
  2:  'La bocina es el orificio del casco por donde pasa el eje de la hélice, equipado con un cierre estanco.',
  3:  'Filar significa dejar salir o largar la cadena del ancla hacia el fondo controladamente.',
  4:  'Cuando el calado de popa es mayor que el de proa la embarcación tiene asiento de popa.',
  5:  'Las marcas de posición y la alarma de profundidad permiten detectar si el ancla garrea.',
  6:  'El círculo de borneo depende de la longitud de cadena filada y la profundidad del fondeadero.',
  7:  'Antes de hacerse a la mar hay que verificar el estado de los elementos de seguridad: chalecos, aros, pirotecnia y extintores.',
  8:  'El reflector RADAR pasivo facilita que nuestra embarcación sea detectada por los radares de otras embarcaciones.',
  9:  'Al correr un temporal se recomienda recibir la mar por la proa o por la aleta.',
  10: 'La exploración en espiral cuadrada es la maniobra de búsqueda cuando no se tiene a la vista al náufrago.',
  11: 'Las aguas sucias pueden verterse al mar a más de 12 millas de la costa, sin necesidad de tratamiento previo.',
  12: 'La bandera A (Alfa) indica presencia de buceadores. Debemos mantenernos alejados y reducir la velocidad.',
  13: 'En la Región A, la marca de canal principal a babor emite luz Gp(2+1) rojos.',
  14: 'Una marca amarilla con banda negra (peligro nuevo) tiene como tope dos conos amarillos opuestos por sus vértices.',
  15: 'La luz de grupos de tres centelleos rápidos cada 5 segundos corresponde a una marca cardinal Este.',
  16: 'La luz blanca de una marca de aguas navegables puede ser un destello aislado cada 5 segundos.',
  17: 'La marca de tope de una marca especial es un aspa amarilla en forma de X.',
  18: 'Un buque de 59 metros fondeado exhibe dos luces blancas todo horizonte: una en proa y otra en popa a menor altura.',
  19: 'En un cruce entre buque a motor y buque de vela, el de propulsión mecánica debe ceder el paso al velero.',
  20: 'En un alcance entre dos veleros con viento por la misma banda, el de barlovento se aparta del de sotavento.',
  21: 'Un velero aproximándose de frente muestra sus dos luces de costado: roja (babor) y verde (estribor).',
  22: 'No pueden apartarse de la derrota de otro buque: los sin gobierno y los de maniobra restringida.',
  23: 'El buque que sigue a rumbo queda liberado tan pronto como es evidente que el que cede el paso no actúa según el Reglamento.',
  24: 'Los buques de vela sí pueden utilizar la zona de navegación costera adyacente; la opción c) es la afirmación incorrecta.',
  25: 'En visibilidad reducida con buque por través de babor, se debe maniobrar evitando en lo posible caer a babor.',
  26: 'Dos pitadas largas y dos cortas en canal angosto indican intención de adelantar por la banda de estribor.',
  27: 'La luz de tope tiene un sector de 225°: desde la proa hasta 22,5° a popa del través de cada costado.',
  28: 'El través es la amarra que trabaja perpendicular al costado de la embarcación.',
  29: 'Pasar el seno de un cabo por un noray y hacer firmes los chicotes se denomina amarrar por seno.',
  30: 'Ante sospecha de hemorragia interna se debe solicitar consulta radio médica urgente.',
  31: 'Esperar la bajamar en una varada involuntaria es incorrecto porque empeora la situación.',
  32: 'La ventilación del fuego no es un procedimiento de extinción; al contrario, lo alimenta.',
  33: 'La virazón es el viento diurno que sopla del mar hacia la tierra.',
  34: 'El anemómetro mide la intensidad (velocidad) del viento.',
  35: 'La escala Douglas clasifica el estado de la mar según la altura de las olas.',
  36: 'Rolar significa que el viento cambia de dirección.',
  37: 'La carta de recalada se usa para aproximarse a la costa desde alta mar.',
  38: 'La declinación magnética es el ángulo entre el norte magnético y el norte verdadero.',
  39: 'El Derrotero es la publicación del IHM que describe la costa, puertos y recalada.',
  40: 'El Cero Hidrográfico es el plano de referencia al que se refieren las sondas de la carta náutica.',
  41: '12M indica el alcance nominal del faro en millas náuticas.',
  42: 'En la enfilación Camarinal-Malabata con demora de aguja 180°, la corrección total es -5°.',
  43: 'Ra=105°, HRB=05h55m. Posición inicial a 10 millas al 210° de Cabo Trafalgar, destino 5 millas al sur de Punta Paloma, V=8,5kn, desvío=-5°, Dm=1°NW.',
  44: 'Situación de estima: 35°51,7\'N 005°50,0\'W. Ra=265°, V=7kn, 2h30m de navegación, Ct=-3°.',
  45: 'Ra=176°, HRB=10h36m. Desde enfilación Carnero-Europa a 3 millas de Punta Europa, rumbo a Punta Almina, V=6,5kn, desvío=+3°, Dm=1°NW.',
};

const questions = JSON.parse(readFileSync('./tmp_questions.json', 'utf8'));

questions.forEach(q => {
  const letter = ANSWERS[q.question_order];
  q.correct_index = letter ? ['a','b','c','d'].indexOf(letter) : null;
  q.explanation = EXPLANATIONS[q.question_order] || null;
});

const withAnswer = questions.filter(q => q.correct_index !== null).length;
console.log(`✅ ${questions.length} preguntas | ${withAnswer} con respuesta correcta`);

writeFileSync('./tmp_questions_final.json', JSON.stringify(questions, null, 2), 'utf8');
console.log('💾 Guardado en tmp_questions_final.json');

questions.forEach(q => {
  const letter = q.correct_index !== null ? ['a','b','c','d'][q.correct_index] : '?';
  console.log(`${String(q.question_order).padStart(2,'0')}. [${letter}] ${q.question_text.slice(0,55)}...`);
});
