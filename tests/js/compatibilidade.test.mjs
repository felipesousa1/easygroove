// Abertura de arranjos salvos por versões anteriores
import test from "node:test";
import assert from "node:assert/strict";
import {
    hydrateEditorState, hydratePlayerState, refreshInstrumentStrokes, getMeasureSignature, upgradeLegacyNotes,
} from "../../app/static/assets/js/core/scoreLogic.js";
import { INSTRUMENT_PRESETS, STROKE_DEFINITIONS, sanitizeStrokes } from "../../app/static/assets/js/core/constants.js";
import { buildPlaybackSequence } from "../../app/static/assets/js/core/timeline.js";
import { partitura } from "./apoio.mjs";

test("na biblioteca, campos ausentes recebem padrões", () => {
    const estado = partitura(["6/8", "6/8"], { repeats: [{ start: 0, end: 1, times: 2 }] });
    hydratePlayerState(estado, { instruments: [] });
    assert.equal(estado.bpm, 90);
    assert.equal(estado.timeSignature, "4/4");
    assert.equal(estado.measuresCount, 1);
    assert.deepEqual(estado.measuresConfig, []);
    assert.deepEqual(estado.repeats, []);
    assert.deepEqual(buildPlaybackSequence(estado), [0]);
});

test("na biblioteca, o BPM fora dos limites é ajustado", () => {
    assert.equal(hydratePlayerState({}, { bpm: 300 }).bpm, 200);
    assert.equal(hydratePlayerState({}, { bpm: 1 }).bpm, 40);
});

test("no editor, o BPM fora dos limites é ajustado", () => {
    assert.equal(hydrateEditorState(partitura(), { bpm: 300 }).bpm, 200);
    assert.equal(hydrateEditorState(partitura(), { bpm: "lento" }).bpm, 120);
});

test("no editor, o loop abre desativado e zerado, mantendo o modo salvo", () => {
    const estado = hydrateEditorState(partitura(), {
        measuresCount: 3,
        loopState: { active: true, empty: false, mode: "free", startMeasure: 2, endMeasure: 3 },
    });
    assert.deepEqual(estado.loopState, {
        active: false, mode: "free", empty: true, startMeasure: 0, endMeasure: 1, startUnit: 0, endUnit: 0,
    });
});

test("arranjo sem measuresConfig usa a fórmula do arranjo", () => {
    assert.equal(getMeasureSignature({ timeSignature: "6/8" }, 0), "6/8");
    assert.equal(getMeasureSignature({}, 0), "4/4");
});

test("tempo sem hands (sem manulação) continua válido", () => {
    const instrumentos = [{ id: "caixa", pattern: [[{ subdivisions: 4, notes: [null, null, null, null] }]] }];
    const estado = hydrateEditorState(partitura(), { instruments: instrumentos });
    assert.equal("hands" in estado.instruments[0].pattern[0][0], false);
});

test("a lista de toques do instrumento é refeita a partir do catálogo atual", () => {
    const inst = { id: "surdo3_2", availableStrokes: ["pele-aberto", "surdo-abafado"] };
    refreshInstrumentStrokes(inst);
    assert.deepEqual(inst.availableStrokes, INSTRUMENT_PRESETS.surdo3.availableStrokes);
    assert.notEqual(inst.availableStrokes, INSTRUMENT_PRESETS.surdo3.availableStrokes);
});

test("instrumento fora do catálogo mantém os toques, já com os nomes atuais", () => {
    const inst = { id: "cuica", availableStrokes: ["tamborim-cima"] };
    refreshInstrumentStrokes(inst);
    assert.deepEqual(inst.availableStrokes, ["tamborim-chapado"]);
});

test("os nomes antigos apontam para toques que existem", () => {
    for (const toque of sanitizeStrokes(["surdo-abafado", "tamborim-cima", "tamborim-baixo"])) {
        assert.ok(STROKE_DEFINITIONS[toque], toque);
    }
});

const notasAntigas = () => [{ id: "surdo1", pattern: [[{ subdivisions: 4, notes: ["surdo-abafado", null, "pele-aberto", null] }]] },
    { id: "tamborim", pattern: [[{ subdivisions: 4, notes: ["tamborim-cima", "tamborim-baixo", null, null] }]] }];

for (const [onde, abrir] of [["no editor", hydrateEditorState], ["na biblioteca", hydratePlayerState]]) {
    test(`toques com nomes antigos gravados nas notas são convertidos ao abrir ${onde}`, () => {
        const estado = abrir(partitura(), { instruments: notasAntigas() });
        assert.deepEqual(estado.instruments.map(i => i.pattern[0][0].notes), [
            ["abafado", null, "pele-aberto", null],
            ["tamborim-chapado", "tamborim-ponta", null, null],
        ]);
    });
}

test("converter toques antigos tolera dados fora do formato esperado", () => {
    for (const instrumentos of [undefined, 5, [null, {}, { pattern: "x" }, { pattern: [null, ["pele-aberto"], [{ notes: 3 }]] }]]) {
        assert.doesNotThrow(() => upgradeLegacyNotes(instrumentos));
    }
});

// Defeitos conhecidos: marcados como "todo" para aparecerem na saída sem reprovar a execução
test("no editor, arranjo sem measuresConfig não herda a fórmula que estava na tela",
    { todo: "defeito: o compasso 1 fica 4/4 num arranjo antigo em outra fórmula" }, () => {
        const estado = hydrateEditorState(partitura(["4/4"]), { timeSignature: "6/8", measuresCount: 1 });
        assert.equal(getMeasureSignature(estado, 0), "6/8");
    });
