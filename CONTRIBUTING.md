# Como contribuir com o EasyGroove

Obrigado pelo interesse em contribuir! O EasyGroove é software livre (licença AGPL-3.0) e aceita contribuições de músicos, arranjadores e desenvolvedores.

## Formas de contribuir

- **Relatar erros:** abra uma *issue* descrevendo o que aconteceu, o que era esperado, os passos para reproduzir e o navegador/dispositivo usado. Se possível, anexe o arranjo exportado em JSON.
- **Sugerir funcionalidades:** abra uma *issue* explicando o caso de uso (por exemplo, um novo instrumento, toque ou ritmo).
- **Enviar código ou documentação:** siga o fluxo descrito abaixo.

## Preparando o ambiente

```bash
git clone https://github.com/felipesousa1/easygroove.git
cd easygroove
python -m venv venv
source venv/bin/activate      # No Windows: venv\Scripts\activate
pip install -r requirements.txt -r requirements-dev.txt
python seed.py                # opcional: dados de exemplo
uvicorn app.main:app --reload
```

O app abre em `http://localhost:8000` usando SQLite local; nenhuma variável de ambiente é necessária em desenvolvimento.

O frontend não tem etapa de build: os arquivos em `app/static/assets/js/` são ES modules carregados diretamente pelo navegador. Basta recarregar a página após alterá-los.

## Fluxo de contribuição

1. Faça um *fork* do repositório e crie um *branch* a partir de `main`:
   ```bash
   git checkout -b feat/nome-da-funcionalidade
   ```
2. Faça suas alterações em commits pequenos e focados.
3. Adicione testes para as funcionalidades novas e correções: `tests/backend/` (pytest) para o servidor e `tests/js/` (`node:test`) para a lógica do editor. Para ser testável, a lógica nova do editor deve ficar em módulos sem DOM nem Tone.js (`core/scoreLogic.js`, `core/timeline.js`).
4. Rode todos os testes:
   ```bash
   pytest
   node --test tests/js/
   ```
5. Teste também manualmente no editor e na biblioteca, incluindo a abertura de arranjos salvos antes da sua mudança.
6. Abra um *pull request* descrevendo o que mudou e por quê. Capturas de tela ajudam em mudanças de interface.

## Padrões do projeto

- **Idioma:** textos da interface, comentários, mensagens de erro e commits em português (pt-BR).
- **Commits:** seguem o padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/), por exemplo:
  - `feat: adiciona toque de aro no tamborim`
  - `fix: corrige sincronia do playhead no ritornelo`
  - `refactor:`, `style:`, `perf:`, `docs:`, `chore:`
- **Compatibilidade de arranjos:** a partitura é salva como JSON sem schema (`score_data`). Novos campos devem ter valores padrão ao ler arranjos antigos, e chaves de toques renomeadas devem ser adicionadas ao `LEGACY_STROKE_MAP` em `core/constants.js`, para não quebrar arranjos existentes.
- **Novos instrumentos ou toques:** siga o passo a passo [abaixo](#incluindo-instrumentos-e-toques). Amostras de áudio devem ser de autoria própria ou ter licença compatível com a AGPL-3.0 (informe a origem no *pull request*).
- **Sem frameworks no frontend:** o editor usa JavaScript puro; após alterar o estado (`scoreState`), chame `renderScore()` explicitamente.

## Incluindo instrumentos e toques

Os caminhos abaixo são relativos a `app/static/assets/`. O cadastro é declarativo, mas o **som** precisa ser ligado em dois lugares, na reprodução e na exportação em `.wav`: declarar a amostra não basta, e sem esses trechos o instrumento ou o toque fica mudo.

### Novo instrumento

Use como `<chave>` um identificador minúsculo, sem acentos, espaços nem `_` (o código separa o id do instrumento nesse caractere).

1. `js/core/constants.js`: adicione a entrada em `INSTRUMENT_PRESETS`, com `name`, `iconSvg` e `availableStrokes`. Cada toque da lista precisa existir em `STROKE_DEFINITIONS`. Para ter a linha de manulação (D/E), inclua o instrumento em `STICKING_INSTRUMENTS`.
2. `icons/inst-<chave>.svg`: crie o ícone.
3. `strokes/`: coloque os `.wav` e declare-os em `INSTRUMENT_SAMPLES`, em `js/audio/audio.js`.
4. `js/audio/audio.js`: adicione um ramo para a `<chave>` em `createSynthsForInstrument` (chame `loadInstrumentSamples` e devolva o sintetizador de reserva) e outro em `triggerStroke`, que tente primeiro `playInstrumentSample`.
5. `js/services/export.js`: adicione o ramo equivalente em `triggerOfflineSynthStroke`.
6. Opcional: para o instrumento já vir marcado no novo arranjo, inclua-o em `DEFAULT_INSTRUMENTS`, em `js/ui/newArrangementModal.js`.

### Novo toque

1. `js/core/constants.js`: defina o toque em `STROKE_DEFINITIONS` (`label`, `iconHTML`, `className`, `renderHTML`). Se o símbolo for um SVG, salve-o em `icons/stroke-<nome>.svg` e use a classe `custom-svg`.
2. Acrescente a chave a `availableStrokes` do instrumento. A posição define a tecla de atalho (1 a 9), então prefira o fim da lista.
3. `strokes/`: coloque o `.wav` e declare-o em `INSTRUMENT_SAMPLES`.
4. Trate o toque no ramo do instrumento em `triggerStroke` (`js/audio/audio.js`) e em `triggerOfflineSynthStroke` (`js/services/export.js`), como som de reserva.

Depois, confira que o som sai ao inserir a nota, na reprodução, no `.wav` exportado e no play da biblioteca, e que um arranjo salvo reabre igual.

## Licença das contribuições

Ao enviar uma contribuição, você concorda que ela será distribuída sob a mesma [licença AGPL-3.0](LICENSE) do projeto.
