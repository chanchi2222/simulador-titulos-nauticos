/**
 * js/ui/timerPicker.ui.js
 * Modal de selección de temporizador que aparece justo antes de empezar un examen.
 *
 * Uso:
 *   const seconds = await TimerPickerUI.show();
 *   // null = sin límite, number = segundos elegidos
 */

export const TimerPickerUI = {

  /**
   * Muestra el modal y resuelve con el número de segundos elegido,
   * o null si el usuario eligió "Sin límite".
   * @returns {Promise<number|null>}
   */
  show() {
    return new Promise(resolve => {

      // ─── Crear el modal ───────────────────────────────────────
      const backdrop = document.createElement('div');
      backdrop.id = 'timer-picker-backdrop';
      backdrop.style.cssText = `
        position: fixed; inset: 0; z-index: 9999;
        background: rgba(15,23,42,0.85);
        backdrop-filter: blur(6px);
        display: flex; align-items: center; justify-content: center;
        padding: 1rem;
        animation: fadeIn 0.15s ease;
      `;

      backdrop.innerHTML = `
        <div style="
          background: white; border-radius: 1.25rem;
          padding: 2rem; max-width: 22rem; width: 100%;
          box-shadow: 0 25px 50px rgba(0,0,0,0.3);
          animation: slideUp 0.2s ease;
        ">
          <h3 style="font-size:1.25rem; font-weight:800; color:#0f172a; margin-bottom:0.25rem; text-align:center;">
            ⏱️ ¿Cuánto tiempo tienes?
          </h3>
          <p style="font-size:0.8rem; color:#64748b; text-align:center; margin-bottom:1.5rem;">
            Elige el límite de tiempo para este examen
          </p>

          <div id="timer-options" style="display:flex; flex-direction:column; gap:0.625rem;">
            ${[
              { label: 'Sin límite de tiempo',  icon: '♾️',  value: 0   },
              { label: '30 minutos',             icon: '⚡',  value: 1800 },
              { label: '60 minutos',             icon: '⏳',  value: 3600 },
              { label: '90 minutos (Real PER)',  icon: '⚓',  value: 5400, badge: 'Recomendado' },
            ].map(opt => `
              <button
                data-timer-val="${opt.value}"
                style="
                  width: 100%; display: flex; align-items: center; gap: 0.75rem;
                  padding: 0.875rem 1rem; border-radius: 0.75rem; cursor: pointer;
                  border: 2px solid #e2e8f0; background: white;
                  font-size: 0.875rem; font-weight: 600; color: #1e293b;
                  transition: all 0.15s; text-align: left; position: relative;
                "
                onmouseover="this.style.borderColor='#3b82f6';this.style.background='#eff6ff';"
                onmouseout="this.style.borderColor='#e2e8f0';this.style.background='white';"
              >
                <span style="font-size:1.25rem;">${opt.icon}</span>
                <span>${opt.label}</span>
                ${opt.badge ? `<span style="
                  position:absolute; right:0.75rem; top:50%; transform:translateY(-50%);
                  background:#10b981; color:white; font-size:0.625rem; font-weight:700;
                  padding: 0.15rem 0.5rem; border-radius:9999px; letter-spacing:0.05em;
                ">${opt.badge}</span>` : ''}
              </button>
            `).join('')}
          </div>

          <button id="timer-picker-cancel" style="
            display:block; width:100%; margin-top:1rem; padding:0.75rem;
            background:none; border:none; color:#94a3b8; font-size:0.8rem;
            cursor:pointer; font-weight:600;
          ">Cancelar</button>
        </div>
      `;

      document.body.appendChild(backdrop);

      // ─── Eventos ──────────────────────────────────────────────
      backdrop.querySelector('#timer-options').addEventListener('click', e => {
        const btn = e.target.closest('button[data-timer-val]');
        if (!btn) return;

        const val = parseInt(btn.dataset.timerVal, 10);
        backdrop.remove();
        resolve(val === 0 ? null : val);
      });

      backdrop.querySelector('#timer-picker-cancel').addEventListener('click', () => {
        backdrop.remove();
        resolve(false); // false = cancelado
      });
    });
  }
};
