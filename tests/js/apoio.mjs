// Montagem de partituras mínimas para os testes
import { createEmptyMeasureForSig } from "../../app/static/assets/js/core/scoreLogic.js";
import { INSTRUMENT_PRESETS } from "../../app/static/assets/js/core/constants.js";

export function instrumento(id, compassos = ["4/4"]) {
    const preset = INSTRUMENT_PRESETS[id.split("_")[0]];
    return {
        id,
        name: preset.name,
        availableStrokes: [...preset.availableStrokes],
        pattern: compassos.map(createEmptyMeasureForSig),
    };
}

export function partitura(formulas = ["4/4"], extras = {}) {
    return {
        timeSignature: "4/4",
        measuresCount: formulas.length,
        measuresConfig: formulas.map(timeSignature => ({ timeSignature })),
        repeats: [],
        instruments: [],
        loopState: { active: false, empty: true, mode: "measures", startMeasure: 0, endMeasure: 1, startUnit: 0, endUnit: 0 },
        ...extras,
    };
}
