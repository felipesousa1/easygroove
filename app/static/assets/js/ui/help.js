import { INSTRUMENT_PRESETS, STROKE_DEFINITIONS } from '../core/constants.js';
import { isStudyMode, isTouchOnly } from '../core/mode.js';
import { showToast } from './toast.js';
import { makeRect, layoutCards, drawConnector } from './tourLayout.js';

// Cada balão tem o texto do modo edição; `study` troca o que muda no modo estudo e `touch` o que muda no celular
// (que está sempre em estudo). Ao mudar um recurso da interface, revise o texto dele aqui.
const isGuest = () => Boolean(document.getElementById("menu-opt-library")?.hidden);

const TOUR_SLIDES = [
    // SLIDE 1: CABEÇALHO PRINCIPAL
    {
        title: "1. Cabeçalho Principal",
        navPosition: "bottom",
        targets: [
            {
                selector: "#btn-main-menu",
                title: "Menu Principal",
                text: () => `Novo arranjo${isGuest() ? "" : ", biblioteca"}, importar e exportar, Auto-Scroll, barra flutuante, som dos toques e ajuda.`,
                tip: "Cada opção mostra o seu atalho ao lado do nome.",
                study: { text: () => `${isGuest() ? "Exporte o arranjo" : "Abra sua biblioteca, exporte o arranjo"}, ligue o Auto-Scroll (a tela acompanha a música) e abra a ajuda.` },
                touch: { text: () => `${isGuest() ? "" : "Abra sua biblioteca. "}Importe ou exporte um arranjo, ligue o Auto-Scroll (a tela acompanha a música) e abra a ajuda.`, tip: null }
            },
            {
                selector: "#title-display",
                title: "Título do Arranjo",
                text: "Dê um duplo clique no título para renomear.",
                tip: "Atalho: Shift + R.",
                study: { text: "Nome do arranjo que você está estudando.", tip: null }
            },
            {
                selector: ".header-center",
                title: "Reprodução",
                text: "Tocar, pausar e parar; loop (na setinha: modo livre e zerar); metrônomo com volume próprio; e andamento de 40 a 200 BPM.",
                tip: "Atalhos: P (play), S (stop), L (loop) e Shift + L (zerar loop).",
                touch: { tip: null }
            },
            {
                selector: "#btn-mode-toggle",
                title: "Edição e Estudo",
                text: "Alterna entre escrever a partitura e estudá-la travada, sem risco de alterar notas por engano.",
                tip: "Atalho: Shift + D.",
                study: { text: "A partitura está travada para estudo. Clique aqui para voltar a editar." }
            },
            {
                selector: "#btn-save-project, #btn-export-popover",
                title: "Exportar e Salvar",
                text: () => `Exporte em áudio (.wav) ou arquivo (.json)${isGuest() ? ". Para salvar na biblioteca, faça login." : " e salve o arranjo na sua biblioteca."}`,
                tip: "Atalhos: Shift + E (exportar) e Ctrl + S (salvar).",
                touch: { title: "Exportar", text: "Exporte o arranjo em áudio (.wav) ou arquivo (.json).", tip: null }
            }
        ]
    },

    // SLIDE 2: BARRA FLUTUANTE E AJUDA
    {
        title: "2. Ferramentas e Ajuda",
        navPosition: "top", // Move a barra de navegação para o topo, já que a barra de ferramentas fica embaixo
        targets: [
            {
                selector: ".floating-editor-bar",
                title: "Instrumento, Toques e Histórico",
                text: "Escolha o instrumento e o toque que vai escrever (o ✕ apaga). As setas desfazem e refazem.",
                tip: "Teclas 1 a 9 escolhem o toque e 0 apaga. Ctrl + Z desfaz, Ctrl + Y refaz."
            },
            {
                selector: ".floating-help-btn",
                title: "Ajuda",
                text: "Reabra este tour e consulte o mapa de toques de cada instrumento, os atalhos e o contato.",
                tip: "Atalho: Shift + H."
            }
        ]
    },

    // SLIDE 3: ESTRUTURA EXTERNA DA GRADE
    {
        title: "3. Instrumentos e Compassos",
        navPosition: "bottom",
        targets: [
            {
                selector: "#instruments-sidebar-list",
                title: "Instrumentos",
                text: "Em cada linha: ocultar, solo (S), volume, duplicar, limpar e excluir. Arraste o card para reordenar; “+ Instrumento” cria outra linha.",
                tip: "Duplo clique no nome renomeia o instrumento.",
                study: { text: "Em cada linha: ocultar, solo (S) e volume (ícone do alto-falante), para ouvir só o que quer estudar.", tip: null },
                touch: { text: "Arraste a barra para ajustar o volume. Toque no instrumento para ocultá-lo ou exibi-lo." }
            },
            {
                selector: ".measure-header",
                first: true,
                title: "Compassos",
                text: "Clique na fórmula para mudar a métrica; ⟳ cria um ritornelo (ajuste com − e + ou arraste as pontas); ⋮ copia, move, insere, limpa ou exclui.",
                tip: "“+ Compasso”, no fim da partitura, ou Shift + N adiciona outro.",
                study: { text: "Número e métrica de cada compasso. Os ritornelos aparecem acima, com o total de repetições.", tip: null }
            },
            {
                selector: ".playhead-lane",
                title: "Posição da Música",
                text: "Clique ou arraste nesta faixa para escolher de onde tocar.",
                study: { tip: null },
                touch: { text: "Toque ou arraste nesta faixa para escolher de onde tocar. Na partitura, use dois dedos para aproximar ou afastar." }
            }
        ]
    },

    // SLIDE 4: ESCRITA E SELEÇÃO
    {
        title: "4. Escrevendo a Partitura",
        editOnly: true,
        navPosition: "bottom",
        targets: [
            {
                selector: "#score-grid",
                title: "Escrever e Selecionar",
                text: "Clique ou arraste sobre a faixa cinza para escrever; repetir o mesmo toque apaga. Arraste a partir de uma área livre para selecionar compassos.",
                tip: "Ctrl + C, X e V copiam, recortam e colam; Del limpa. Só cola onde os toques e os tempos são compatíveis."
            }
        ]
    },

    // SLIDE 5: DETALHES DE CADA TEMPO
    {
        title: "5. Detalhes do Tempo",
        editOnly: true,
        navPosition: "bottom",
        targets: [
            {
                selector: ".beat-beams",
                first: true,
                title: "Subdivisão",
                text: "Clique nas traves para dividir o tempo em 2, 3, 4, 6 ou 8 notas."
            },
            {
                selector: ".sticking-bar",
                first: true,
                title: "Manulação",
                text: "Abaixo de cada toque, clique para marcar a mão: D (direita), E (esquerda) ou vazio.",
                tip: "Disponível em surdos, caixa, agogô e timbal."
            }
        ]
    }
];

// No celular não há teclado: dicas que falam de atalhos ou teclas não aparecem
function showTip(tip) {
    if (!tip) return false;
    return !(isTouchOnly() && /atalho|tecla|ctrl|shift|\bdel\b/i.test(tip));
}

let currentSlideIndex = 0;

// Em telas pequenas não cabem vários balões ao mesmo tempo: cada destaque vira o seu próprio passo
function getSlides() {
    // No modo estudo (e no celular) partes da interface somem, como a barra de ferramentas: o tour pula o que não aparece
    const isVisible = (target) => Array.from(document.querySelectorAll(target.selector)).some(el => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
    });
    // Os textos acompanham o modo (e o aparelho), para falar só do que dá para fazer ali
    const adapt = (target) => {
        const merged = { ...target, ...(isStudyMode() ? target.study : {}), ...(isTouchOnly() ? target.touch : {}) };
        if (typeof merged.text === "function") merged.text = merged.text();
        return merged;
    };
    const available = TOUR_SLIDES
        .filter(slide => !(slide.editOnly && isStudyMode()))
        .map(slide => ({ ...slide, targets: slide.targets.filter(isVisible).map(adapt) }))
        .filter(slide => slide.targets.length > 0);

    const compact = window.innerWidth < 900 || window.innerHeight < 560;
    if (!compact) return available;
    return available.flatMap(slide => slide.targets.map(target => ({ ...slide, targets: [target] })));
}

// Mapa de toques: para cada instrumento, o símbolo, o nome e a tecla de cada toque (a mesma ordem da barra de ferramentas)
function buildStrokesMap() {
    const box = document.getElementById("strokes-map");
    if (!box) return;

    box.innerHTML = Object.values(INSTRUMENT_PRESETS).map(inst => {
        const rows = inst.availableStrokes
            .filter(key => STROKE_DEFINITIONS[key])
            .map((key, i) => {
                const def = STROKE_DEFINITIONS[key];
                const shortcut = i < 9 ? `<kbd>${i + 1}</kbd>` : "";
                return `<li class="strokes-map-row">
                    <span class="strokes-map-symbol">${def.iconHTML || def.renderHTML || ""}</span>
                    <span class="strokes-map-name">${def.label}</span>
                    ${shortcut}
                </li>`;
            }).join("");

        return `<section class="strokes-map-inst">
            <h4 class="strokes-map-title"><img src="${inst.iconSvg}" alt="" class="ui-icon-inst-sm"> ${inst.name}</h4>
            <ul class="strokes-map-list">${rows}</ul>
        </section>`;
    }).join("");
}

export function setupHelpEvents() {
    const helpModal = document.getElementById("help-modal");
    const btnHelpFloating = document.querySelector(".floating-help-btn");
    const btnCloseModal = document.getElementById("btn-close-help-modal");

    if (!helpModal) return;

    buildStrokesMap();

    btnHelpFloating?.addEventListener("click", () => helpModal.classList.add("active"));
    btnCloseModal?.addEventListener("click", () => helpModal.classList.remove("active"));

    document.querySelectorAll(".help-tab-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const tabTarget = btn.dataset.tab;
            document.querySelectorAll(".help-tab-btn").forEach(b => b.classList.remove("active"));
            document.querySelectorAll(".help-tab-panel").forEach(p => p.classList.remove("active"));

            btn.classList.add("active");
            document.getElementById(`help-tab-${tabTarget}`)?.classList.add("active");
        });
    });

    document.getElementById("btn-start-interactive-tour")?.addEventListener("click", () => {
        helpModal.classList.remove("active");
        startTour();
    });

    // Reposiciona os balões se a janela mudar de tamanho durante o tour
    window.addEventListener("resize", () => {
        if (document.getElementById("tour-overlay")?.classList.contains("active")) renderSlide();
    });

    // Copiar o e-mail de contato (a API de área de transferência exige HTTPS/localhost; senão seleciona o texto para Ctrl+C)
    document.getElementById("btn-copy-email")?.addEventListener("click", async () => {
        const emailEl = document.getElementById("contact-email");
        const email = emailEl?.textContent.trim();
        if (!email) return;
        try {
            await navigator.clipboard.writeText(email);
            showToast("E-mail copiado!");
        } catch (e) {
            window.getSelection()?.selectAllChildren(emailEl);
            showToast("Selecionado: use Ctrl+C para copiar.");
        }
    });

    document.getElementById("btn-tour-next")?.addEventListener("click", nextSlide);
    document.getElementById("btn-tour-prev")?.addEventListener("click", prevSlide);
    document.getElementById("btn-tour-skip")?.addEventListener("click", endTour);
}

// Abre a ajuda em uma aba específica ("tour", "shortcuts"...)
function openHelpTab(tab) {
    const helpModal = document.getElementById("help-modal");
    if (!helpModal) return;

    helpModal.classList.add("active");
    helpModal.querySelectorAll(".help-tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
    helpModal.querySelectorAll(".help-tab-panel").forEach(p => p.classList.toggle("active", p.id === `help-tab-${tab}`));
}

// Links externos (ex.: rodapé da biblioteca): /app?tour=1 inicia o tour; /app?help=shortcuts abre os atalhos
export function handleHelpQueryParams() {
    const params = new URLSearchParams(window.location.search);
    const wantsTour = params.has("tour");
    const helpTab = params.get("help");
    if (!wantsTour && !helpTab) return;

    if (wantsTour) {
        // Espera o fade-in da página para medir corretamente os destaques
        setTimeout(startTour, 700);
    } else {
        openHelpTab(helpTab);
    }

    // Limpa os parâmetros para o tour não reabrir ao recarregar
    window.history.replaceState(null, "", window.location.pathname);
}

function startTour() {
    currentSlideIndex = 0;
    // Os destaques são medidos na tela: volta a partitura ao começo para tudo estar à vista
    document.querySelector(".score-viewport")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    const tourOverlay = document.getElementById("tour-overlay");
    if (tourOverlay) {
        tourOverlay.classList.add("active");
        renderSlide();
    }
}

function renderSlide() {
    const slides = getSlides();
    currentSlideIndex = Math.min(currentSlideIndex, slides.length - 1);
    const slide = slides[currentSlideIndex];
    const maskHoles = document.getElementById("tour-mask-holes");
    const strokeBoxes = document.getElementById("tour-stroke-boxes");
    const tooltipsContainer = document.getElementById("tour-tooltips-container");
    const navBar = document.querySelector(".tour-navigation-bar");

    if (!maskHoles || !strokeBoxes || !tooltipsContainer) return;

    maskHoles.innerHTML = "";
    strokeBoxes.innerHTML = "";
    tooltipsContainer.innerHTML = "";

    document.getElementById("tour-slide-title").textContent = slide.title;
    document.getElementById("tour-slide-badge").textContent = `${currentSlideIndex + 1} / ${slides.length}`;

    const btnPrev = document.getElementById("btn-tour-prev");
    const btnNext = document.getElementById("btn-tour-next");

    btnPrev.style.display = currentSlideIndex === 0 ? "none" : "inline-block";
    btnNext.textContent = currentSlideIndex === slides.length - 1 ? "Concluir" : "Próximo";

    const svgNS = "http://www.w3.org/2000/svg";
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;

    // 1) Mede os alvos do slide
    const entries = [];
    slide.targets.forEach(target => {
        let els = Array.from(document.querySelectorAll(target.selector)).filter(el => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
        });
        if (target.first) els = els.slice(0, 1);
        if (els.length === 0) return;

        // Caixa que engloba todos os elementos do alvo, recortada para caber na tela
        const box = els.map(el => el.getBoundingClientRect()).reduce((acc, r) => ({
            left: Math.min(acc.left, r.left),
            top: Math.min(acc.top, r.top),
            right: Math.max(acc.right, r.right),
            bottom: Math.max(acc.bottom, r.bottom)
        }));

        const padding = 5;
        const highlight = makeRect(
            Math.max(2, box.left - padding),
            Math.max(2, box.top - padding),
            Math.min(viewW - 2, box.right + padding),
            Math.min(viewH - 2, box.bottom + padding)
        );
        if (highlight.width <= 0 || highlight.height <= 0) return;

        const card = document.createElement("div");
        card.className = "tour-tooltip-card";
        card.innerHTML = `
            <span class="tour-tooltip-title">${target.title}</span>
            <div class="tour-tooltip-text">${target.text}</div>
            ${showTip(target.tip) ? `<div class="tour-tooltip-tip"><strong>💡 Dica:</strong> ${target.tip}</div>` : ''}
        `;
        card.style.visibility = "hidden";
        tooltipsContainer.appendChild(card);

        entries.push({ highlight, card });
    });

    // 2) Barra de navegação: no lado preferido do slide, a menos que lá ela cubra mais os destaques
    let nav = makeRect(0, 0, 0, 0);
    if (navBar) {
        const place = (position) => {
            navBar.style.top = position === "top" ? "12px" : "auto";
            navBar.style.bottom = position === "top" ? "auto" : "12px";
            const r = navBar.getBoundingClientRect();
            return makeRect(r.left - 8, r.top - 8, r.right + 8, r.bottom + 8);
        };
        const covered = (r) => entries.filter(({ highlight: h }) =>
            h.left < r.right && h.right > r.left && h.top < r.bottom && h.bottom > r.top && h.height < viewH * 0.35).length;
        const preferred = slide.navPosition === "top" ? "top" : "bottom";
        const other = preferred === "top" ? "bottom" : "top";
        const scorePreferred = covered(place(preferred));
        nav = covered(place(other)) < scorePreferred ? place(other) : place(preferred);
    }

    // 3) Alvos grandes (a grade, a lista de instrumentos) são destacados só em parte, para sobrar lugar ao balão
    const navOnBottom = nav.top > viewH / 2;
    entries.forEach(entry => {
        const h = entry.highlight;
        let bottom = h.bottom;
        if (navOnBottom && h.top < nav.top - 40) bottom = Math.min(bottom, nav.top - 4);
        if (h.height > viewH * 0.35 && h.width > viewW * 0.5) {
            const room = (navOnBottom ? nav.top : viewH) - h.top - entry.card.offsetHeight - 44;
            bottom = Math.min(bottom, h.top + Math.max(60, Math.min(room, viewH * 0.36)));
        }
        let right = h.right;
        // Telas baixas: se um alvo largo não deixa lugar nem acima nem abaixo, destaca menos largura e o balão vai ao lado
        const needed = entry.card.offsetHeight + 40;
        const roomBelow = (navOnBottom ? nav.top : viewH) - bottom;
        const roomAbove = h.top - (navOnBottom ? 0 : nav.bottom);
        if (h.width > viewW * 0.6 && roomBelow < needed && roomAbove < needed) {
            right = Math.min(right, Math.max(h.left + 80, viewW - entry.card.offsetWidth - 42));
        }
        entry.highlight = makeRect(h.left, h.top, right, bottom);
    });

    // Destaques vizinhos (ex.: cabeçalho do compasso e faixa do playhead) não se sobrepõem pela folga: dividem ao meio
    entries.forEach(upper => entries.forEach(lower => {
        const u = upper.highlight;
        const l = lower.highlight;
        const overlap = u.bottom - l.top;
        if (u.top < l.top && overlap > 0 && overlap <= 14 && u.left < l.right && u.right > l.left) {
            const middle = l.top + overlap / 2;
            upper.highlight = makeRect(u.left, u.top, u.right, middle - 1);
            lower.highlight = makeRect(l.left, middle + 1, l.right, l.bottom);
        }
    }));

    entries.forEach(({ highlight }) => {
        const hole = document.createElementNS(svgNS, "rect");
        hole.setAttribute("x", highlight.left);
        hole.setAttribute("y", highlight.top);
        hole.setAttribute("width", highlight.width);
        hole.setAttribute("height", highlight.height);
        hole.setAttribute("fill", "black");
        hole.setAttribute("rx", "8");
        maskHoles.appendChild(hole);

        const stroke = hole.cloneNode();
        stroke.setAttribute("fill", "none");
        stroke.setAttribute("stroke", "#ffffff");
        stroke.setAttribute("stroke-width", "2");
        strokeBoxes.appendChild(stroke);
    });

    // 4) Posiciona os balões e liga cada um ao seu destaque
    if (entries.length === 0) return;
    const sizes = entries.map(({ card }) => ({ w: card.offsetWidth, h: card.offsetHeight }));
    layoutCards(sizes, entries.map(e => e.highlight), nav, viewW, viewH).forEach(({ rect, line }, i) => {
        const { card } = entries[i];
        card.style.left = `${rect.left}px`;
        card.style.top = `${rect.top}px`;
        card.style.visibility = "visible";
        drawConnector(strokeBoxes, line);
    });
}

function nextSlide() {
    if (currentSlideIndex < getSlides().length - 1) {
        currentSlideIndex++;
        renderSlide();
    } else {
        endTour();
    }
}

function prevSlide() {
    if (currentSlideIndex > 0) {
        currentSlideIndex--;
        renderSlide();
    }
}

function endTour() {
    document.getElementById("tour-overlay")?.classList.remove("active");
}