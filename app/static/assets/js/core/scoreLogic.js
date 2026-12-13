// Regras puras da partitura: sem DOM, sem Tone.js e sem estado global (o estado chega por parâmetro),
// para o editor e a biblioteca usarem e para poderem ser testadas fora do navegador (tests/js/).
import {
    TIME_SIGNATURES, STROKE_DEFINITIONS, INSTRUMENT_PRESETS, sanitizeStrokes, clampBpm
} from './constants.js';

// Fórmula do compasso m: a do próprio compasso, senão a do arranjo, senão 4/4
export function getMeasureSignature(state, m) {
    return state.measuresConfig?.[m]?.timeSignature || state.timeSignature || "4/4";
}

export function getMeasureConfig(state, m) {
    return TIME_SIGNATURES[getMeasureSignature(state, m)] || TIME_SIGNATURES["4/4"];
}

// Compasso vazio: uma entrada por tempo, com as subdivisões padrão da fórmula
export function createEmptyMeasureForSig(timeSigKey) {
    const config = TIME_SIGNATURES[timeSigKey] || TIME_SIGNATURES["4/4"];
    const measureData = [];
    for (let b = 0; b < config.beats; b++) {
        measureData.push({
            subdivisions: config.subdivisions,
            notes: new Array(config.subdivisions).fill(null)
        });
    }
    return measureData;
}

// Compasso vazio para a posição m: cada compasso pode ter a sua própria fórmula
export function createEmptyMeasureAt(state, m) {
    return createEmptyMeasureForSig(getMeasureSignature(state, m));
}

export function getInstrumentFamily(instId) {
    if (!instId) return "";
    if (instId.startsWith("surdo")) return "surdo";
    return instId.split("_")[0];
}

// Verifica se uma lista de compassos/padrões está totalmente vazia (apenas pausas/nulos)
export function isPatternEmpty(patterns) {
    if (!patterns || patterns.length === 0) return true;
    return patterns.every(measure => {
        if (!measure) return true;
        return measure.every(beat => {
            if (!beat || !beat.notes) return true;
            return beat.notes.every(note => note === null || note === "empty") && !(beat.hands || []).some(Boolean);
        });
    });
}

// Primeiro toque dos padrões que o instrumento não sabe tocar (a mesma família não basta: o Surdo 3ª tem toques que o 1ª e o 2ª não têm)
export function findUnsupportedStroke(patterns, inst) {
    const preset = INSTRUMENT_PRESETS[inst.id.split("_")[0]];
    const allowed = new Set(preset ? preset.availableStrokes : sanitizeStrokes(inst.availableStrokes));
    const notes = patterns.flatMap(measure => (measure || []).flatMap(beat => beat?.notes || []));
    return sanitizeStrokes(notes.filter(note => note && note !== "empty")).find(note => !allowed.has(note));
}

// Verifica se os dados do clipboard podem ser colados a partir do ponto de destino
export function checkPasteCompatibility(activeClipboard, state, targetInstId, targetMeasureIndex) {
    if (!activeClipboard) return { compatible: false, reason: "Nenhum conteúdo no clipboard." };

    if (activeClipboard.type === "column" || activeClipboard.instruments) {
        return { compatible: true };
    }

    const items = activeClipboard.items || [];
    if (items.length === 0) return { compatible: false, reason: "Clipboard vazio." };

    const targetInstIndex = state.instruments.findIndex(i => i.id === targetInstId);
    if (targetInstIndex === -1) return { compatible: false, reason: "Instrumento de destino inválido." };

    for (let i = 0; i < items.length; i++) {
        const sourceItem = items[i];
        const destInst = state.instruments[targetInstIndex + i];

        if (!destInst) {
            return { compatible: false, reason: "Não há linhas suficientes no destino para colar todos os instrumentos." };
        }

        // Validação de Família de Instrumentos:
        // Se o padrão copiado estiver completamente VAZIO (sem notas), a colagem é permitida em qualquer instrumento
        const isEmpty = isPatternEmpty(sourceItem.patterns);
        if (!isEmpty) {
            const sourceFamily = getInstrumentFamily(sourceItem.instId);
            const destFamily = getInstrumentFamily(destInst.id);

            if (sourceFamily !== destFamily) {
                return {
                    compatible: false,
                    reason: `Incompatível: ${destInst.name} não é da mesma família do instrumento copiado.`
                };
            }
        }

        const unsupported = findUnsupportedStroke(sourceItem.patterns, destInst);
        if (unsupported) {
            const label = STROKE_DEFINITIONS[unsupported]?.label || unsupported;
            return { compatible: false, reason: `Incompatível: ${destInst.name} não tem o toque "${label}".` };
        }

        // Validação de Métricas / Quantidade de Tempos
        for (let offset = 0; offset < sourceItem.patterns.length; offset++) {
            const destMeasure = targetMeasureIndex + offset;
            if (destMeasure < state.measuresCount) {
                const destSig = getMeasureSignature(state, destMeasure);
                const sourceSig = sourceItem.timeSignatures?.[offset] || "4/4";

                const destBeats = TIME_SIGNATURES[destSig]?.beats || 4;
                const sourceBeats = TIME_SIGNATURES[sourceSig]?.beats || 4;

                if (destBeats !== sourceBeats) {
                    return {
                        compatible: false,
                        reason: `Métrica incompatível no compasso ${destMeasure + 1} (${sourceBeats} tempos copiados vs ${destBeats} tempos no destino).`
                    };
                }
            }
        }
    }

    return { compatible: true };
}

// Arranjos salvos guardam a lista de toques da época em que o instrumento foi criado:
// o preset é a fonte da verdade, então toques novos aparecem também nos arranjos antigos
export function refreshInstrumentStrokes(inst) {
    // Higieniza as chaves do instrumento caso venham de um JSON antigo
    inst.availableStrokes = sanitizeStrokes(inst.availableStrokes);

    const preset = INSTRUMENT_PRESETS[inst.id.split("_")[0]];
    if (preset) inst.availableStrokes = [...preset.availableStrokes];
}

// Converte os toques com nomes antigos gravados nas notas (sem isso eles somem da grade e não tocam).
// Tolera instrumentos e compassos fora do formato esperado, deixando-os como estão.
export function upgradeLegacyNotes(instruments) {
    if (!Array.isArray(instruments)) return;
    instruments.forEach(inst => {
        if (!Array.isArray(inst?.pattern)) return;
        inst.pattern.forEach(measure => {
            if (!Array.isArray(measure)) return;
            measure.forEach(beat => {
                if (Array.isArray(beat?.notes)) beat.notes = sanitizeStrokes(beat.notes);
            });
        });
    });
}

// Preferências de quem usa o editor (guardadas no navegador): não fazem parte do arranjo. Arranjos e JSONs antigos
// ainda as trazem, por isso são retiradas também na abertura. autoScrollEnabled é o nome antigo de autoScroll.
export function withoutPreferences(data) {
    const { autoScroll, autoScrollEnabled, strokeFeedback, toolbarVisible, ...score } = data;
    return score;
}

// Aplica um arranjo salvo ou importado ao estado do editor
export function hydrateEditorState(state, data) {
    // Campos ausentes recebem o padrão: nada pode sobrar do arranjo que estava na tela
    Object.assign(state, {
        title: "Novo arranjo",
        bpm: 90,
        timeSignature: "4/4",
        measuresCount: 1,
        measuresConfig: [],
        repeats: [],
    }, withoutPreferences(data));
    state.selectedSelection = [];
    upgradeLegacyNotes(state.instruments);
    state.bpm = clampBpm(state.bpm);

    // Uma entrada por compasso (o menu de compasso insere e troca por posição): a que faltar usa a fórmula do arranjo
    const configs = Array.isArray(state.measuresConfig) ? state.measuresConfig : [];
    state.measuresConfig = Array.from(
        { length: state.measuresCount },
        (_, m) => configs[m] || { timeSignature: state.timeSignature || "4/4" }
    );
    state.loopState = {
        active: false,
        mode: state.loopState?.mode || "measures",
        empty: true, // abre zerado: o loop só passa a valer depois que o usuário o define
        startMeasure: 0,
        endMeasure: Math.min(1, state.measuresCount),
        startUnit: 0,
        endUnit: 0
    };
    return state;
}

// Aplica um arranjo ao estado usado para ouvir na biblioteca (sem herdar dados do anterior)
export function hydratePlayerState(state, data) {
    Object.assign(state, {
        bpm: 90,
        timeSignature: "4/4",
        measuresCount: 1,
        measuresConfig: [],
        repeats: [],
    }, withoutPreferences(data));
    upgradeLegacyNotes(state.instruments);
    state.bpm = clampBpm(state.bpm, 90);

    state.loopState = {
        active: false, mode: "measures", empty: true,
        startMeasure: 0, endMeasure: Math.min(1, state.measuresCount), startUnit: 0, endUnit: 0,
    };
    return state;
}
