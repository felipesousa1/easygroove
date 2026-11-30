import { scoreState, currentArrangementId, setCurrentArrangementId, setIsDirty } from '../core/state.js';
import { historyManager } from '../core/history.js';
import { clampBpm } from '../core/constants.js';
import { showToast } from '../ui/toast.js';
import { renderScore } from '../ui/renderScore.js';
import { updateLoopBarVisuals } from '../ui/loop.js';

// Atualiza o destino do link da logo com base no estado de autenticação
export function updateLogoLink(isLoggedIn) {
    const logoLink = document.getElementById("header-logo-link");
    if (!logoLink) return;
    logoLink.href = isLoggedIn ? "/biblioteca" : "/";
}

// Convidado (sem login) não vê "Salvar Arranjo" nem "Minha Biblioteca" no menu principal
export function updateGuestMenu(isLoggedIn) {
    ["menu-opt-save", "menu-opt-library"].forEach(id => {
        const item = document.getElementById(id);
        if (item) item.hidden = !isLoggedIn;
    });
}

export function updateSaveButtonState(isLoggedIn) {
    const saveBtn = document.getElementById("btn-save-project");
    if (!saveBtn) return;

    if (isLoggedIn) {
        saveBtn.disabled = false;
        saveBtn.style.opacity = "1";
        saveBtn.style.cursor = "pointer";
        saveBtn.title = "Salvar Arranjo";
    } else {
        saveBtn.disabled = true;
        saveBtn.style.opacity = "0.4";
        saveBtn.style.cursor = "not-allowed";
        saveBtn.title = "Faça login para salvar o arranjo";
    }
}

export async function checkAuthStatus() {
    try {
        const response = await fetch("/api/auth/me", {
            credentials: "same-origin"
        });
        const isLoggedIn = response.ok;

        updateLogoLink(isLoggedIn);
        updateSaveButtonState(isLoggedIn);
        updateGuestMenu(isLoggedIn);

        return isLoggedIn;
    } catch {
        updateLogoLink(false);
        updateSaveButtonState(false);
        updateGuestMenu(false);
        return false;
    }
}

// Salvamento em andamento: um segundo clique (ou Ctrl+S) antes da resposta mandaria outro POST e o servidor
// recusaria com "já existe arranjo com este nome", pois o primeiro ainda não devolveu o id
let isSaving = false;

export async function saveCurrentArrangement() {
    const saveBtn = document.getElementById("btn-save-project");
    if ((saveBtn && saveBtn.disabled) || isSaving) return;
    isSaving = true;
    if (saveBtn) saveBtn.classList.add("is-saving");

    const { loopState, strokeFeedback, ...scoreDataToSave } = scoreState;

    const payload = {
        name: scoreState.title || "Sem Título",
        score_data: scoreDataToSave,
        collection_id: null
    };

    const isUpdating = currentArrangementId !== null;
    const url = isUpdating
        ? `/api/arrangements/${currentArrangementId}`
        : "/api/arrangements";
    const method = isUpdating ? "PUT" : "POST";

    try {
        const response = await fetch(url, {
            method: method,
            headers: {
                "Content-Type": "application/json"
            },
            credentials: "same-origin",
            body: JSON.stringify(payload)
        });

        if (response.status === 401) {
            // Sessão expirada: passa a se comportar como convidado
            updateSaveButtonState(false);
            updateGuestMenu(false);
            updateLogoLink(false);
            showToast("Sua sessão expirou. Faça login para salvar o arranjo.", true);
            return;
        }

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            const message = errData.detail || `Erro ao salvar: ${response.statusText}`;
            showToast(message, true);
            return;
        }

        const data = await response.json();

        if (!currentArrangementId) {
            setCurrentArrangementId(data.id);
            // Atualiza a URL cravando a rota /app?id=X
            window.history.replaceState(null, "", `/app?id=${data.id}`);
        }

        setIsDirty(false);
        showToast("Arranjo salvo com sucesso!");
    } catch (error) {
        console.error("Erro de conexão ao salvar:", error);
        showToast("Falha de conexão com o servidor.", true);
    } finally {
        isSaving = false;
        saveBtn?.classList.remove("is-saving");
    }
}

export function setupPersistenceEvents() {
    const saveBtn = document.getElementById("btn-save-project");
    if (saveBtn) {
        saveBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            saveCurrentArrangement();
        });
    }

    checkAuthStatus();
}
export async function loadArrangementFromURL() {
    const urlParams = new URLSearchParams(window.location.search);
    const arrangementId = urlParams.get("id");

    if (!arrangementId) return;

    try {
        const response = await fetch(`/api/arrangements/${arrangementId}`, {
            credentials: "same-origin"
        });

        if (response.status === 401) {
            updateLogoLink(false);
            updateSaveButtonState(false);
            updateGuestMenu(false);
            // Exibe o toast informativo mantendo o usuário no editor com as notas salvas na tela
            showToast("Faça login para abrir este arranjo.", true);
            return;
        }

        if (!response.ok) {
            throw new Error(`Arranjo #${arrangementId} não encontrado.`);
        }

        const arrangement = await response.json();

        if (arrangement && arrangement.score_data) {
            setCurrentArrangementId(arrangement.id);

            Object.assign(scoreState, arrangement.score_data);
            scoreState.bpm = clampBpm(scoreState.bpm);
            scoreState.loopState = {
                active: false,
                mode: scoreState.loopState?.mode || "measures",
                empty: true, // abre zerado: o loop só passa a valer depois que o usuário o define
                startMeasure: 0,
                endMeasure: Math.min(1, scoreState.measuresCount),
                startUnit: 0,
                endUnit: 0
            };

            const btnLoop = document.getElementById("btn-loop");
            if (btnLoop) btnLoop.classList.remove("active");

            if (window.audioEngine && audioEngine.isInitialized) {
                audioEngine.initInstruments();
            }

            renderScore();
            updateLoopBarVisuals();

            historyManager.undoStack = [];
            historyManager.redoStack = [];
            historyManager.updateButtonsState();
            setIsDirty(false);
        }
    } catch (error) {
        console.error("Erro ao carregar arranjo:", error);
        showToast("Não foi possível carregar o arranjo especificado.", true);
    }
}