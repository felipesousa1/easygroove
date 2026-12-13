// Faz `node --test tests/js/` funcionar: o Node trata a pasta como um módulo (este) e não procura os testes dentro dela.
// Carrega todos os arquivos *.test.mjs da pasta, então testes novos entram sozinhos.
const { readdirSync } = require("node:fs");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");

for (const arquivo of readdirSync(__dirname).filter(nome => nome.endsWith(".test.mjs")).sort()) {
    import(pathToFileURL(join(__dirname, arquivo)).href);
}
