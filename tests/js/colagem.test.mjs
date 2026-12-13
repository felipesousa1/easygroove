import test from "node:test";
import assert from "node:assert/strict";
import { checkPasteCompatibility } from "../../app/static/assets/js/core/scoreLogic.js";
import { instrumento, partitura } from "./apoio.mjs";

// Seleção copiada: um compasso do instrumento, com os toques informados no primeiro tempo
function copia(instId, toques = [], formula = "4/4") {
    const origem = instrumento(instId, [formula]);
    toques.forEach((toque, i) => { origem.pattern[0][0].notes[i] = toque; });
    return { instId, patterns: origem.pattern, timeSignatures: [formula] };
}
const selecao = (...items) => ({ type: "selection", items });

function destino(ids = ["surdo1", "surdo2", "surdo3", "caixa"], formulas = ["4/4", "6/8"]) {
    return partitura(formulas, { instruments: ids.map(id => instrumento(id, formulas)) });
}

test("sem nada copiado não há o que colar", () => {
    assert.equal(checkPasteCompatibility(null, destino(), "surdo1", 0).compatible, false);
    assert.equal(checkPasteCompatibility(selecao(), destino(), "surdo1", 0).reason, "Clipboard vazio.");
});

test("coluna inteira copiada sempre pode ser colada", () => {
    assert.equal(checkPasteCompatibility({ type: "column", instruments: [] }, destino(), "surdo1", 0).compatible, true);
});

test("mesmo instrumento e mesma fórmula são compatíveis", () => {
    const r = checkPasteCompatibility(selecao(copia("surdo1", ["pele-aberto"])), destino(), "surdo1", 0);
    assert.deepEqual(r, { compatible: true });
});

test("instrumento de destino inexistente é recusado", () => {
    const r = checkPasteCompatibility(selecao(copia("surdo1")), destino(), "repique", 0);
    assert.equal(r.reason, "Instrumento de destino inválido.");
});

test("toques não podem ir para outra família de instrumentos", () => {
    const r = checkPasteCompatibility(selecao(copia("surdo1", ["pele-aberto"])), destino(), "caixa", 0);
    assert.equal(r.compatible, false);
    assert.match(r.reason, /não é da mesma família/);
});

test("compasso só de pausas pode ir para qualquer instrumento", () => {
    assert.equal(checkPasteCompatibility(selecao(copia("surdo1")), destino(), "caixa", 0).compatible, true);
});

test("toque que o surdo 1ª não tem é recusado, mesmo vindo de outro surdo", () => {
    const r = checkPasteCompatibility(selecao(copia("surdo3", ["mao"])), destino(), "surdo1", 0);
    assert.equal(r.compatible, false);
    assert.equal(r.reason, 'Incompatível: Surdo 1ª não tem o toque "Mão".');
});

test("surdo 3ª com toques comuns pode ser colado no surdo 1ª", () => {
    const r = checkPasteCompatibility(selecao(copia("surdo3", ["abafado"])), destino(), "surdo1", 0);
    assert.equal(r.compatible, true);
});

test("toque com nome antigo é aceito quando o atual existe no destino", () => {
    const r = checkPasteCompatibility(selecao(copia("surdo1", ["surdo-abafado"])), destino(), "surdo2", 0);
    assert.equal(r.compatible, true);
});

test("seleção com mais instrumentos do que linhas abaixo do destino é recusada", () => {
    const dois = selecao(copia("surdo1"), copia("surdo2"));
    const r = checkPasteCompatibility(dois, destino(), "caixa", 0);
    assert.match(r.reason, /Não há linhas suficientes/);
});

test("fórmulas com número de tempos diferente são recusadas", () => {
    const r = checkPasteCompatibility(selecao(copia("surdo1", [], "4/4")), destino(), "surdo1", 1);
    assert.equal(r.compatible, false);
    assert.match(r.reason, /Métrica incompatível/);
});

test("a mensagem de métrica incompatível informa compasso e tempos", () => {
    const r = checkPasteCompatibility(selecao(copia("surdo1", [], "4/4")), destino(), "surdo1", 1);
    assert.equal(r.reason, "Métrica incompatível no compasso 2 (4 tempos copiados vs 2 tempos no destino).");
});

test("fórmulas diferentes com o mesmo número de tempos são compatíveis", () => {
    const r = checkPasteCompatibility(selecao(copia("surdo1", [], "2/4")), destino(), "surdo1", 1);
    assert.equal(r.compatible, true);
});

test("compassos que passariam do fim da partitura não são conferidos", () => {
    const r = checkPasteCompatibility(selecao(copia("surdo1", [], "4/4")), destino(), "surdo1", 2);
    assert.equal(r.compatible, true);
});
