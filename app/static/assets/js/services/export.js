import { scoreState, isInstrumentHidden } from '../core/state.js';
import { TIME_SIGNATURES } from '../core/constants.js';
import { showToast } from '../ui/toast.js';

export function exportScoreToJSON() {
    try {
        const { loopState, selectedSelection, strokeFeedback, ...cleanScoreData } = scoreState;
        const jsonString = JSON.stringify(cleanScoreData, null, 2);
        const blob = new Blob([jsonString], { type: "application/json" });
        const url = URL.createObjectURL(blob);

        const fileName = (scoreState.title || "arranjos-easygroove")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "-")
            .replace(/-+/g, "-")
            .replace(/^-|-$/g, "");

        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `${fileName}.json`;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);

        if (typeof showToast === "function") showToast("JSON exportado com sucesso!");
    } catch (err) {
        console.error("Erro ao exportar JSON:", err);
    }
}

export function setupExportEvents() {
    const btnPopover = document.getElementById("btn-export-popover");
    const dropdown = document.getElementById("export-dropdown");

    if (!btnPopover || !dropdown) return;

    btnPopover.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        dropdown.classList.toggle("active");
    });

    document.addEventListener("click", (e) => {
        if (!dropdown.contains(e.target) && e.target !== btnPopover) {
            dropdown.classList.remove("active");
        }
    });

    document.getElementById("btn-export-json")?.addEventListener("click", () => {
        dropdown.classList.remove("active");
        exportScoreToJSON();
    });

    document.getElementById("btn-export-audio")?.addEventListener("click", () => {
        dropdown.classList.remove("active");
        exportScoreToAudio();
    });
}

function bufferToWav(buffer) {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const format = 1;
    const bitDepth = 16;

    let result;
    if (numChannels === 2) {
        const left = buffer.getChannelData(0);
        const right = buffer.getChannelData(1);
        result = interleave(left, right);
    } else {
        result = buffer.getChannelData(0);
    }

    return encodeWAV(result, numChannels, sampleRate, bitDepth);
}

function interleave(left, right) {
    const length = left.length + right.length;
    const result = new Float32Array(length);
    let inputIndex = 0;

    for (let index = 0; index < length;) {
        result[index++] = left[inputIndex];
        result[index++] = right[inputIndex];
        inputIndex++;
    }
    return result;
}

function encodeWAV(samples, numChannels, sampleRate, bitDepth) {
    const bytesPerSample = bitDepth / 8;
    const blockAlign = numChannels * bytesPerSample;
    const buffer = new ArrayBuffer(44 + samples.length * bytesPerSample);
    const view = new DataView(buffer);

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + samples.length * bytesPerSample, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    writeString(view, 36, 'data');
    view.setUint32(40, samples.length * bytesPerSample, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i++, offset += 2) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }

    return new Blob([buffer], { type: 'audio/wav' });
}

function writeString(view, offset, string) {
    for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
    }
}

// Ajusta o ganho do arquivo inteiro para que o pico fique em `target` (0-1); mantém o equilíbrio entre os instrumentos
function normalizePeak(buffer, target) {
    let peak = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
        const data = buffer.getChannelData(c);
        for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
    }
    if (peak < 1e-4) return;
    const gain = target / peak;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
        const data = buffer.getChannelData(c);
        for (let i = 0; i < data.length; i++) data[i] *= gain;
    }
}

export async function exportScoreToAudio() {
    try {
        if (typeof showToast === "function") {
            showToast("Gerando áudio em segundo plano... aguarde.");
        }

        const bpm = scoreState.bpm || 120;
        const secondsPerBeat = 60 / bpm;

        // 1. Obtém a sequência de execução real considerando os ritornelos
        const sequence = window.audioEngine ? window.audioEngine.getPlaybackSequence(true) : Array.from({ length: scoreState.measuresCount }, (_, i) => i);

        // 2. Calcula o número total de batidas (beats) com base na sequência com ritornelos
        let totalBeats = 0;
        sequence.forEach(mIdx => {
            const sig = scoreState.measuresConfig?.[mIdx]?.timeSignature || scoreState.timeSignature || "4/4";
            const config = TIME_SIGNATURES[sig] || TIME_SIGNATURES["4/4"];
            totalBeats += config.beats;
        });

        const durationInSeconds = (totalBeats * secondsPerBeat) + 1.5; // Margem extra para cauda do som

        // Instrumentos que entram no áudio (não ocultos, com volume)
        const audibleInstruments = scoreState.instruments.filter(inst => !isInstrumentHidden(inst) && inst.volume > 0);

        // As amostras (.wav) precisam estar carregadas antes de renderizar, senão cai nos sons sintetizados de reserva
        if (window.audioEngine) await window.audioEngine.ensureSamplesLoaded(audibleInstruments);

        // 3. Renderiza o áudio via Tone.Offline
        const renderedBuffer = await Tone.Offline(async () => {
            const offlineSynths = {};

            // Mesma mixagem do app (volumes, bus mestre e limitadores) dentro do OfflineAudioContext
            if (window.audioEngine) window.audioEngine.prepareOfflineMix(audibleInstruments);

            // Instancia os sintetizadores conectados ao novo OfflineAudioContext
            audibleInstruments.forEach(inst => {
                if (window.audioEngine) {
                    offlineSynths[inst.id] = window.audioEngine.createSynthsForInstrument(inst.id, true);
                }
            });

            let currentTime = 0;

            // Percorre a sequência respeitando a ordem dos ritornelos
            sequence.forEach(mIdx => {
                const sig = scoreState.measuresConfig?.[mIdx]?.timeSignature || scoreState.timeSignature || "4/4";
                const config = TIME_SIGNATURES[sig] || TIME_SIGNATURES["4/4"];

                for (let b = 0; b < config.beats; b++) {
                    const beatTime = currentTime + (b * secondsPerBeat);

                    scoreState.instruments.forEach(inst => {
                        if (isInstrumentHidden(inst) || inst.volume === 0) return;

                        const beatData = inst.pattern?.[mIdx]?.[b];
                        if (!beatData || !beatData.notes) return;

                        const subdivs = beatData.subdivisions || config.subdivisions;
                        const subdivDuration = secondsPerBeat / subdivs;

                        beatData.notes.forEach((stroke, step) => {
                            if (stroke && offlineSynths[inst.id]) {
                                const noteTime = beatTime + (step * subdivDuration);
                                triggerOfflineSynthStroke(offlineSynths[inst.id], inst.id, stroke, noteTime);
                            }
                        });
                    });
                }

                currentTime += config.beats * secondsPerBeat;
            });
        }, durationInSeconds);

        normalizePeak(renderedBuffer, 0.89); // ≈ -1 dBFS, sem distorção: o mix foi renderizado com folga
        const wavBlob = bufferToWav(renderedBuffer);
        const url = URL.createObjectURL(wavBlob);

        const fileName = (scoreState.title || "audio-easygroove")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "-")
            .replace(/-+/g, "-");

        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `${fileName}.wav`;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);

        if (typeof showToast === "function") {
            showToast("Áudio .WAV exportado com sucesso!");
        }
    } catch (err) {
        console.error("Erro na geração do áudio:", err);
        showToast("Ocorreu um erro ao gerar o arquivo de áudio.", true);
    }
}

// Disparador de síntese dedicado para a rede offline isolada
function triggerOfflineSynthStroke(instSynths, instId, stroke, execTime) {
    if (!instSynths || !stroke) return;

    const baseType = instId.split("_")[0];
    // Canal do instrumento na mixagem offline (as amostras entram por ele, com o volume do instrumento)
    const channel = window.audioEngine.offlineChannels[instId] || Tone.getDestination();

    if (instSynths.params) {
        window.audioEngine.triggerSurdoStroke(instSynths, stroke, execTime);
    } else if (baseType === "caixa") {
        if (window.audioEngine.playInstrumentSample("caixa", stroke, channel, execTime)) return;
        if (stroke === "pele-aberto") {
            instSynths.pele?.triggerAttackRelease("F2", "16n", execTime, 0.9);
            instSynths.esteira?.triggerAttackRelease("16n", execTime, 0.6);
        } else if (stroke === "fantasma") {
            instSynths.pele?.triggerAttackRelease("E2", "32n", execTime, 0.3);
            instSynths.esteira?.triggerAttackRelease("32n", execTime, 0.15);
        } else if (stroke === "aro") {
            instSynths.aro?.triggerAttackRelease("A4", "32n", execTime, 0.6);
        } else if (stroke === "rimshot" || stroke === "rimshot-forte") {
            instSynths.pele?.triggerAttackRelease("A2", "16n", execTime, 1.0);
            instSynths.rimshot?.triggerAttackRelease(320, "16n", execTime, 0.85);
        } else if (stroke === "rimshot-fraco") {
            instSynths.pele?.triggerAttackRelease("A2", "16n", execTime, 0.65);
            instSynths.rimshot?.triggerAttackRelease(320, "16n", execTime, 0.5);
        } else if (stroke === "rufo") {
            for (let r = 0; r < 3; r++) {
                const subTime = execTime + (r * 0.025);
                instSynths.esteira?.triggerAttackRelease(0.015, subTime, 0.4 - (r * 0.08));
            }
        }
    } else if (baseType === "repique") {
        if (window.audioEngine.playInstrumentSample("repique", stroke, channel, execTime)) return;
        if (stroke === "pele-aberto") {
            instSynths.main?.triggerAttackRelease("D3", "16n", execTime, 0.95);
        } else if (stroke === "rimshot") {
            instSynths.main?.triggerAttackRelease("F3", "16n", execTime, 1.0);
            instSynths.rimshot?.triggerAttackRelease(320, "32n", execTime, 0.7);
        } else if (stroke === "aro") {
            instSynths.aro?.triggerAttackRelease("B4", "32n", execTime, 0.65);
        } else if (stroke === "slap") {
            instSynths.main?.triggerAttackRelease("G3", "32n", execTime, 1.0);
            instSynths.aro?.triggerAttackRelease("D5", "32n", execTime, 0.5);
        } else if (stroke === "borda") {
            instSynths.main?.triggerAttackRelease("E3", "32n", execTime, 0.65);
            instSynths.aro?.triggerAttackRelease("G4", "32n", execTime, 0.3);
        } else if (stroke === "corpo") {
            instSynths.main?.triggerAttackRelease("A2", "32n", execTime, 0.4);
        } else if (stroke === "rufo") {
            for (let r = 0; r < 3; r++) {
                const subTime = execTime + (r * 0.022);
                instSynths.main?.triggerAttackRelease("D3", 0.015, subTime, 0.5);
            }
        }
    } else if (baseType === "chocalho") {
        if (window.audioEngine.playInstrumentSample("chocalho", stroke, channel, execTime)) return;
        const acentuado = stroke.endsWith("-acentuado");
        if (instSynths.filter) instSynths.filter.frequency.setValueAtTime(acentuado ? 4200 : 3200, execTime);
        instSynths.noise?.triggerAttackRelease(acentuado ? "16n" : "32n", execTime, acentuado ? 0.85 : 0.5);
    } else if (baseType === "tamborim") {
        if (window.audioEngine.playInstrumentSample("tamborim", stroke, channel, execTime)) return;
        if (stroke === "tamborim-chapado") {
            instSynths.main?.triggerAttackRelease("A3", "16n", execTime, 1.0);
        } else if (stroke === "tamborim-ponta") {
            instSynths.main?.triggerAttackRelease("F#3", "16n", execTime, 0.75);
        } else if (stroke === "abafado") {
            instSynths.main?.triggerAttackRelease("A3", "32n", execTime, 0.4);
        } else if (stroke === "aro") {
            instSynths.main?.triggerAttackRelease("E4", "32n", execTime, 0.6);
        } else if (stroke === "volta") {
            instSynths.main?.triggerAttackRelease("G#3", "32n", execTime, 0.7);
        }
    } else if (baseType === "agogo") {
        if (window.audioEngine.playInstrumentSample("agogo", stroke, channel, execTime)) return;
        const agogoNotes = { "agogo-1": "D5", "agogo-2": "G5", "agogo-3": "A5", "agogo-4": "D6" };
        if (agogoNotes[stroke]) instSynths.main?.triggerAttackRelease(agogoNotes[stroke], "32n", execTime, 0.75);
    } else if (baseType === "xequere") {
        if (window.audioEngine.playInstrumentSample("xequere", stroke, channel, execTime)) return;
        if (stroke === "xequere-baixo") {
            if (instSynths.filter) instSynths.filter.frequency.setValueAtTime(1500, execTime);
            instSynths.baixo?.triggerAttackRelease("16n", execTime, 0.75);
        } else if (stroke === "xequere-cima") {
            if (instSynths.filter) instSynths.filter.frequency.setValueAtTime(3500, execTime);
            instSynths.cima?.triggerAttackRelease("32n", execTime, 0.6);
        }
    } else if (baseType === "triangulo") {
        if (window.audioEngine.playInstrumentSample("triangulo", stroke, channel, execTime)) return;
        if (stroke === "triangulo-fechado") {
            instSynths.fechado?.triggerAttackRelease("E7", "32n", execTime, 0.55);
        } else if (stroke === "triangulo-aberto-curto") {
            instSynths.curto?.triggerAttackRelease("E7", "16n", execTime, 0.6);
        } else if (stroke === "triangulo-aberto-longo") {
            instSynths.longo?.triggerAttackRelease("E7", "8n", execTime, 0.6);
        }
    } else if (baseType === "timbal") {
        if (window.audioEngine.playInstrumentSample("timbal", stroke, channel, execTime)) return;
        if (stroke === "timbal-open") {
            instSynths.main?.triggerAttackRelease("A3", "32n", execTime, 0.9);
        } else if (stroke === "timbal-bass") {
            instSynths.main?.triggerAttackRelease("D2", "32n", execTime, 0.95);
        } else if (stroke === "timbal-fantasma") {
            instSynths.main?.triggerAttackRelease("A3", "32n", execTime, 0.25);
        } else if (stroke === "timbal-slap") {
            instSynths.slap?.triggerAttackRelease("E4", "32n", execTime, 0.75);
            instSynths.main?.triggerAttackRelease("A3", "32n", execTime, 0.45);
        }
    }
}