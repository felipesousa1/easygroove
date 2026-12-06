// Disposição dos balões do tour: cada um fica fora dos destaques, o mais perto possível do recurso que explica,
// inteiro dentro da tela e sempre ligado a ele por uma linha pontilhada.

const MARGIN = 12;   // distância mínima das bordas da tela
const MIN_GAP = 28;  // distância mínima entre o balão e o destaque (garante que a linha apareça)
const GAPS = [MIN_GAP, 42, 60, 84, 116, 156, 210, 280, 370];
const STEP = 18;     // passo da busca ao longo de cada lado do destaque
const CORNER = 16;   // a linha não sai da quina arredondada

export function makeRect(left, top, right, bottom) {
    return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function overlapArea(a, b) {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > 0 ? w * h : 0;
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), Math.max(min, max));
}

// Extremos da linha num eixo. Se balão e destaque se sobrepõem nele, a linha é reta (mesma coordenada); senão vai de
// uma borda à outra, recuando das quinas arredondadas quando é diagonal.
function axisPoints(tStart, tEnd, cStart, cEnd, diagonal) {
    const start = Math.max(tStart, cStart);
    const end = Math.min(tEnd, cEnd);
    if (start < end) return [(start + end) / 2, (start + end) / 2];
    const inset = (a, b) => diagonal ? Math.min(CORNER, (b - a) / 2) : 0;
    return cStart >= tEnd
        ? [tEnd - inset(tStart, tEnd), cStart + inset(cStart, cEnd)]
        : [tStart + inset(tStart, tEnd), cEnd - inset(cStart, cEnd)];
}

export function getConnector(card, target) {
    const apartX = card.left >= target.right || card.right <= target.left;
    const apartY = card.top >= target.bottom || card.bottom <= target.top;
    const [tx, cx] = axisPoints(target.left, target.right, card.left, card.right, apartY);
    const [ty, cy] = axisPoints(target.top, target.bottom, card.top, card.bottom, apartX);
    return { from: [tx, ty], to: [cx, cy] };
}

function segmentCrossesRect({ from, to }, r) {
    let t0 = 0;
    let t1 = 1;
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const edges = [
        [-dx, from[0] - r.left - 2], [dx, r.right - 2 - from[0]],
        [-dy, from[1] - r.top - 2], [dy, r.bottom - 2 - from[1]]
    ];
    for (const [p, q] of edges) {
        if (p === 0) {
            if (q < 0) return false;
            continue;
        }
        const t = q / p;
        if (p < 0) t0 = Math.max(t0, t);
        else t1 = Math.min(t1, t);
        if (t0 > t1) return false;
    }
    return true;
}

function segmentsCross(a, b) {
    const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    return side(a.from, a.to, b.from) * side(a.from, a.to, b.to) < 0
        && side(b.from, b.to, a.from) * side(b.from, b.to, a.to) < 0;
}

// Posições possíveis de um balão w×h, já pontuadas contra o que não muda (destaques e barra de navegação)
function candidatesFor({ w, h }, index, highlights, nav, bounds) {
    const target = highlights[index];
    const list = [];
    const seen = new Set();

    const add = (left, top) => {
        left = Math.round(clamp(left, bounds.left, bounds.right - w));
        top = Math.round(clamp(top, bounds.top, bounds.bottom - h));
        const key = `${left},${top}`;
        if (seen.has(key)) return;
        seen.add(key);

        const rect = makeRect(left, top, left + w, top + h);
        const line = getConnector(rect, target);
        const length = Math.hypot(line.to[0] - line.from[0], line.to[1] - line.from[1]);
        // Perto demais (balão empurrado para cima do destaque pelos limites da tela) pesa como sobreposição
        const grown = makeRect(target.left - MIN_GAP + 1, target.top - MIN_GAP + 1, target.right + MIN_GAP - 1, target.bottom + MIN_GAP - 1);

        let cost = overlapArea(rect, grown) * 200 + overlapArea(rect, nav) * 1000;
        highlights.forEach((other, i) => {
            if (i === index) return;
            cost += overlapArea(rect, other) * 1000;
            if (segmentCrossesRect(line, other)) cost += 900;
        });
        if (segmentCrossesRect(line, nav)) cost += 900;
        cost += length * 4 + Math.abs(left + w / 2 - (target.left + target.width / 2)) * 0.3;

        list.push({ rect, line, cost });
    };

    GAPS.forEach(gap => {
        for (let x = target.left - w; x <= target.right + STEP; x += STEP) {
            add(x, target.bottom + gap);
            add(x, target.top - gap - h);
        }
        add(target.left + target.width / 2 - w / 2, target.bottom + gap);
        add(target.left + target.width / 2 - w / 2, target.top - gap - h);
        for (let y = target.top - h; y <= target.bottom + STEP; y += STEP) {
            add(target.right + gap, y);
            add(target.left - gap - w, y);
        }
        add(target.right + gap, target.top + target.height / 2 - h / 2);
        add(target.left - gap - w, target.top + target.height / 2 - h / 2);
    });

    return list.sort((a, b) => a.cost - b.cost);
}

function permutations(items) {
    if (items.length <= 1) return [items];
    return items.flatMap((item, i) =>
        permutations([...items.slice(0, i), ...items.slice(i + 1)]).map(rest => [item, ...rest]));
}

// sizes[i] = {w, h} do balão do destaque highlights[i]. Devolve [{rect, line}] na mesma ordem.
// A escolha é gulosa, então testa todas as ordens de colocação (são no máximo 5 balões) e fica com a melhor.
export function layoutCards(sizes, highlights, nav, viewW, viewH) {
    const bounds = makeRect(MARGIN, MARGIN, viewW - MARGIN, viewH - MARGIN);
    const options = sizes.map((size, i) => candidatesFor(size, i, highlights, nav, bounds));
    let best = null;

    permutations(sizes.map((_, i) => i)).forEach(order => {
        const chosen = [];
        const placed = [];
        let total = 0;

        for (const i of order) {
            let pick = null;
            for (const option of options[i]) {
                if (pick && option.cost >= pick.cost) break; // ordenadas: daqui em diante só piora
                let cost = option.cost;
                placed.forEach(other => {
                    cost += overlapArea(option.rect, makeRect(other.rect.left - 8, other.rect.top - 8, other.rect.right + 8, other.rect.bottom + 8)) * 1000;
                    if (segmentCrossesRect(option.line, other.rect)) cost += 4000;
                    if (segmentCrossesRect(other.line, option.rect)) cost += 4000;
                    if (segmentsCross(option.line, other.line)) cost += 1500;
                });
                if (!pick || cost < pick.cost) pick = { ...option, cost };
            }
            chosen[i] = pick;
            placed.push(pick);
            total += pick.cost;
            if (best && total >= best.total) return;
        }
        if (!best || total < best.total) best = { total, chosen };
    });

    return best.chosen;
}

// Linha pontilhada do destaque ao balão, com um ponto na ponta do destaque. O traço escuro por baixo mantém a
// linha visível quando ela passa sobre uma área clara.
export function drawConnector(container, { from, to }) {
    const create = (tag, attrs) => {
        const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
        Object.entries(attrs).forEach(([name, value]) => el.setAttribute(name, value));
        container.appendChild(el);
    };
    const ends = { x1: from[0], y1: from[1], x2: to[0], y2: to[1], "stroke-linecap": "round" };
    create("line", { ...ends, stroke: "#360566", "stroke-width": 5 });
    create("line", { ...ends, stroke: "#ffffff", "stroke-width": 2, "stroke-dasharray": "4 5" });
    create("circle", { cx: from[0], cy: from[1], r: 4.5, fill: "#ffffff", stroke: "#360566", "stroke-width": 1.5 });
}
