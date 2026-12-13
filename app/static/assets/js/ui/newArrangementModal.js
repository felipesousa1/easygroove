import { INSTRUMENT_PRESETS } from '../core/constants.js';
import { scoreState, setCurrentArrangementId, setIsDirty } from '../core/state.js';
import { historyManager } from '../core/history.js';
import { isStudyMode, isTouchOnly } from '../core/mode.js';
import { hydrateEditorState } from '../core/scoreLogic.js';
import { renderScore } from './renderScore.js';
import { showToast } from './toast.js';

let isEventsInitialized = false;

// Um arranjo novo ou importado não é o arranjo salvo que estava aberto: solta o id (senão o salvar sobrescreveria o
// antigo e o recarregar da página voltaria a ele), limpa o desfazer e tira o ?id= da URL
function detachFromSavedArrangement() {
    setCurrentArrangementId(null);
    setIsDirty(false);
    historyManager.undoStack = [];
    historyManager.redoStack = [];
    historyManager.updateButtonsState();
    if (window.location.search.includes("id=")) window.history.replaceState(null, "", "/app");
}

// Depois de trocar de arranjo: o botão de loop volta a apagado, e instrumentos com o mesmo id do anterior não ficam
// com o volume dele
function resetLoopAndVolumes() {
    document.getElementById("btn-loop")?.classList.remove("active");
    if (window.audioEngine?.isInitialized) {
        scoreState.instruments.forEach(inst => window.audioEngine.initInstrumentChannel(inst));
    }
}

// Instrumentos marcados por padrão em um arranjo novo (os demais aparecem desmarcados)
const DEFAULT_INSTRUMENTS = ["surdo1", "surdo2", "surdo3", "caixa", "repique", "chocalho", "tamborim"];

// Preenche a lista de instrumentos e abre o modal
export function openNewArrangementModal() {
    const modalOverlay = document.getElementById("new-arrangement-modal");
    const instrumentsListContainer = document.getElementById("modal-instruments-list");
    const errorMsg = document.getElementById("modal-inst-error");

    if (!modalOverlay || !instrumentsListContainer || isStudyMode()) return;

    if (errorMsg) errorMsg.style.display = "none";

    // Preenche os checkboxes dos instrumentos
    instrumentsListContainer.innerHTML = Object.entries(INSTRUMENT_PRESETS).map(([id, preset]) => `
        <label class="modal-checkbox-item">
            <input type="checkbox" value="${id}" ${DEFAULT_INSTRUMENTS.includes(id) ? "checked" : ""}>
            <span>${preset.name}</span>
        </label>
    `).join("");

    modalOverlay.classList.add("active");
}

export function setupNewArrangementModal() {
    const modalOverlay = document.getElementById("new-arrangement-modal");
    if (!modalOverlay) return;

    const hasArrangementId = window.location.search.includes("id=");

    const btnCreate = document.getElementById("btn-create-arrangement");
    const btnImport = document.getElementById("btn-import-json");
    const importFileInput = document.getElementById("import-file-input");

    // Vincula os eventos apenas uma única vez
    if (!isEventsInitialized && btnCreate) {
        isEventsInitialized = true;

        // Ação do Botão "Criar Arranjo"
        btnCreate.addEventListener("click", () => {
            const titleInput = document.getElementById("modal-arr-title");
            const timeSigSelect = document.getElementById("modal-arr-timesig");
            const instrumentsListContainer = document.getElementById("modal-instruments-list");
            const errorMsg = document.getElementById("modal-inst-error");

            if (!instrumentsListContainer) return;

            const checkedInputs = Array.from(
                instrumentsListContainer.querySelectorAll("input[type='checkbox']:checked")
            );

            if (checkedInputs.length === 0) {
                if (errorMsg) errorMsg.style.display = "block";
                return;
            }
            if (errorMsg) errorMsg.style.display = "none";

            const selectedTitle = (titleInput && titleInput.value.trim()) || "Novo arranjo";
            const selectedTimeSig = (timeSigSelect && timeSigSelect.value) || "4/4";

            const selectedInstruments = checkedInputs.map(input => {
                const presetKey = input.value;
                const preset = INSTRUMENT_PRESETS[presetKey];
                return {
                    id: presetKey,
                    name: preset.name,
                    iconSvg: preset.iconSvg,
                    volume: 50,
                    availableStrokes: [...preset.availableStrokes],
                    pattern: []
                };
            });

            // Reseta o estado global para o novo arranjo (o andamento escolhido é mantido)
            hydrateEditorState(scoreState, {
                title: selectedTitle,
                bpm: scoreState.bpm,
                timeSignature: selectedTimeSig,
                instruments: selectedInstruments,
            });
            resetLoopAndVolumes();

            const titleDisplay = document.getElementById("title-display");
            if (titleDisplay) {
                titleDisplay.textContent = selectedTitle;
            }

            detachFromSavedArrangement();
            modalOverlay.classList.remove("active");
            renderScore();
            showToast("Novo arranjo criado com sucesso!");
        });

        // Ação de Importar JSON dentro do Modal
        if (btnImport && importFileInput) {
            btnImport.addEventListener("click", () => {
                importFileInput.click();
            });
            // Tela inicial do convidado no celular
            document.getElementById("btn-study-import")?.addEventListener("click", () => {
                importFileInput.click();
            });

            importFileInput.addEventListener("change", (e) => {
                const file = e.target.files[0];
                if (!file) return;
                e.target.value = ""; // permite escolher o mesmo arquivo de novo depois

                const reader = new FileReader();
                reader.onload = (event) => {
                    try {
                        const importedData = JSON.parse(event.target.result);

                        if (!importedData.instruments || !Array.isArray(importedData.instruments)) {
                            throw new Error("Estrutura do arquivo JSON inválida.");
                        }

                        hydrateEditorState(scoreState, importedData);
                        resetLoopAndVolumes();

                        const titleDisplay = document.getElementById("title-display");
                        if (titleDisplay && scoreState.title) {
                            titleDisplay.textContent = scoreState.title;
                        }

                        detachFromSavedArrangement();
                        modalOverlay.classList.remove("active");
                        document.getElementById("study-empty")?.classList.remove("visible");
                        document.body.classList.remove("no-arrangement");
                        renderScore();
                        window.audioEngine?.preloadSamples(); // instrumentos do arquivo importado
                        showToast("Arranjo importado com sucesso!");
                    } catch (err) {
                        console.error("Erro ao importar JSON:", err);
                        showToast("Não foi possível importar. Use um arquivo .json de arranjo válido.", true);
                    }
                };
                reader.readAsText(file);
            });
        }
    }

    // Se for uma página limpa (sem ID na URL), abre o modal no carregamento inicial
    // (exceto quando o link pede o tour ou a ajuda, ex.: rodapé da biblioteca)
    const opensHelp = /[?&](tour|help)=/.test(window.location.search);
    // (aparelho de toque só tem o modo estudo: lá não se cria arranjo, só se abre um da biblioteca)
    if (!hasArrangementId && !opensHelp && !isTouchOnly()) {
        openNewArrangementModal();
    }
}