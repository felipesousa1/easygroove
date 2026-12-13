// Abertura de arranjos salvos por versões anteriores
import test from "node:test";
import assert from "node:assert/strict";
import {
    hydrateEditorState, hydratePlayerState, refreshInstrumentStrokes, getMeasureSignature, upgradeLegacyNotes, withoutPreferences,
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

test("no editor, arranjo sem measuresConfig usa a própria fórmula, não a que estava na tela", () => {
    const estado = hydrateEditorState(partitura(["4/4"]), { timeSignature: "6/8", measuresCount: 3 });
    assert.deepEqual(estado.measuresConfig, Array(3).fill({ timeSignature: "6/8" }));
});

test("no editor, measuresConfig incompleto é preenchido sem perder o que já existe", () => {
    const estado = hydrateEditorState(partitura(), { measuresCount: 3, measuresConfig: [{ timeSignature: "2/4" }] });
    assert.deepEqual([0, 1, 2].map(m => getMeasureSignature(estado, m)), ["2/4", "4/4", "4/4"]);
});

test("no editor, nada é herdado do arranjo que estava na tela", () => {
    const anterior = partitura(["6/8", "6/8"], {
        title: "Anterior", bpm: 180, timeSignature: "6/8",
        repeats: [{ start: 0, end: 1, times: 3 }],
        selectedSelection: [{ instId: "surdo1", measureIndex: 1 }],
        loopState: { active: true, empty: false, mode: "measures", startMeasure: 1, endMeasure: 2 },
    });
    const estado = hydrateEditorState(anterior, { instruments: [] });
    assert.deepEqual(
        [estado.title, estado.bpm, estado.timeSignature, estado.measuresCount, estado.repeats, estado.selectedSelection],
        ["Novo arranjo", 90, "4/4", 1, [], []],
    );
    assert.deepEqual(estado.measuresConfig, [{ timeSignature: "4/4" }]);
    assert.equal(estado.loopState.active, false);
    assert.equal(estado.loopState.empty, true);
});

const escolhas = { autoScroll: true, strokeFeedback: false, toolbarVisible: false };
const doArranjo = { autoScroll: false, autoScrollEnabled: false, strokeFeedback: true, toolbarVisible: true };

for (const [onde, abrir] of [["no editor", hydrateEditorState], ["na biblioteca", hydratePlayerState]]) {
    test(`abrir um arranjo ${onde} não troca as preferências de quem usa`, () => {
        const estado = abrir(partitura(["4/4"], { ...escolhas }), { ...doArranjo });
        assert.deepEqual([estado.autoScroll, estado.strokeFeedback, estado.toolbarVisible], [true, false, false]);
    });
}

test("as preferências não vão para o arranjo salvo ou exportado", () => {
    assert.deepEqual(withoutPreferences({ title: "Samba", ...doArranjo }), { title: "Samba" });
});
