import { scoreState } from '../core/state.js';
import { TIME_SIGNATURES, BEAT_WIDTH } from '../core/constants.js';
import { getZoomRatio } from '../ui/zoom.js';
import { locateTicks, normalizeLoopTicks } from '../core/timeline.js';

let playheadAnimFrameId = null;

export function updatePlayheadPosition() {
    const playhead = document.getElementById("playhead");
    if (!playhead || !window.Tone || !Tone.Transport) return;

    const sequence = (window.audioEngine && window.audioEngine.getPlaybackSequence)
        ? window.audioEngine.getPlaybackSequence()
        : [];

    if (sequence.length === 0) return;

    const ppq = Tone.Transport.PPQ;
    let currentTicks = Tone.Transport.ticks;

    // Normaliza os ticks visuais para o ciclo do loop
    if (window.audioEngine?.isLoopActive?.() && window.audioEngine?.getLoopTickLimits) {
        currentTicks = normalizeLoopTicks(currentTicks, window.audioEngine.getLoopTickLimits());
    }

    const { sequenceIndex, beat: targetBeatInMeasure, ticksIntoBeat } = locateTicks(scoreState, sequence, currentTicks, ppq);

    const actualMeasureIndex = sequence[sequenceIndex];

    let accumulatedX = 0;
    for (let m = 0; m < actualMeasureIndex; m++) {
        const sig = scoreState.measuresConfig?.[m]?.timeSignature || scoreState.timeSignature || "4/4";
        const cfg = TIME_SIGNATURES[sig] || TIME_SIGNATURES["4/4"];
        accumulatedX += cfg.beats * BEAT_WIDTH;
    }

    const beatWidth = BEAT_WIDTH;
    const beatX = (targetBeatInMeasure * beatWidth) + ((ticksIntoBeat / ppq) * beatWidth);
    const totalX = accumulatedX + beatX;

    // Movimenta a linha vertical
    if (playhead) {
        playhead.style.transform = `translate3d(${totalX}px, 0, 0)`;
    }

    // Cabeça do playhead (na régua acima dos compassos)
    const playheadHead = document.getElementById("playhead-head");
    if (playheadHead) {
        playheadHead.style.transform = `translate3d(${totalX}px, 0, 0)`;
    }

    // Lógica de auto-scroll da viewport
    if (scoreState.autoScrollEnabled && window.audioEngine?.isPlaying) {
        const viewport = document.querySelector(".score-viewport");
        if (viewport) {
            const viewportWidth = viewport.clientWidth;
            const currentScrollLeft = viewport.scrollLeft;
            // totalX está em px de layout; a rolagem é em px da tela (difere com o zoom da grade no celular)
            const visualX = totalX * getZoomRatio();

            // Mantém a margem de conforto (300px antes da borda direita da tela)
            const rightMarginThreshold = currentScrollLeft + viewportWidth - 300;

            if (visualX > rightMarginThreshold) {
                viewport.scrollLeft = visualX - 150; // Centraliza ligeiramente à frente
            } else if (visualX < currentScrollLeft) {
                viewport.scrollLeft = Math.max(0, visualX - 50); // Se voltar pelo loop
            }
        }
    }

    return totalX;
}
export function animatePlayhead() {
    if (!window.audioEngine || !window.audioEngine.isPlaying) return;
    updatePlayheadPosition();
    playheadAnimFrameId = requestAnimationFrame(animatePlayhead);
}

export function startPlayheadAnimation() {
    if (playheadAnimFrameId) cancelAnimationFrame(playheadAnimFrameId);
    playheadAnimFrameId = requestAnimationFrame(animatePlayhead);
}

export function pausePlayheadAnimation() {
    if (playheadAnimFrameId) cancelAnimationFrame(playheadAnimFrameId);
    playheadAnimFrameId = null;
    updatePlayheadPosition();
}

export function stopPlayheadAnimation() {
    if (playheadAnimFrameId) cancelAnimationFrame(playheadAnimFrameId);
    playheadAnimFrameId = null;
    const totalX = updatePlayheadPosition();

    // Com auto-scroll, volta a viewport para o início da partitura (ou do loop)
    if (scoreState.autoScrollEnabled && totalX !== undefined) {
        const viewport = document.querySelector(".score-viewport");
        if (viewport) viewport.scrollLeft = Math.max(0, totalX * getZoomRatio() - 50);
    }
}

window.updatePlayheadPosition = updatePlayheadPosition;
window.startPlayheadAnimation = startPlayheadAnimation;
window.pausePlayheadAnimation = pausePlayheadAnimation;
window.stopPlayheadAnimation = stopPlayheadAnimation;