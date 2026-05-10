/**
 * js/ui/ranking.ui.js
 * Renderizado del modal de Ranking
 */
import { RankingService } from '../services/ranking.service.js';
import { state } from '../state.js';
import { escapeHtml } from '../utils/html.js';

export async function renderRanking(mode = 'global') {
    const container = document.getElementById('ranking-list');
    if (!container) return;

    // 1. Gestión de Pestañas UI
    const tabGlobal = document.getElementById('rank-tab-global');
    const tabPersonal = document.getElementById('rank-tab-personal');

    if (mode === 'global') {
        tabGlobal?.classList.add('bg-slate-100', 'text-slate-900');
        tabGlobal?.classList.remove('text-slate-500', 'hover:bg-slate-50');
        
        tabPersonal?.classList.remove('bg-slate-100', 'text-slate-900');
        tabPersonal?.classList.add('text-slate-500', 'hover:bg-slate-50');
    } else {
        tabPersonal?.classList.add('bg-slate-100', 'text-slate-900');
        tabPersonal?.classList.remove('text-slate-500', 'hover:bg-slate-50');
        
        tabGlobal?.classList.remove('bg-slate-100', 'text-slate-900');
        tabGlobal?.classList.add('text-slate-500', 'hover:bg-slate-50');
    }

    // 2. Spinner de carga
    container.innerHTML = '<div class="flex justify-center py-8"><div class="spinner"></div></div>';

    // 3. Obtención de datos
    let data = [];
    if (mode === 'global') {
        data = await RankingService.getGlobalRanking();
    } else {
        if (!state.user.data) {
            container.innerHTML = `
                <div class="text-center py-8 text-slate-500">
                    <p class="text-2xl mb-2">🔒</p>
                    <p>Inicia sesión para ver tus récords.</p>
                </div>`;
            return;
        }
        data = await RankingService.getUserRanking(state.user.data.id);
    }

    // 4. Renderizado de lista
    if (!data || data.length === 0) {
        container.innerHTML = '<div class="text-center py-8 text-slate-500">Aún no hay puntuaciones registradas.</div>';
        return;
    }

    let html = '<div class="space-y-2 max-h-[50vh] overflow-y-auto pr-1 custom-scrollbar">';
    data.forEach((item, index) => {
        const isMe = state.user.data && item.user_id === state.user.data.id;
        
        // Nickname seguro
        let nick = 'Anónimo';
        if (item.profiles?.nick) nick = item.profiles.nick;
        
        const date = new Date(item.created_at).toLocaleDateString();
        
        // Medallas
        let medal = `<span class="text-slate-400 font-bold text-sm w-6 text-center">#${index + 1}</span>`;
        if (index === 0) medal = '<span class="text-xl w-6 text-center">🥇</span>';
        if (index === 1) medal = '<span class="text-xl w-6 text-center">🥈</span>';
        if (index === 2) medal = '<span class="text-xl w-6 text-center">🥉</span>';

        const title = mode === 'global' ? nick : `Partida del ${date}`;
        const sub = mode === 'global' ? date : '';

        html += `
            <div class="flex items-center justify-between p-3 rounded-lg ${isMe ? 'bg-blue-50 border border-blue-200' : 'bg-white border border-slate-100'}">
                <div class="flex items-center gap-3">
                    ${medal}
                    <div>
                        <div class="font-bold text-slate-800 text-sm">${escapeHtml(title)} ${isMe ? '(Tú)' : ''}</div>
                        ${sub ? `<div class="text-[10px] text-slate-400">${escapeHtml(sub)}</div>` : ''}
                    </div>
                </div>
                <div class="font-black text-slate-800">${escapeHtml(item.score)} <span class="text-[10px] font-normal text-slate-400">pts</span></div>
            </div>`;
    });
    html += '</div>';
    container.innerHTML = html;
}

export function switchRankingTab(target) {
    renderRanking(target.dataset.mode);
}
