/**
 * app/js/services/audio.service.js
 * Servicio para gestionar efectos de sonido (Feedback Auditivo).
 */

const sounds = {
    // Sonido de acierto (campanita agradable)
    correct: new Audio('https://actions.google.com/sounds/v1/cartoon/cartoon_cowbell.ogg'), 
    
    // Sonido de fallo (pequeño golpe o error)
    incorrect: new Audio('https://actions.google.com/sounds/v1/cartoon/clang_and_wobble.ogg'),
    
    // Sonido de examen aprobado (fanfarria)
    pass: new Audio('https://actions.google.com/sounds/v1/cartoon/tympani_bingo.ogg'),
    
    // Sonido de examen suspendido (trombón triste)
    fail: new Audio('https://actions.google.com/sounds/v1/cartoon/cartoon_boing.ogg') 
};

// Ajustamos el volumen para que no sea molesto (30%)
Object.values(sounds).forEach(s => s.volume = 0.3);

export const AudioService = {
    /**
     * Reproduce un sonido por su tipo.
     * @param {string} type - 'correct', 'incorrect', 'pass', 'fail'
     */
    play(type) {
        const sound = sounds[type];
        if (sound) {
            // Reiniciamos el tiempo por si se pulsa muy rápido seguido
            sound.currentTime = 0;
            
            // Promesa para evitar errores si el navegador bloquea el autoplay
            sound.play().catch(err => {
                // Es normal que falle si el usuario no ha interactuado aún con la página
                // console.warn("Audio bloqueado o no cargado", err);
            });
        }
    }
};