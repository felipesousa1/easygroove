import './audio/playhead.js';
import './audio/audio.js';
import { renderScore } from './ui/renderScore.js';
import { setupGridEvents, setupHeaderEvents, setupTransportEvents, setupMainMenuEvents } from './ui/events.js';
import { setupToolbarEvents } from './ui/toolbar.js';
import { setupMeasureMenuEvents } from './ui/menu.js';
import { setupMeasureLoopEvents, setupRepeatControlEvents, renderRepeats } from './ui/repeat.js';
import { setupSelectionEvents } from './interaction/selection.js';
import { setupInstrumentControlEvents } from './ui/instrument.js';
import { setupLoopEvents } from './ui/loop.js';
import { setupPlayheadDragEvents } from './interaction/playheadDrag.js';
import { setupPersistenceEvents, loadArrangementFromURL } from './services/api.js';
import { setupKeyboardShortcuts } from './interaction/shortcuts.js';
import { setupSubdivisionEvents } from './ui/beams.js';
import { setupNewArrangementModal } from './ui/newArrangementModal.js';
import { isDirty } from './core/state.js';
import { setupExportEvents } from './services/export.js';
import { setupHelpEvents, handleHelpQueryParams } from './ui/help.js';
import { setupStudyModeEvents } from './ui/studyMode.js';

window.addEventListener("resize", renderRepeats);

// Se o navegador cancelar um gesto de toque (pointercancel), encerra os arrastos como se o dedo tivesse soltado
window.addEventListener("pointercancel", () => {
    document.dispatchEvent(new Event("pointerup", { bubbles: true }));
});

// Resolve quando CSS, ícones e demais recursos terminaram de carregar
const pageReady = new Promise(resolve => {
    if (document.readyState === "complete") resolve();
    else window.addEventListener("load", resolve, { once: true });
});

// Remove o estado de carregamento (fade-in); o timeout abaixo evita ficar oculto se algo travar
function revealPage() {
    document.documentElement.classList.remove("is-loading");
}
setTimeout(revealPage, 4000);

// Previne o fechamento/recarregamento acidental se houver alterações não salvas
window.addEventListener("beforeunload", (event) => {
    if (isDirty) {
        event.preventDefault();
    }
});

document.addEventListener("DOMContentLoaded", () => {
    try {
        setupStudyModeEvents(); // antes do primeiro desenho: aparelho de toque já nasce em modo estudo
        renderScore();
        setupToolbarEvents();
        setupGridEvents();
        setupHeaderEvents();
        setupMainMenuEvents();
        setupTransportEvents();
        setupSubdivisionEvents();
        setupMeasureMenuEvents();
        setupMeasureLoopEvents();
        setupRepeatControlEvents();
        setupSelectionEvents();
        setupInstrumentControlEvents();
        setupLoopEvents();
        setupPlayheadDragEvents();
        setupPersistenceEvents();
        setupNewArrangementModal();
        setupExportEvents();
        setupHelpEvents();

        // Baixa os .wav já na abertura (o áudio só destrava no primeiro clique, mas o download não precisa esperar)
        window.audioEngine?.preloadSamples();

        if (window.location.search.includes("id=")) {
            loadArrangementFromURL().finally(() => {
                window.audioEngine?.preloadSamples(); // instrumentos do arranjo carregado
                pageReady.then(revealPage);
            });
        } else {
            // Abre o modal para configurar o novo arranjo
            setupNewArrangementModal();
        }

        setupKeyboardShortcuts();
        handleHelpQueryParams();

        // Dica "gire o celular" (celular em pé): dispensável durante a sessão
        const rotateHint = document.getElementById("rotate-hint");
        try {
            if (sessionStorage.getItem("easygroove_rotate_hint") === "1") rotateHint?.classList.add("is-dismissed");
        } catch (e) { /* storage indisponível */ }
        document.getElementById("btn-dismiss-rotate-hint")?.addEventListener("click", () => {
            rotateHint?.classList.add("is-dismissed");
            try { sessionStorage.setItem("easygroove_rotate_hint", "1"); } catch (e) { /* storage indisponível */ }
        });
        if (!window.location.search.includes("id=")) pageReady.then(revealPage);
    } catch (err) {
        console.error("Erro na inicialização:", err);
        revealPage();
    }
});