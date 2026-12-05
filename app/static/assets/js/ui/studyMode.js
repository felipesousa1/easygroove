// Interface do alternador Edição / Estudo (botão do cabeçalho, item do menu e atalho Shift+D).
// O estado fica em core/mode.js; a maior parte da diferença visual é CSS (body.study-mode, em css/editor/study.css) e os
// pontos de edição consultam isStudyMode() por conta própria.
import { isStudyMode, isTouchOnly, setStudyMode } from '../core/mode.js';
import { scoreState, setSelectionClipboard } from '../core/state.js';
import { renderScore } from './renderScore.js';
import { showToast } from './toast.js';

function refreshModeUI() {
    const study = isStudyMode();
    const btn = document.getElementById("btn-mode-toggle");
    if (btn) {
        btn.classList.toggle("is-study", study);
        btn.setAttribute("aria-pressed", String(study));
        btn.title = study
            ? "Modo estudo: a partitura está travada. Clique para voltar à edição (Shift+D)"
            : "Modo edição. Clique para o modo estudo, com a partitura travada (Shift+D)";
        btn.querySelector(".mode-label").textContent = study ? "Estudo" : "Edição";
        btn.querySelector(".icon").style.setProperty("--icon", `url('/assets/icons/${study ? "ui-book" : "ui-pencil"}.svg')`);
    }
    const check = document.getElementById("mode-status-icon");
    if (check) check.textContent = study ? "✓" : "";
}

// Ao entrar no estudo: fecha o que for de edição e descarta seleção/área de transferência
function leaveEditing() {
    document.getElementById("title-input")?.blur();
    document.querySelectorAll(".time-sig-popover, .subdivision-popover").forEach(el => el.remove());
    document.querySelectorAll("#measure-dropdown, #instrument-dropdown, #add-instrument-dropdown").forEach(el => el.classList.remove("visible", "active"));
    document.getElementById("selection-quick-toolbar")?.remove();
    scoreState.selectedSelection = [];
    setSelectionClipboard(null);
}

export function setupStudyModeEvents() {
    // Aparelho de toque já começa no estudo (core/mode.js); aplica a classe e o rótulo
    document.body.classList.toggle("study-mode", isStudyMode());
    refreshModeUI();

    // Celular sem arranjo aberto: nada para estudar, só a orientação de abrir um da biblioteca
    if (isTouchOnly() && !window.location.search.includes("id=")) {
        document.getElementById("study-empty")?.classList.add("visible");
        document.body.classList.add("no-arrangement"); // esconde player, título e exportação (css/editor/mobile.css)
    }

    const toggle = () => { setStudyMode(!isStudyMode()); };
    document.getElementById("btn-mode-toggle")?.addEventListener("click", toggle);
    document.getElementById("menu-opt-mode")?.addEventListener("click", () => {
        document.getElementById("main-app-menu")?.classList.remove("active");
        toggle();
    });

    window.addEventListener("modechange", () => {
        refreshModeUI();
        if (isStudyMode()) leaveEditing();
        renderScore();
        // No celular não há alternância, então nada para avisar
        if (!isTouchOnly()) {
            showToast(isStudyMode() ? "Modo estudo: a partitura está travada" : "Modo edição");
        }
    });
}
