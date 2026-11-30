// Zoom da grade no celular: pinça com dois dedos sobre a partitura. Reduz ou amplia a grade e os cards dos instrumentos
// (CSS `zoom` na régua de compassos e no corpo da partitura); o cabeçalho e o resto da tela não mudam.
// O zoom nativo do navegador não ajudava: a página tem a largura da tela e a grade rola dentro de um container.
import { isTouchOnly } from '../core/mode.js';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 1.6;
const ZOOMED_SELECTOR = ".sticky-top-track, .workspace-body";

let zoom = 1;

// Escala visual da grade (pixels da tela por pixel de layout). Mede no DOM em vez de supor o `zoom`, porque os
// navegadores divergem em como getBoundingClientRect/offsetWidth refletem o CSS zoom; assim o cálculo vale em todos.
export function getZoomRatio() {
    const track = document.getElementById("measures-track");
    if (!track || !track.offsetWidth) return 1;
    return track.getBoundingClientRect().width / track.offsetWidth || 1;
}

function applyZoom(next, centerX, centerY, viewport) {
    next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
    if (Math.abs(next - zoom) < 0.001) return;

    const before = getZoomRatio();
    zoom = next;
    document.querySelectorAll(ZOOMED_SELECTOR).forEach(el => { el.style.zoom = String(zoom); });
    const factor = getZoomRatio() / before;

    // Mantém sob os dedos o ponto que estava no centro da pinça
    const rect = viewport.getBoundingClientRect();
    const cx = centerX - rect.left;
    const cy = centerY - rect.top;
    viewport.scrollLeft = (viewport.scrollLeft + cx) * factor - cx;
    viewport.scrollTop = (viewport.scrollTop + cy) * factor - cy;
}

export function setupZoomEvents() {
    if (!isTouchOnly()) return;
    const viewport = document.querySelector(".score-viewport");
    if (!viewport) return;

    let startDistance = 0;
    let startZoom = 1;

    const distance = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const center = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });

    viewport.addEventListener("touchstart", (e) => {
        if (e.touches.length === 2) {
            startDistance = distance(e.touches);
            startZoom = zoom;
        }
    }, { passive: true });

    viewport.addEventListener("touchmove", (e) => {
        if (e.touches.length !== 2 || !startDistance) return;
        e.preventDefault(); // não deixa a pinça virar zoom da página nem rolagem
        const c = center(e.touches);
        applyZoom(startZoom * (distance(e.touches) / startDistance), c.x, c.y, viewport);
    }, { passive: false });

    const end = (e) => { if (e.touches.length < 2) startDistance = 0; };
    viewport.addEventListener("touchend", end, { passive: true });
    viewport.addEventListener("touchcancel", end, { passive: true });
}
