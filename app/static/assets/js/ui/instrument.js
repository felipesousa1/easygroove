import { scoreState, openVolumePanels } from '../core/state.js';
import { createEmptyMeasureAt } from '../core/scoreLogic.js';
import { INSTRUMENT_PRESETS, getVolumeIcon } from '../core/constants.js';
import { historyManager } from '../core/history.js';
import { isStudyMode, isTouchOnly } from '../core/mode.js';
import { updateToolbarPalettes } from './toolbar.js';
import { renderScore } from './renderScore.js';
import { showToast } from './toast.js';

export function setupInstrumentControlEvents() {
    const sidebarList = document.getElementById("instruments-sidebar-list");
    const addInstBtn = document.getElementById("btn-open-add-instrument");
    const addInstDropdown = document.getElementById("add-instrument-dropdown");

    let draggedInstId = null;

    if (addInstBtn && addInstDropdown) {
        addInstDropdown.innerHTML = "";
        Object.keys(INSTRUMENT_PRESETS).forEach(typeKey => {
            const preset = INSTRUMENT_PRESETS[typeKey];
            const item = document.createElement("button");
            item.type = "button";
            item.className = "inst-dropdown-item";
            item.innerHTML = `<img src="${preset.iconSvg}" class="ui-icon-inst-sm" alt="${preset.name}"> <span>${preset.name}</span>`;
            item.addEventListener("click", () => {
                if (isStudyMode()) return;
                addNewInstrument(typeKey);
                addInstDropdown.classList.remove("visible");
            });
            addInstDropdown.appendChild(item);
        });

        // O menu vai para o <body> e fica "fixed": dentro da barra lateral ele ficava atrás do cabeçalho e da régua de
        // compassos (outro contexto de empilhamento) e era cortado pelo container rolável. A posição é calculada na área
        // visível do editor: abre para baixo se couber, senão para cima, e rola por dentro se nem assim couber.
        document.body.appendChild(addInstDropdown);
        addInstDropdown.addEventListener("click", (e) => e.stopPropagation()); // clicar na barra de rolagem não fecha
        const GAP = 8;
        const placeAddMenu = () => {
            const btn = addInstBtn.getBoundingClientRect();
            const area = document.querySelector(".score-viewport")?.getBoundingClientRect();
            const minTop = (area ? area.top : 0) + GAP; // abaixo do cabeçalho do app
            const maxBottom = window.innerHeight - GAP;

            addInstDropdown.style.maxHeight = "";
            const height = Math.min(addInstDropdown.scrollHeight + 4, maxBottom - minTop); // + bordas

            let top = btn.bottom + GAP;
            if (top + height > maxBottom) top = btn.top - GAP - height;
            top = Math.min(Math.max(top, minTop), maxBottom - height); // botão fora da tela: fica na área visível

            const width = addInstDropdown.offsetWidth;
            addInstDropdown.style.top = `${top}px`;
            addInstDropdown.style.left = `${Math.max(GAP, Math.min(btn.left, window.innerWidth - width - GAP))}px`;
            addInstDropdown.style.maxHeight = `${height}px`;
        };
        const closeAddMenu = () => addInstDropdown.classList.remove("visible");

        addInstBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            if (isStudyMode()) return;
            const opening = !addInstDropdown.classList.contains("visible");
            addInstDropdown.classList.toggle("visible", opening);
            if (opening) placeAddMenu();
        });
        // Fixo na tela: se a página rolar ou a janela mudar de tamanho, fecha em vez de ficar solto do botão
        document.querySelector(".score-viewport")?.addEventListener("scroll", closeAddMenu, { passive: true });
        window.addEventListener("resize", closeAddMenu);
    }

    if (sidebarList) {
        // Previne o drag-and-drop do card ao interagir com sliders ou inputs
        sidebarList.addEventListener("dragstart", (e) => {
            if (
                isStudyMode() ||
                e.target.closest(".vol-slider") ||
                e.target.closest("input") ||
                e.target.closest(".vol-display-box") ||
                e.target.closest(".inst-vol-panel") ||
                e.target.closest(".btn-inst-act")
            ) {
                e.preventDefault();
                return;
            }

            const card = e.target.closest(".instrument-card");
            if (!card) return;
            draggedInstId = card.dataset.instrumentId;
            card.classList.add("dragging");
            e.dataTransfer.effectAllowed = "move";
        });

        // Atualização do Evento de Duplo Clique no Sidebar
        sidebarList.addEventListener("dblclick", (e) => {
            const card = e.target.closest(".instrument-card");
            if (!card || isStudyMode()) return;

            const instId = card.dataset.instrumentId;
            const inst = scoreState.instruments.find(i => i.id === instId);

            if (inst) {
                e.stopPropagation();
                startRenameInstrument(card, inst);
            }
        });

        // Um arrasto do slider = um único passo de desfazer
        let sliderHistoryPushed = false;
        sidebarList.addEventListener("change", (e) => {
            if (e.target.classList.contains("vol-slider")) sliderHistoryPushed = false;
        });

        sidebarList.addEventListener("input", (e) => {
            if (e.target.classList.contains("vol-slider")) {
                if (!sliderHistoryPushed) {
                    historyManager.pushState();
                    sliderHistoryPushed = true;
                }
                const instId = e.target.dataset.instId;
                const val = parseInt(e.target.value, 10);
                updateInstrumentVolume(instId, val);
            }
        });

        sidebarList.addEventListener("click", (e) => {
            const volBox = e.target.closest(".vol-display-box");
            if (volBox) {
                e.stopPropagation();
                const volText = volBox.querySelector(".vol-text");
                const volInput = volBox.querySelector(".vol-direct-input");
                const volPercent = volBox.querySelector(".vol-percent");
                const instId = volBox.dataset.instId;

                volText.style.display = "none";
                volInput.style.display = "block";
                volPercent.style.display = "inline";
                volInput.focus();
                volInput.select();

                function commitVolume() {
                    let val = parseInt(volInput.value, 10);
                    if (isNaN(val)) val = 0;
                    val = Math.max(0, Math.min(100, val));
                    const volInst = scoreState.instruments.find(i => i.id === instId);
                    if (volInst && volInst.volume !== val) historyManager.pushState();
                    updateInstrumentVolume(instId, val);
                    volInput.style.display = "none";
                    volPercent.style.display = "none";
                    volText.style.display = "block";
                }

                volInput.onkeydown = (evt) => {
                    if (evt.key === "Enter") commitVolume();
                    if (evt.key === "Escape") {
                        volInput.style.display = "none";
                        volPercent.style.display = "none";
                        volText.style.display = "block";
                    }
                };
                volInput.onblur = commitVolume;
                return;
            }

            // Celular: os botões de ocultar/solo não existem; um toque simples no card oculta ou exibe o instrumento
            // (os controles de volume ficam de fora, para o arrasto do slider não ocultar o card)
            if (isTouchOnly()) {
                const touchedCard = e.target.closest(".instrument-card");
                if (touchedCard && !e.target.closest(".inst-vol-panel")) {
                    runInstrumentAction("toggle-hide-inst", touchedCard.dataset.instrumentId);
                }
                return;
            }

            const actBtn = e.target.closest(".btn-inst-act");
            if (actBtn) {
                e.stopPropagation();
                if (actBtn.dataset.action === "toggle-volume") {
                    toggleVolumePanel(actBtn.dataset.instId);
                    return;
                }
                runInstrumentAction(actBtn.dataset.action, actBtn.dataset.instId);
                return;
            }
        });

        sidebarList.addEventListener("dragover", (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            const targetCard = e.target.closest(".instrument-card");
            if (!targetCard || targetCard.dataset.instrumentId === draggedInstId) return;

            const rect = targetCard.getBoundingClientRect();
            const isTop = (e.clientY - rect.top) < (rect.height / 2);
            targetCard.classList.toggle("drag-over-top", isTop);
            targetCard.classList.toggle("drag-over-bottom", !isTop);
        });

        sidebarList.addEventListener("dragleave", (e) => {
            const targetCard = e.target.closest(".instrument-card");
            if (targetCard) {
                targetCard.classList.remove("drag-over-top", "drag-over-bottom");
            }
        });

        sidebarList.addEventListener("drop", (e) => {
            e.preventDefault();
            if (isStudyMode()) return;
            const targetCard = e.target.closest(".instrument-card");
            if (!targetCard || !draggedInstId) return;

            const targetInstId = targetCard.dataset.instrumentId;
            if (targetInstId === draggedInstId) return;

            const fromIndex = scoreState.instruments.findIndex(i => i.id === draggedInstId);
            let toIndex = scoreState.instruments.findIndex(i => i.id === targetInstId);

            const rect = targetCard.getBoundingClientRect();
            const isBottom = (e.clientY - rect.top) >= (rect.height / 2);
            if (isBottom) toIndex++;

            if (fromIndex !== -1 && toIndex !== -1) {
                historyManager.pushState();
                const [moved] = scoreState.instruments.splice(fromIndex, 1);
                const insertIndex = fromIndex < toIndex ? toIndex - 1 : toIndex;
                scoreState.instruments.splice(insertIndex, 0, moved);
                renderScore();
            }
        });

        sidebarList.addEventListener("dragend", () => {
            draggedInstId = null;
            document.querySelectorAll(".instrument-card").forEach(c => {
                c.classList.remove("dragging", "drag-over-top", "drag-over-bottom");
            });
        });
    }

    document.addEventListener("click", () => {
        if (addInstDropdown) addInstDropdown.classList.remove("visible");
        document.querySelectorAll(".volume-popover").forEach(p => p.classList.remove("visible"));
    });
}

// Abre/fecha a barra de volume do card (não mexe no arranjo, então não entra no desfazer nem re-renderiza)
function setVolumePanel(card, open) {
    const instId = card.dataset.instrumentId;
    if (open) openVolumePanels.add(instId); else openVolumePanels.delete(instId);
    card.classList.toggle("vol-open", open);
}

function toggleVolumePanel(instId) {
    const card = document.querySelector(`.instrument-card[data-instrument-id="${instId}"]`);
    if (card) setVolumePanel(card, !card.classList.contains("vol-open"));
}

// Clique fora do card fecha as barras de volume abertas
document.addEventListener("click", (e) => {
    document.querySelectorAll(".instrument-card.vol-open").forEach(card => {
        if (!card.contains(e.target)) setVolumePanel(card, false);
    });
});

// Ações dos botões do card (ocultar, solo, duplicar, limpar, excluir; todas entram no desfazer). Renomear (duplo clique) e mover (arrastar) ficam
// nos próprios eventos do card.
// Ações que mexem na estrutura (duplicar, limpar, excluir): bloqueadas no modo estudo
const STRUCTURAL_ACTIONS = ["duplicate-inst", "clear-inst", "delete-inst"];

function runInstrumentAction(action, instId) {
    if (isStudyMode() && STRUCTURAL_ACTIONS.includes(action)) return;
    const instIndex = scoreState.instruments.findIndex(i => i.id === instId);
    if (instIndex === -1) return;
    const inst = scoreState.instruments[instIndex];

    if (action === "delete-inst" && scoreState.instruments.length <= 1) {
        showToast("O arranjo precisa ter no mínimo 1 instrumento.", true);
        return;
    }

    historyManager.pushState();

    if (action === "toggle-hide-inst") {
        inst.hidden = !inst.hidden;
    } else if (action === "toggle-solo-inst") {
        if (inst.solo) delete inst.solo; else inst.solo = true;
    } else if (action === "delete-inst") {
        scoreState.instruments.splice(instIndex, 1);
        if (scoreState.activeTool.instrumentId === instId) {
            scoreState.activeTool.instrumentId = scoreState.instruments[0].id;
        }
    } else if (action === "duplicate-inst") {
        const cloned = {
            ...JSON.parse(JSON.stringify(inst)),
            id: `${inst.id.split('_')[0]}_${Date.now()}`,
            name: `${inst.name} (Cópia)`
        };
        delete cloned.solo; // a cópia não herda o solo
        scoreState.instruments.splice(instIndex + 1, 0, cloned);
    } else if (action === "clear-inst") {
        inst.pattern = inst.pattern.map((_, m) => createEmptyMeasureAt(scoreState, m));
    } else {
        return;
    }

    window.audioEngine?.updateMasterGain?.();
    renderScore();
}

// Função isolada e robusta para ativar a edição do nome
function startRenameInstrument(card, inst) {
    const nameEl = card.querySelector(".inst-name");
    const inputEl = card.querySelector(".inst-name-input");

    if (!nameEl || !inputEl) return;

    nameEl.style.display = "none";
    inputEl.style.display = "block";
    inputEl.focus();
    inputEl.select();

    let isCommitted = false;

    function commitName() {
        if (isCommitted) return;
        isCommitted = true;

        const newName = inputEl.value.trim() || inst.name;
        if (newName !== inst.name) historyManager.pushState();
        inst.name = newName;
        nameEl.textContent = newName;
        inputEl.style.display = "none";
        nameEl.style.display = "block";

        updateToolbarPalettes();
    }

    // Enter confirma, Escape cancela
    function handleKeyDown(evt) {
        if (evt.key === "Enter") {
            evt.preventDefault();
            commitName();
            inputEl.blur();
        } else if (evt.key === "Escape") {
            evt.preventDefault();
            isCommitted = true; // Cancela sem alterar
            inputEl.value = inst.name;
            inputEl.style.display = "none";
            nameEl.style.display = "block";
            inputEl.blur();
        }
    }

    inputEl.addEventListener("keydown", handleKeyDown);
    inputEl.addEventListener("blur", commitName, { once: true });
}

export function updateInstrumentVolume(instId, volume) {
    const inst = scoreState.instruments.find(i => i.id === instId);
    if (!inst) return;

    inst.volume = volume;

    const card = document.querySelector(`.instrument-card[data-instrument-id="${instId}"]`);
    if (card) {
        const slider = card.querySelector(".vol-slider");
        const muteImg = card.querySelector(".btn-vol img");
        const volText = card.querySelector(".vol-text");
        const numInput = card.querySelector(".volume-number-input");

        if (slider) { slider.value = volume; slider.style.setProperty("--vol", `${volume}%`); } // --vol: parte preenchida da barra (celular)
        if (volText) volText.textContent = `${volume}%`;
        if (numInput) numInput.value = volume;
        if (muteImg) muteImg.src = getVolumeIcon(volume);
    }

    if (window.audioEngine) {
        audioEngine.setInstrumentVolume(instId, volume);
    }
}

export function addNewInstrument(typeKey) {
    const preset = INSTRUMENT_PRESETS[typeKey];
    if (!preset || isStudyMode()) return;

    historyManager.pushState();

    const uniqueId = `${typeKey}_${Date.now()}`;
    const newInst = {
        id: uniqueId,
        name: preset.name,
        iconSvg: preset.iconSvg,
        volume: 50,
        availableStrokes: [...preset.availableStrokes],
        pattern: []
    };

    scoreState.instruments.push(newInst);
    scoreState.activeTool.instrumentId = uniqueId;

    if (window.audioEngine && audioEngine.isInitialized) {
        audioEngine.initInstrumentChannel(newInst);
    }

    renderScore();
}