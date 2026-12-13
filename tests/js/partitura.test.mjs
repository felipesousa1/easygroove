import test from "node:test";
import assert from "node:assert/strict";
import {
    TIME_SIGNATURES, BPM_MIN, BPM_MAX, clampBpm, supportsSticking, sanitizeStrokes,
    STROKE_DEFINITIONS, INSTRUMENT_PRESETS, BEAT_WIDTH,
} from "../../app/static/assets/js/core/constants.js";
import { createEmptyMeasureForSig, createEmptyMeasureAt, getInstrumentFamily } from "../../app/static/assets/js/core/scoreLogic.js";
import { isTouchOnly } from "../../app/static/assets/js/core/mode.js";

const TEMPOS = { "2/4": 2, "3/4": 3, "4/4": 4, "5/4": 5, "7/4": 7, "6/8": 2, "9/8": 3, "12/8": 4 };

test("o catálogo tem exatamente as fórmulas esperadas", () => {
    assert.deepEqual(Object.keys(TIME_SIGNATURES).sort(), Object.keys(TEMPOS).sort());
});

for (const [formula, tempos] of Object.entries(TEMPOS)) {
    const subdivisoes = formula.endsWith("/8") ? 3 : 4;

    test(`${formula} tem ${tempos} tempos com ${subdivisoes} subdivisões`, () => {
        assert.equal(TIME_SIGNATURES[formula].beats, tempos);
        assert.equal(TIME_SIGNATURES[formula].subdivisions, subdivisoes);
    });

    test(`compasso vazio em ${formula}`, () => {
        const compasso = createEmptyMeasureForSig(formula);
        assert.equal(compasso.length, tempos);
        for (const tempo of compasso) {
            assert.deepEqual(tempo, { subdivisions: subdivisoes, notes: Array(subdivisoes).fill(null) });
        }
    });
}

test("cada tempo do compasso vazio é um objeto independente", () => {
    const compasso = createEmptyMeasureForSig("4/4");
    compasso[0].notes[0] = "pele-aberto";
    assert.equal(compasso[1].notes[0], null);
});

test("o compasso vazio segue a fórmula da posição, não a do arranjo", () => {
    const estado = { timeSignature: "4/4", measuresConfig: [{ timeSignature: "6/8" }, { timeSignature: "7/4" }] };
    const forma = m => createEmptyMeasureAt(estado, m).map(tempo => tempo.subdivisions);
    assert.deepEqual(forma(0), [3, 3]);
    assert.deepEqual(forma(1), [4, 4, 4, 4, 4, 4, 4]);
    assert.deepEqual(forma(2), [4, 4, 4, 4]); // sem configuração própria: a do arranjo
});

test("fórmula desconhecida ou ausente cria um compasso 4/4", () => {
    assert.equal(createEmptyMeasureForSig("11/16").length, 4);
    assert.equal(createEmptyMeasureForSig(undefined).length, 4);
});

test("o BPM é limitado entre 40 e 200", () => {
    assert.equal(BPM_MIN, 40);
    assert.equal(BPM_MAX, 200);
    assert.equal(clampBpm(10), 40);
    assert.equal(clampBpm(40), 40);
    assert.equal(clampBpm(200), 200);
    assert.equal(clampBpm(999), 200);
});

test("o BPM é arredondado e aceita texto numérico", () => {
    assert.equal(clampBpm(100.6), 101);
    assert.equal(clampBpm("90"), 90);
});

test("BPM inválido usa o valor padrão", () => {
    assert.equal(clampBpm(undefined), 120);
    assert.equal(clampBpm("rápido"), 120);
    assert.equal(clampBpm(Infinity), 120);
    assert.equal(clampBpm(undefined, 90), 90);
});

test("manulação existe em surdos, caixa, agogô e timbal, inclusive cópias", () => {
    for (const id of ["surdo1", "surdo2", "surdo3", "caixa", "agogo", "timbal", "caixa_2", "surdo1_1712"]) {
        assert.equal(supportsSticking(id), true, id);
    }
    for (const id of ["repique", "tamborim", "chocalho", "xequere", "triangulo", "", undefined]) {
        assert.equal(supportsSticking(id), false, String(id));
    }
});

test("toques renomeados são convertidos para os nomes atuais", () => {
    assert.deepEqual(
        sanitizeStrokes(["surdo-abafado", "tamborim-cima", "tamborim-baixo", "rufo"]),
        ["abafado", "tamborim-chapado", "tamborim-ponta", "rufo"],
    );
});

test("lista de toques ausente ou inválida vira lista vazia", () => {
    assert.deepEqual(sanitizeStrokes(undefined), []);
    assert.deepEqual(sanitizeStrokes("abafado"), []);
});

test("todo toque de todo instrumento tem definição", () => {
    for (const [id, preset] of Object.entries(INSTRUMENT_PRESETS)) {
        for (const toque of preset.availableStrokes) assert.ok(STROKE_DEFINITIONS[toque], `${id}: ${toque}`);
    }
});

test("os três surdos e suas cópias são da mesma família", () => {
    for (const id of ["surdo1", "surdo2", "surdo3", "surdo1_2"]) assert.equal(getInstrumentFamily(id), "surdo");
    assert.equal(getInstrumentFamily("caixa_1712"), "caixa");
    assert.equal(getInstrumentFamily("repique"), "repique");
    assert.equal(getInstrumentFamily(undefined), "");
});

test("fora do navegador não há aparelho de toque", () => {
    assert.equal(isTouchOnly(), false);
    assert.equal(BEAT_WIDTH, 112);
});

test("janela sem matchMedia não quebra a carga do modo", async () => {
    globalThis.window = {};
    try {
        const modo = await import("../../app/static/assets/js/core/mode.js?sem-matchmedia");
        assert.equal(modo.isTouchOnly(), false);
    } finally {
        delete globalThis.window;
    }
});

test("no navegador, o aparelho de toque continua detectado", async () => {
    globalThis.window = { matchMedia: () => ({ matches: true }) };
    try {
        const modo = await import("../../app/static/assets/js/core/mode.js?toque");
        assert.equal(modo.isTouchOnly(), true);
        assert.equal(modo.isStudyMode(), true);
    } finally {
        delete globalThis.window;
    }
});
