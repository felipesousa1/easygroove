import test from "node:test";
import assert from "node:assert/strict";
import { buildPlaybackSequence } from "../../app/static/assets/js/core/timeline.js";
import { partitura } from "./apoio.mjs";

const quatro = (repeats) => partitura(["4/4", "4/4", "4/4", "4/4"], { repeats });
const rep = (start, end, times) => ({ start, end, times });

test("sem ritornelos, os compassos tocam em ordem", () => {
    assert.deepEqual(buildPlaybackSequence(quatro([])), [0, 1, 2, 3]);
});

test("arranjo antigo sem o campo repeats toca em ordem", () => {
    assert.deepEqual(buildPlaybackSequence({ measuresCount: 3 }), [0, 1, 2]);
});

test("ritornelo repete o trecho o número de vezes pedido", () => {
    assert.deepEqual(buildPlaybackSequence(quatro([rep(1, 2, 3)])), [0, 1, 2, 1, 2, 1, 2, 3]);
});

test("ritornelo sem número de execuções toca duas vezes", () => {
    assert.deepEqual(buildPlaybackSequence(quatro([{ start: 0, end: 0 }])), [0, 0, 1, 2, 3]);
});

test("vários ritornelos são aplicados na ordem dos compassos, mesmo fora de ordem na lista", () => {
    assert.deepEqual(buildPlaybackSequence(quatro([rep(2, 3, 2), rep(0, 0, 2)])), [0, 0, 1, 2, 3, 2, 3]);
});

test("ritornelo com fim antes do início é ignorado", () => {
    assert.deepEqual(buildPlaybackSequence(quatro([rep(2, 1, 4)])), [0, 1, 2, 3]);
});

test("ritornelo que passa do último compasso é ignorado", () => {
    assert.deepEqual(buildPlaybackSequence(quatro([rep(3, 4, 2)])), [0, 1, 2, 3]);
});

test("ritornelo vazio (sem início e fim) é ignorado", () => {
    assert.deepEqual(buildPlaybackSequence(quatro([{}])), [0, 1, 2, 3]);
});

test("partitura sem compassos gera sequência vazia", () => {
    assert.deepEqual(buildPlaybackSequence({ measuresCount: 0 }), []);
});

test("com loop, vale o ritornelo que cabe inteiro no trecho", () => {
    const loop = { startMeasure: 1, endMeasure: 3 };
    assert.deepEqual(buildPlaybackSequence(quatro([rep(1, 2, 2)]), loop), [0, 1, 2, 1, 2, 3]);
});

test("com loop, ritornelo que ultrapassa o trecho não é expandido", () => {
    const loop = { startMeasure: 1, endMeasure: 2 };
    assert.deepEqual(buildPlaybackSequence(quatro([rep(1, 2, 2)]), loop), [0, 1, 2, 3]);
});

test("a lista de ritornelos do estado não é reordenada", () => {
    const estado = quatro([rep(2, 3, 2), rep(0, 0, 2)]);
    buildPlaybackSequence(estado);
    assert.equal(estado.repeats[0].start, 2);
});
