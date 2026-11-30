import { TIME_SIGNATURES, INSTRUMENT_PRESETS } from './constants.js';

export let currentArrangementId = null;
export function setCurrentArrangementId(id) { currentArrangementId = id; }

// Gerenciamento Unificado do Clipboard
export let clipboard = null;

export function setClipboard(data) {
    clipboard = data;
    window.selectionClipboard = data;
}

export function getClipboard() {
    return clipboard;
}

// Aliases para manter compatibilidade com módulos antigos e shortcuts.js
export const copiedMeasureData = null;
export function setCopiedMeasureData(data) { setClipboard(data); }
export function setSelectionClipboard(data) { setClipboard(data); }

// Controle de alterações não salvas
export let isDirty = false;
export function setIsDirty(value) {
    isDirty = value;
}

// Solo (inst.solo) e ocultar (inst.hidden) fazem parte da partitura: são salvos com o arranjo e entram no desfazer.
// Com algum solo ativo só os instrumentos em solo ficam visíveis e tocam (mesmo que um deles estivesse oculto);
// sem solo vale o "ocultar" de cada instrumento.
// Cards com a barra de volume aberta (sobrevive aos re-renders)
export const openVolumePanels = new Set();

export function isInstrumentHidden(inst) {
    if (!inst) return false;
    const soloActive = scoreState.instruments.some(i => i.solo);
    return soloActive ? !inst.solo : Boolean(inst.hidden);
}

const savedAutoScroll = localStorage.getItem("easygroove_autoscroll");
const savedFeedback = localStorage.getItem("easygroove_feedback_sonoro");
const savedToolbar = localStorage.getItem("easygroove_toolbar");

export const scoreState = {
    title: "Novo arranjo",
    bpm: 90,
    timeSignature: "4/4",
    measuresCount: 1,
    selectedSelection: [],
    autoScroll: savedAutoScroll !== null ? JSON.parse(savedAutoScroll) : false,
    strokeFeedback: savedFeedback !== null ? JSON.parse(savedFeedback) : true,
    toolbarVisible: savedToolbar !== null ? JSON.parse(savedToolbar) : true,
    measuresConfig: [
        { timeSignature: "4/4" }
    ],
    loopState: {
        active: false,
        mode: "measures", // "measures" (travado em compassos) | "free" (encaixe por subdivisão)
        empty: true, // true = loop zerado, sem intervalo definido (padrão ao abrir: desativado e sem ocupar o arranjo todo)
        startMeasure: 0,
        endMeasure: 1, // exclusivo; === measuresCount com endUnit 0 = fim da partitura
        startUnit: 0, // deslocamento em subdivisões dentro do compasso inicial (modo livre)
        endUnit: 0 // deslocamento em subdivisões dentro do compasso final (modo livre)
    },
    activeTool: {
        instrumentId: "surdo1",
        strokeType: "pele-aberto"
    },
    instruments: [
        {
            id: "surdo1",
            name: "Surdo 1ª",
            iconSvg: "assets/icons/inst-surdo1.svg",
            volume: 50,
            availableStrokes: [...INSTRUMENT_PRESETS.surdo1.availableStrokes],
            pattern: []
        },
        {
            id: "surdo2",
            name: "Surdo 2ª",
            iconSvg: "assets/icons/inst-surdo2.svg",
            volume: 50,
            availableStrokes: [...INSTRUMENT_PRESETS.surdo2.availableStrokes],
            pattern: []
        },
        {
            id: "surdo3",
            name: "Surdo 3ª",
            iconSvg: "assets/icons/inst-surdo3.svg",
            volume: 50,
            availableStrokes: [...INSTRUMENT_PRESETS.surdo3.availableStrokes],
            pattern: []
        },
        {
            id: "caixa",
            name: "Caixa",
            iconSvg: "assets/icons/inst-caixa.svg",
            volume: 50,
            availableStrokes: [...INSTRUMENT_PRESETS.caixa.availableStrokes],
            pattern: []
        },
        {
            id: "repique",
            name: "Repique",
            iconSvg: "assets/icons/inst-repique.svg",
            volume: 50,
            availableStrokes: [...INSTRUMENT_PRESETS.repique.availableStrokes],
            pattern: []
        },
        {
            id: "chocalho",
            name: "Chocalho",
            iconSvg: "assets/icons/inst-chocalho.svg",
            volume: 50,
            availableStrokes: [...INSTRUMENT_PRESETS.chocalho.availableStrokes],
            pattern: []
        },
        {
            id: "tamborim",
            name: "Tamborim",
            iconSvg: "assets/icons/inst-tamborim.svg",
            volume: 50,
            availableStrokes: [...INSTRUMENT_PRESETS.tamborim.availableStrokes],
            pattern: []
        }
    ]
};

// Retorna a estrutura de compasso em Objetos de Tempo
export function createEmptyMeasureForSig(timeSigKey = scoreState.timeSignature) {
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

// Manter essa função para retrocompatibilidade com o estado padrão "4/4"
export function createEmptyMeasure() {
    return createEmptyMeasureForSig(scoreState.timeSignature || "4/4");
}