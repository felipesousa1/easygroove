import test from "node:test";
import assert from "node:assert/strict";
import {
    PPQ, subdivisionTick, measureTicks, buildSequenceTimeline, sequenceTotalTicks, countBeats,
    computeLoopTickLimits, normalizeLoopTicks, locateTicks, findTickForPosition, buildPlaybackSequence,
} from "../../app/static/assets/js/core/timeline.js";
import { partitura } from "./apoio.mjs";

const misto = () => partitura(["2/4", "4/4", "6/8", "7/4"]);

test("o transporte usa 192 pulsos por tempo", () => {
    assert.equal(PPQ, 192);
});

for (const s of [2, 3, 4, 6, 8]) {
    test(`tempo dividido em ${s} partes cai em pulsos exatos`, () => {
        for (let m = 0; m < s; m++) {
            assert.ok(Number.isInteger(192 * m / s), `192*${m}/${s} não é inteiro`);
            assert.equal(subdivisionTick(m, s), 192 * m / s);
        }
    });
}

test("subdivisão que não divide 192 é arredondada para o pulso mais próximo", () => {
    assert.equal(subdivisionTick(1, 5), 38);
    assert.equal(subdivisionTick(3, 5), 115);
});

test("duração de cada compasso segue o número de tempos da fórmula", () => {
    assert.deepEqual([0, 1, 2, 3].map(m => measureTicks(misto(), m)), [384, 768, 384, 1344]);
});

test("pulso inicial de cada compasso e de cada tempo com fórmulas mistas", () => {
    const linha = buildSequenceTimeline(misto(), [0, 1, 2, 3]);
    assert.deepEqual(linha.map(c => c.startTick), [0, 384, 1152, 1536]);
    assert.deepEqual(linha[0].beatTicks, [0, 192]);
    assert.deepEqual(linha[1].beatTicks, [384, 576, 768, 960]);
    assert.deepEqual(linha[2].beatTicks, [1152, 1344]);
    assert.deepEqual(linha[3].beatTicks, [1536, 1728, 1920, 2112, 2304, 2496, 2688]);
});

test("total de pulsos e de tempos considera compassos repetidos", () => {
    const estado = partitura(["2/4", "6/8"], { repeats: [{ start: 0, end: 1, times: 2 }] });
    const sequencia = buildPlaybackSequence(estado);
    assert.equal(sequenceTotalTicks(estado, sequencia), 1536);
    assert.equal(countBeats(estado, sequencia), 8);
});

test("conversão inversa devolve compasso, tempo e fração", () => {
    const estado = misto();
    const sequencia = [0, 1, 2, 3];
    assert.deepEqual(locateTicks(estado, sequencia, 0), { sequenceIndex: 0, beat: 0, ticksIntoBeat: 0 });
    assert.deepEqual(locateTicks(estado, sequencia, 383), { sequenceIndex: 0, beat: 1, ticksIntoBeat: 191 });
    assert.deepEqual(locateTicks(estado, sequencia, 384), { sequenceIndex: 1, beat: 0, ticksIntoBeat: 0 });
    assert.deepEqual(locateTicks(estado, sequencia, 1152 + 192 + 64), { sequenceIndex: 2, beat: 1, ticksIntoBeat: 64 });
});

test("conversão inversa é o contrário do agendamento em todos os tempos", () => {
    const estado = partitura(["3/4", "12/8", "5/4"], { repeats: [{ start: 1, end: 2, times: 2 }] });
    const sequencia = buildPlaybackSequence(estado);
    buildSequenceTimeline(estado, sequencia).forEach((compasso, i) => {
        compasso.beatTicks.forEach((inicio, b) => {
            assert.deepEqual(locateTicks(estado, sequencia, inicio + 48), { sequenceIndex: i, beat: b, ticksIntoBeat: 48 });
        });
    });
});

test("conversão inversa com ritornelo aponta para a repetição certa", () => {
    const estado = partitura(["4/4", "4/4"], { repeats: [{ start: 0, end: 0, times: 2 }] });
    const sequencia = buildPlaybackSequence(estado); // [0, 0, 1]
    assert.equal(locateTicks(estado, sequencia, 768 + 10).sequenceIndex, 1);
    assert.equal(sequencia[1], 0);
});

test("depois do fim, o cursor fica no final do último compasso", () => {
    assert.deepEqual(locateTicks(misto(), [0, 1], 99999), { sequenceIndex: 1, beat: 3, ticksIntoBeat: 192 });
});

test("limites do loop em compassos", () => {
    const estado = misto();
    Object.assign(estado.loopState, { startMeasure: 1, endMeasure: 3 });
    assert.deepEqual(computeLoopTickLimits(estado, [0, 1, 2, 3]), { startTicks: 384, endTicks: 1536 });
});

test("limites do loop livre somam o deslocamento em subdivisões da fórmula", () => {
    const estado = misto();
    // 4/4: subdivisão = 48 pulsos; 6/8: 64 pulsos
    Object.assign(estado.loopState, { mode: "free", startMeasure: 1, startUnit: 3, endMeasure: 2, endUnit: 2 });
    assert.deepEqual(computeLoopTickLimits(estado, [0, 1, 2, 3]), { startTicks: 528, endTicks: 1280 });
});

test("pulsos além do fim do loop voltam para dentro do ciclo", () => {
    const limites = { startTicks: 384, endTicks: 1152 };
    assert.equal(normalizeLoopTicks(100, limites), 100);
    assert.equal(normalizeLoopTicks(384, limites), 384);
    assert.equal(normalizeLoopTicks(1152, limites), 384);
    assert.equal(normalizeLoopTicks(1152 + 800, limites), 416);
    assert.equal(normalizeLoopTicks(5000, { startTicks: 10, endTicks: 10 }), 5000);
});

test("posição dentro de um ritornelo usa a passada mais próxima do cursor", () => {
    const estado = partitura(["4/4", "4/4"], { repeats: [{ start: 0, end: 0, times: 2 }] });
    const sequencia = buildPlaybackSequence(estado);
    assert.equal(findTickForPosition(estado, sequencia, 0, 1, 0), 48);
    assert.equal(findTickForPosition(estado, sequencia, 0, 1, 1000), 768 + 48);
    assert.equal(findTickForPosition(estado, sequencia, 5, 0, 0), null);
});
