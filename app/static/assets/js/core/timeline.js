// Contas de tempo da reprodução (ordem dos compassos e posições em pulsos), sem DOM e sem Tone.js.
// O estado chega por parâmetro; `ppq` é o número de pulsos por tempo do transporte (192 no Tone.js).
import { getMeasureConfig } from './scoreLogic.js';

export const PPQ = 192;

// Ordem em que os compassos tocam, com os ritornelos expandidos. Com `loop` ({startMeasure, endMeasure}), só valem
// os ritornelos que cabem inteiros dentro do trecho.
export function buildPlaybackSequence(state, loop = null) {
    const sequence = [];
    let m = 0;
    let repeats = (state.repeats || []).slice().sort((a, b) => a.start - b.start);

    if (loop) {
        const { startMeasure, endMeasure } = loop;
        repeats = repeats.filter(r => r.start >= startMeasure && r.end <= endMeasure - 1);
    }

    while (m < state.measuresCount) {
        const repeat = repeats.find(r => r.start === m);

        if (repeat && repeat.end >= repeat.start && repeat.end < state.measuresCount) {
            const repeatCount = repeat.times || 2;
            for (let count = 0; count < repeatCount; count++) {
                for (let stepM = repeat.start; stepM <= repeat.end; stepM++) {
                    sequence.push(stepM);
                }
            }
            m = repeat.end + 1;
        } else {
            sequence.push(m);
            m++;
        }
    }

    return sequence;
}

export function measureTicks(state, m, ppq = PPQ) {
    return getMeasureConfig(state, m).beats * ppq;
}

// Posição da subdivisão `slot` dentro de um tempo dividido em `subdivisions` partes
export function subdivisionTick(slot, subdivisions, ppq = PPQ) {
    return Math.round(slot * ppq / subdivisions);
}

// Para cada compasso da sequência: pulso em que começa, duração e pulso inicial de cada tempo
export function buildSequenceTimeline(state, sequence, ppq = PPQ) {
    let startTick = 0;
    return sequence.map(mIdx => {
        const { beats } = getMeasureConfig(state, mIdx);
        const entry = {
            mIdx,
            startTick,
            ticks: beats * ppq,
            beatTicks: Array.from({ length: beats }, (_, b) => startTick + b * ppq)
        };
        startTick += entry.ticks;
        return entry;
    });
}

export function sequenceTotalTicks(state, sequence, ppq = PPQ) {
    return sequence.reduce((sum, mIdx) => sum + measureTicks(state, mIdx, ppq), 0);
}

export function countBeats(state, sequence) {
    return sequence.reduce((sum, mIdx) => sum + getMeasureConfig(state, mIdx).beats, 0);
}

// Início e fim (em pulsos) do trecho em loop definido em state.loopState
export function computeLoopTickLimits(state, sequence, ppq = PPQ) {
    let startTicks = 0;
    let endTicks = 0;

    for (const mIdx of sequence) {
        const ticks = measureTicks(state, mIdx, ppq);
        if (mIdx < state.loopState.startMeasure) startTicks += ticks;
        if (mIdx < state.loopState.endMeasure) endTicks += ticks;
    }

    // Modo livre: soma o deslocamento (em subdivisões) dentro do compasso inicial/final
    const unitTicks = (m) => ppq / getMeasureConfig(state, m).subdivisions;
    const { startMeasure, endMeasure, startUnit = 0, endUnit = 0 } = state.loopState;
    if (sequence.includes(startMeasure)) startTicks += Math.round(startUnit * unitTicks(startMeasure));
    if (sequence.includes(endMeasure)) endTicks += Math.round(endUnit * unitTicks(endMeasure));

    return { startTicks, endTicks };
}

// Traz os pulsos decorridos para dentro do ciclo do loop
export function normalizeLoopTicks(ticks, { startTicks, endTicks }) {
    const loopDuration = endTicks - startTicks;
    if (loopDuration > 0 && ticks >= startTicks) {
        return startTicks + ((ticks - startTicks) % loopDuration);
    }
    return ticks;
}

// Inverso do agendamento: em que item da sequência, tempo e fração do tempo estão os pulsos decorridos.
// Depois do fim, fica no final do último compasso. A sequência não pode ser vazia.
export function locateTicks(state, sequence, ticks, ppq = PPQ) {
    let accumulatedTicks = 0;

    for (let i = 0; i < sequence.length; i++) {
        const size = measureTicks(state, sequence[i], ppq);

        if (ticks < accumulatedTicks + size) {
            const ticksInMeasure = ticks - accumulatedTicks;
            return { sequenceIndex: i, beat: Math.floor(ticksInMeasure / ppq), ticksIntoBeat: ticksInMeasure % ppq };
        }
        accumulatedTicks += size;
    }

    const last = sequence.length - 1;
    return { sequenceIndex: last, beat: getMeasureConfig(state, sequence[last]).beats - 1, ticksIntoBeat: ppq };
}

// Pulso de {compasso, subdivisão}; com repetições, usa a passada mais próxima de `current`. null se o compasso não toca
export function findTickForPosition(state, sequence, measure, unit, current, ppq = PPQ) {
    let acc = 0;
    let best = null;

    for (const mIdx of sequence) {
        const size = measureTicks(state, mIdx, ppq);

        if (mIdx === measure) {
            const distance = current < acc ? acc - current : Math.max(0, current - (acc + size));
            if (!best || distance < best.distance) {
                best = { distance, tick: acc + Math.round(unit * ppq / getMeasureConfig(state, mIdx).subdivisions) };
            }
        }
        acc += size;
    }

    return best ? best.tick : null;
}
