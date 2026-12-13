import { scoreState, setClipboard, getClipboard } from '../core/state.js';
import { createEmptyMeasureAt, getInstrumentFamily, checkPasteCompatibility as checkCompatibility } from '../core/scoreLogic.js';
import { historyManager } from '../core/history.js';
import { showToast } from '../ui/toast.js';
import { renderScore } from '../ui/renderScore.js';

export { getInstrumentFamily };

// Cópia de seleção (suporta 1 ou mais instrumentos e compassos)
export function copySelectedMeasures() {
    if (!scoreState.selectedSelection || scoreState.selectedSelection.length === 0) return false;

    const selectionByInst = {};
    scoreState.selectedSelection.forEach(item => {
        if (!selectionByInst[item.instId]) {
            selectionByInst[item.instId] = [];
        }
        selectionByInst[item.instId].push(item.measureIndex);
    });

    const items = [];
    scoreState.instruments.forEach(inst => {
        if (selectionByInst[inst.id]) {
            const sortedMeasures = [...selectionByInst[inst.id]].sort((a, b) => a - b);
            const copiedPatterns = sortedMeasures.map(m => JSON.parse(JSON.stringify(inst.pattern[m] || createEmptyMeasureAt(scoreState, m))));
            const copiedSignatures = sortedMeasures.map(m => {
                return scoreState.measuresConfig?.[m]?.timeSignature || scoreState.timeSignature || "4/4";
            });

            items.push({
                instId: inst.id,
                measures: sortedMeasures,
                patterns: copiedPatterns,
                timeSignatures: copiedSignatures
            });
        }
    });

    setClipboard({
        type: "selection",
        items: items
    });

    const totalMeasures = items.reduce((acc, curr) => acc + curr.patterns.length, 0);
    showToast(`${totalMeasures} bloco(s) de compasso copiados`);
    renderScore();
    return true;
}

export function cutSelectedMeasures() {
    if (copySelectedMeasures()) {
        historyManager.pushState();
        clearSelectedMeasures(false);
        renderScore();
    }
}

export function clearSelectedMeasures(showNotification = true) {
    if (!scoreState.selectedSelection || scoreState.selectedSelection.length === 0) return;

    historyManager.pushState();

    scoreState.selectedSelection.forEach(item => {
        const inst = scoreState.instruments.find(i => i.id === item.instId);
        if (inst && inst.pattern[item.measureIndex]) {
            const measurePattern = inst.pattern[item.measureIndex];
            measurePattern.forEach(beatObj => {
                if (beatObj && beatObj.notes) {
                    beatObj.notes = new Array(beatObj.subdivisions).fill(null);
                    delete beatObj.hands;
                }
            });
        }
    });

    if (showNotification) showToast("Conteúdo limpo.");
    renderScore();
}

// Verifica se os dados do clipboard podem ser colados a partir do ponto de destino
export function checkPasteCompatibility(targetInstId, targetMeasureIndex) {
    return checkCompatibility(getClipboard(), scoreState, targetInstId, targetMeasureIndex);
}

export function pasteClipboardToTarget(targetInstId, targetMeasureIndex) {
    const activeClipboard = getClipboard();
    if (!activeClipboard) return;

    if (activeClipboard.type === "column" || activeClipboard.instruments) {
        pasteFullColumnMeasure(targetMeasureIndex);
        return;
    }

    const status = checkPasteCompatibility(targetInstId, targetMeasureIndex);
    if (!status.compatible) {
        showToast(status.reason, true);
        return;
    }

    historyManager.pushState();

    const items = activeClipboard.items || [];
    const targetInstIndex = scoreState.instruments.findIndex(i => i.id === targetInstId);

    items.forEach((sourceItem, i) => {
        const destInst = scoreState.instruments[targetInstIndex + i];
        if (destInst) {
            sourceItem.patterns.forEach((pattern, offset) => {
                const destMeasure = targetMeasureIndex + offset;
                if (destMeasure < scoreState.measuresCount) {
                    destInst.pattern[destMeasure] = JSON.parse(JSON.stringify(pattern));
                }
            });
        }
    });

    showToast("Conteúdo colado com sucesso!");
    renderScore();
}

export function copyFullColumnMeasure(measureIndex) {
    const currentSig = scoreState.measuresConfig?.[measureIndex]?.timeSignature || scoreState.timeSignature || "4/4";

    setClipboard({
        type: "column",
        measureIndex: measureIndex,
        timeSignature: currentSig,
        instruments: scoreState.instruments.map(inst => ({
            instrumentId: inst.id,
            pattern: JSON.parse(JSON.stringify(inst.pattern[measureIndex] || []))
        }))
    });

    showToast(`Compasso ${measureIndex + 1} copiado`);
    renderScore();
}

export function pasteFullColumnMeasure(targetMeasureIndex) {
    const activeClipboard = getClipboard();
    if (!activeClipboard) return;

    historyManager.pushState();

    if (!scoreState.measuresConfig) scoreState.measuresConfig = [];

    if (activeClipboard.timeSignature) {
        scoreState.measuresConfig[targetMeasureIndex] = { timeSignature: activeClipboard.timeSignature };
    }

    const rawItems = activeClipboard.instruments || [];
    rawItems.forEach(copiedItem => {
        const inst = scoreState.instruments.find(i => i.id === copiedItem.instrumentId);
        if (inst) {
            inst.pattern[targetMeasureIndex] = JSON.parse(JSON.stringify(copiedItem.pattern));
        }
    });

    showToast("Coluna e métrica coladas com sucesso!");
    renderScore();
}