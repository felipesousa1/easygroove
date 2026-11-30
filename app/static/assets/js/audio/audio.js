// assets/js/audio.js - MOTOR DE ÁUDIO (TONE.JS)

import { scoreState, isInstrumentHidden } from '../core/state.js';
import { TIME_SIGNATURES } from '../core/constants.js';

// MetalSynth (rimshot) usa a assinatura (nota, duração, tempo, velocidade); sem a nota, "tempo" e
// "velocidade" eram lidos como duração/tempo e os disparos lançavam "Start time must be strictly greater..."
const RIMSHOT_NOTE = 320;

// Surdos de marcação (1ª e 2ª): fundamental e parciais em Hz fixos (sem queda de pitch), nível em dB em relação à
// fundamental. Cada toque tem queda em dB/s e dura `length` s, terminando num fade de `fade` s; os parciais agudos
// decaem `partialExtraDbPerSec` mais rápido que a fundamental. thump = ruído curto passa-baixa no ataque;
// punch = soco de sub-grave (seno com queda rápida de pitch) no instante da batida.
const SURDO_MARCACAO = {
    surdo1: {
        f0: 50.5,
        partials: [{ freq: 82, db: -6 }, { freq: 102, db: -12 }, { freq: 122, db: -15 }, { freq: 154, db: -15 }],
        aberto: { dbPerSec: 25, length: 0.9, fade: 0.06, velocity: 1 },
        fechado: { dbPerSec: 60, length: 0.4, fade: 0.06, velocity: 0.65 },
        partialExtraDbPerSec: 12,
        thump: { cutoff: 1500, decay: 0.015, level: 0.1 },
        punch: { freq: 58, glide: 2.2, pitchDecay: 0.04, decay: 0.16, level: 0.5 },
        trimDb: 3
    },
    // Mesmo timbre do 1ª, ~2 semitons mais agudo (frequências × 1,12) e com menos reverberação
    surdo2: {
        f0: 56.5,
        partials: [{ freq: 92, db: -6 }, { freq: 114, db: -12 }, { freq: 137, db: -15 }, { freq: 172, db: -15 }],
        aberto: { dbPerSec: 34, length: 0.7, fade: 0.06, velocity: 1 },
        fechado: { dbPerSec: 60, length: 0.35, fade: 0.06, velocity: 0.65 },
        partialExtraDbPerSec: 12,
        thump: { cutoff: 1500, decay: 0.015, level: 0.1 },
        punch: { freq: 64, glide: 2.2, pitchDecay: 0.04, decay: 0.14, level: 0.5 },
        trimDb: 3
    },
    // Mesmo timbre, mais uma vez ~2 semitons acima do 2ª (× 1,12), com reverberação ainda menor.
    // mao: corta o aberto ainda ressoando e faz uma nota baixa e curta (a gravação terceira-mao.wav está em ~116 Hz).
    // amostras: aro e corpo tocam os .wav gravados (USE_SURDO_AMOSTRAS = false usa os sintetizadores de reserva).
    surdo3: {
        f0: 63.5,
        partials: [{ freq: 103, db: -6 }, { freq: 128, db: -12 }, { freq: 153, db: -15 }, { freq: 193, db: -15 }],
        aberto: { dbPerSec: 43, length: 0.55, fade: 0.06, velocity: 1 },
        fechado: { dbPerSec: 60, length: 0.3, fade: 0.06, velocity: 0.65 },
        partialExtraDbPerSec: 12,
        thump: { cutoff: 1500, decay: 0.015, level: 0.1 },
        punch: { freq: 72, glide: 2.2, pitchDecay: 0.04, decay: 0.12, level: 0.5 },
        mao: { freq: 116, length: 0.18, fade: 0.05, velocity: 0.35, thumpLevel: 0.15 },
        amostras: { aro: { file: "terceira-aro.wav", gain: 1.5 }, corpo: { file: "repique-corpo.wav", gain: 0.6 } },
        trimDb: 3
    }
};

// Amostras gravadas em assets/strokes/. Sem amostra carregada, cai no sintetizador de reserva.
const USE_SURDO_AMOSTRAS = true;
const SAMPLES_URL = "assets/strokes/";
let sampleBuffers = null;

// Toques gravados da caixa e do repique (o sintetizado continua em triggerStroke como reserva).
// enabled = false volta aos toques sintetizados daquele instrumento.
const USE_CAIXA_AMOSTRAS = true;
const USE_REPIQUE_AMOSTRAS = true;
const USE_TAMBORIM_AMOSTRAS = true;
const USE_CHOCALHO_AMOSTRAS = true;
const USE_AGOGO_AMOSTRAS = true;
const USE_XEQUERE_AMOSTRAS = true;
const USE_TRIANGULO_AMOSTRAS = true;
const USE_TIMBAL_AMOSTRAS = true;
const INSTRUMENT_SAMPLES = {
    caixa: {
        enabled: USE_CAIXA_AMOSTRAS,
        strokes: {
            "pele-aberto": { file: "caixa-aberto2.wav", gain: 0.8 },
            fantasma: { file: "caixa-fantasma2.wav", gain: 1 },
            aro: { file: "caixa-aro2.wav", gain: 0.9 },
            "rimshot-forte": { file: "caixa-rimshot-forte2.wav", gain: 0.8 },
            rimshot: { file: "caixa-rimshot-forte2.wav", gain: 0.8 },
            "rimshot-fraco": { file: "caixa-rimshot-fraco2.wav", gain: 1 },
            rufo: { file: "caixa-rufo2.wav", gain: 0.7 }
        }
    },
    repique: {
        enabled: USE_REPIQUE_AMOSTRAS,
        strokes: {
            "pele-aberto": { file: "repique-centro2.wav", gain: 1.5 },
            borda: { file: "repique-borda2.wav", gain: 0.85 },
            rimshot: { file: "repique-rimshot2.wav", gain: 1.5 },
            slap: { file: "repique-slap2.wav", gain: 1.4 },
            rufo: { file: "repique-rufo2.wav", gain: 2 },
            aro: { file: "repique-aro2.wav", gain: 1.2 },
            corpo: { file: "repique-corpo2.wav", gain: 0.8 }
        }
    },
    chocalho: {
        enabled: USE_CHOCALHO_AMOSTRAS,
        strokes: {
            // Frente e trás soam igual (o som do trás original); os acentuados usam o som do frente original, mais forte
            "chocalho-frente": { file: "chocalho-tras2.wav", gain: 1 },
            "chocalho-tras": { file: "chocalho-tras2.wav", gain: 1 },
            "chocalho-frente-acentuado": { file: "chocalho-frente2.wav", gain: 1.5 },
            "chocalho-tras-acentuado": { file: "chocalho-frente2.wav", gain: 1.5 }
        }
    },
    agogo: {
        enabled: USE_AGOGO_AMOSTRAS,
        strokes: {
            "agogo-1": { file: "agogo-1.wav", gain: 0.8 },
            "agogo-2": { file: "agogo-2.wav", gain: 0.85 },
            "agogo-3": { file: "agogo-3.wav", gain: 0.8 },
            "agogo-4": { file: "agogo-4.wav", gain: 0.75 }
        }
    },
    xequere: {
        enabled: USE_XEQUERE_AMOSTRAS,
        strokes: {
            "xequere-baixo": { file: "xequere-baixo2.wav", gain: 0.8 },
            "xequere-cima": { file: "xequere-cima2.wav", gain: 0.8 }
        }
    },
    triangulo: {
        enabled: USE_TRIANGULO_AMOSTRAS,
        strokes: {
            "triangulo-fechado": { file: "triangulo-fechado.wav", gain: 0.6 },
            "triangulo-aberto-curto": { file: "triangulo-aberto-curto.wav", gain: 0.6 },
            "triangulo-aberto-longo": { file: "triangulo-aberto-longo.wav", gain: 0.6 }
        }
    },
    timbal: {
        enabled: USE_TIMBAL_AMOSTRAS,
        strokes: {
            "timbal-open": { file: "timbal-open2.wav", gain: 0.8 },
            "timbal-slap": { file: "timbal-slap2.wav", gain: 0.7 },
            "timbal-bass": { file: "timbal-bass.wav", gain: 0.7 },
            "timbal-fantasma": { file: "timbal-fantasma.wav", gain: 0.7 }
        }
    },
    tamborim: {
        enabled: USE_TAMBORIM_AMOSTRAS,
        strokes: {
            "tamborim-chapado": { file: "tamborim-chapado2.wav", gain: 0.85 },
            "tamborim-ponta": { file: "tamborim-ponta2.wav", gain: 0.85 },
            volta: { file: "tamborim-volta2.wav", gain: 0.7 },
            abafado: { file: "tamborim-abafado2.wav", gain: 0.65 }
        }
    }
};

function loadSamples(files) {
    if (!window.Tone) return;
    if (!sampleBuffers) sampleBuffers = new Tone.ToneAudioBuffers({ urls: {}, baseUrl: SAMPLES_URL });
    files.forEach((file) => { if (!sampleBuffers.has(file)) sampleBuffers.add(file, file); });
}

function loadInstrumentSamples(baseType) {
    const cfg = INSTRUMENT_SAMPLES[baseType];
    if (cfg?.enabled) loadSamples([...new Set(Object.values(cfg.strokes).map(a => a.file))]);
}

function loadSurdoSamples(amostras) {
    if (USE_SURDO_AMOSTRAS) loadSamples(Object.values(amostras).map(a => a.file));
}

// Devolve false se a amostra não existe ou ainda não carregou (o chamador usa o sintetizador de reserva)
// Batidas de amostra soando ao mesmo tempo por instrumento (canal). Com andamento alto, caudas longas (triângulo,
// agogô, timbal) se acumulam; acima do limite a mais antiga recebe um fade curto e é parada, como a mão na pele.
const SAMPLE_MAX_VOICES = 6;

// Renderização offline (exportação): o JS agenda tudo de uma vez e o áudio roda depois, então nada de limitar vozes nem
// parar fontes pelo relógio da página; o tempo vale só no relógio do próprio contexto.
const isOfflineContext = (rawCtx) => typeof OfflineAudioContext !== "undefined" && rawCtx instanceof OfflineAudioContext;
const sampleVoices = new WeakMap(); // destino (canal) -> batidas ativas, da mais antiga para a mais nova

function playSample(file, destination, time, gain) {
    if (!sampleBuffers || !sampleBuffers.has(file)) return false;
    const buffer = sampleBuffers.get(file);
    if (!buffer || !buffer.loaded) return false;

    // Nós nativos (um par por batida, descartado ao terminar): bem mais leves que Tone.Gain + ToneBufferSource
    const ctx = Tone.getContext().rawContext;
    const source = ctx.createBufferSource();
    source.buffer = buffer.get();
    const gainNode = ctx.createGain();
    gainNode.gain.value = gain;
    source.connect(gainNode);
    Tone.connect(gainNode, destination);

    let voices = sampleVoices.get(destination);
    if (!voices) { voices = []; sampleVoices.set(destination, voices); }
    const voice = { source, gainNode };
    voices.push(voice);
    source.onended = () => {
        source.disconnect(); gainNode.disconnect();
        const i = voices.indexOf(voice);
        if (i >= 0) voices.splice(i, 1);
    };

    // Só protege contra horário já passado: Tone.now() inclui o lookAhead e atrasaria batidas do Transport
    const start = Math.max(time, ctx.currentTime + 0.005);
    source.start(start);

    while (voices.length > SAMPLE_MAX_VOICES && !isOfflineContext(ctx)) {
        const old = voices.shift();
        try { old.gainNode.gain.setTargetAtTime(0, start, 0.008); } catch (e) { }
        // Para a fonte depois do fade (pelo relógio da página, como nos surdos: agendar stop() no áudio pesou)
        const delay = Math.max(0, (start + 0.07 - ctx.currentTime) * 1000);
        setTimeout(() => { try { old.source.stop(); } catch (e) { } }, delay);
    }
    return true;
}

function playSurdoSample(file, destination, time, gain) {
    return USE_SURDO_AMOSTRAS && playSample(file, destination, time, gain);
}

// Afinação geral dos surdos: multiplica a fundamental, os parciais e o punch das tabelas acima (1,1 ≈ 1,6 semitom
// mais agudo). Um único número para deixar todos mais ou menos graves.
const SURDO_PITCH_SCALE = 1.2;

// Curva de volume dos surdos (ganho do canal, em dB): 50% = padrão e 100% = máximo sem distorção. Abaixo de 50% segue a
// mesma inclinação dos outros instrumentos (0,48 dB por ponto); acima de 50% sobe devagar até o teto de 100%.
// Os surdos já saturam sozinhos (o timbre é "gordo"), então não dá para empurrar o canal para cima como nos demais.
const SURDO_VOLUME_DB = { at50: -9.3, at100: -1 };

// ---- Voz dos surdos 1ª/2ª/3ª: nós nativos criados a cada batida e descartados ao terminar ----
// Sintetizadores do Tone.js ficam sempre ativos (osciladores, sinais), mesmo parados: 10 por surdo custavam ~10% de
// um núcleo cada e, com batidas abertas sobrepostas, o áudio do navegador não acompanhava (o contexto morria).
// Aqui só existem nós enquanto a batida soa. Cada batida tem um "bus" de ganho para poder ser cortada inteira.
// Máximo de batidas de um surdo soando ao mesmo tempo (as mais antigas são cortadas)
const SURDO_MAX_HITS = 4;
const surdoNoiseBuffers = new WeakMap(); // contexto -> buffer de ruído branco (reaproveitado)

function surdoNoiseBuffer(ctx) {
    let buffer = surdoNoiseBuffers.get(ctx);
    if (!buffer) {
        const rate = ctx.sampleRate;
        buffer = ctx.createBuffer(1, Math.ceil(rate * 0.1), rate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        surdoNoiseBuffers.set(ctx, buffer);
    }
    return buffer;
}

function startSurdoHit(group, time, destination = group.preGain) {
    const ctx = Tone.getContext();
    const bus = ctx.createGain();
    Tone.connect(bus, destination);
    const start = Math.max(time, ctx.currentTime);
    const hit = { bus, start, end: start, last: null, sources: [] };
    group.hits.add(hit);

    // Limite de segurança: batidas demais vivas ao mesmo tempo (andamento alto + toques abertos) pesam no áudio;
    // as mais antigas já estão quase mudas e são cortadas
    if (group.hits.size > SURDO_MAX_HITS) {
        let extra = group.hits.size - SURDO_MAX_HITS;
        for (const old of group.hits) {
            if (extra-- <= 0) break;
            if (old !== hit) cutSurdoHit(old, start, 0.008);
        }
    }
    return { ctx, hit, start };
}

// Registra o fim da voz: quando a mais longa da batida termina, o bus é desconectado e a batida sai do conjunto
function endSurdoVoice(group, hit, source, nodes, stopAt) {
    hit.sources.push(source);
    if (stopAt >= hit.end) { hit.end = stopAt; hit.last = source; }
    source.onended = () => {
        nodes.forEach(node => { try { node.disconnect(); } catch (e) { } });
        if (hit.last === source) {
            try { hit.bus.disconnect(); } catch (e) { }
            group.hits.delete(hit);
        }
    };
}

// Seno com envelope: sobe em 1 ms, cai exponencialmente até `sustain` (fração) em `body` s e termina em `fade` s
function addSurdoSine(group, { ctx, hit, start }, { freq, level, body, sustain, fade }) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.001);
    gain.gain.exponentialRampToValueAtTime(level * sustain, start + 0.001 + body);
    gain.gain.linearRampToValueAtTime(0, start + 0.001 + body + fade);

    osc.connect(gain);
    gain.connect(hit.bus);

    const stopAt = start + 0.001 + body + fade + 0.02;
    osc.start(start);
    osc.stop(stopAt);
    endSurdoVoice(group, hit, osc, [osc, gain], stopAt);
}

// Seno com queda rápida de pitch e de volume (soco de sub-grave, ou o som provisório do aro)
function addSurdoPunch(group, { ctx, hit, start }, { freq, glide, pitchDecay, decay, level, type = "sine" }) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * glide, start);
    osc.frequency.exponentialRampToValueAtTime(freq, start + pitchDecay);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);

    osc.connect(gain);
    gain.connect(hit.bus);

    const stopAt = start + decay + 0.02;
    osc.start(start);
    osc.stop(stopAt);
    endSurdoVoice(group, hit, osc, [osc, gain], stopAt);
}

// Ruído passa-baixa curtíssimo (ataque escuro da mão/baqueta)
function addSurdoNoise(group, { ctx, hit, start }, { cutoff, decay, level }) {
    const source = ctx.createBufferSource();
    source.buffer = surdoNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(hit.bus);

    const stopAt = start + decay + 0.01;
    source.start(start);
    source.stop(stopAt);
    endSurdoVoice(group, hit, source, [source, filter, gain], stopAt);
}

// Corta (fade curto) as batidas que já começaram antes de `time`: a mão encostando na pele
// (`all` inclui as batidas agendadas para depois, usado no pause/stop)
// Fundamental, parciais, ruído de ataque e punch de uma batida aberta/abafada. Serve à síntese ao vivo e à
// pré-renderização (`hit` vem de startSurdoHit, ou monta-se um igual num OfflineAudioContext).
function buildSurdoVoices(group, hit, cfg, open) {
    const style = open ? cfg.aberto : cfg.fechado;
    const voices = [{ freq: cfg.f0, db: 0 }, ...cfg.partials].map(v => ({ ...v, freq: v.freq * SURDO_PITCH_SCALE }));

    // O envelope cai em dB/s (os parciais agudos caem mais rápido) e termina num fade
    const body = style.length - style.fade;
    voices.forEach((voice, i) => {
        const dropDb = (style.dbPerSec + (i === 0 ? 0 : cfg.partialExtraDbPerSec)) * body;
        addSurdoSine(group, hit, {
            freq: voice.freq, level: style.velocity * Math.pow(10, voice.db / 20),
            body, sustain: Math.pow(10, -dropDb / 20), fade: style.fade
        });
    });

    addSurdoNoise(group, hit, { cutoff: cfg.thump.cutoff, decay: cfg.thump.decay, level: cfg.thump.level });

    // Punch de sub-grave (seno com queda rápida de pitch, como um bumbo); o abafado leva 60% dele
    addSurdoPunch(group, hit, { ...cfg.punch, freq: cfg.punch.freq * SURDO_PITCH_SCALE, level: cfg.punch.level * (open ? 1 : 0.6) });
}

// Renderiza uma vez cada batida (aberto e abafado) com a mesma cadeia do surdo ao vivo (pré-ganho -> tanh -> trim) e
// depois toca como amostra. Cada batida ao vivo criava ~15 nós de áudio; com 8+ instrumentos e andamento alto, criar e
// remover nós sem parar travava o áudio do navegador. Como amostra são 2 nós por batida.
const USE_SURDO_PRERENDER = true;

async function bakeSurdoStrokes(group) {
    const cfg = group.marcacao;
    const rate = Tone.getContext().sampleRate;
    const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) {
        const x = (i / (curve.length - 1)) * 2 - 1;
        curve[i] = Math.tanh(2.5 * x) / Math.tanh(2.5);
    }

    for (const [stroke, open] of [["pele-aberto", true], ["abafado", false]]) {
        const style = open ? cfg.aberto : cfg.fechado;
        const off = new OfflineAudioContext(1, Math.ceil(rate * (style.length + 0.1)), rate);
        const trim = off.createGain();
        trim.gain.value = Math.pow(10, cfg.trimDb / 20);
        trim.connect(off.destination);
        const shaper = off.createWaveShaper();
        shaper.curve = curve;
        shaper.connect(trim);
        const pre = off.createGain();
        pre.gain.value = 0.5;
        pre.connect(shaper);
        const bus = off.createGain();
        bus.connect(pre);

        const hit = { ctx: off, hit: { bus, start: 0, end: 0, last: null, sources: [] }, start: 0 };
        buildSurdoVoices({ hits: new Set() }, hit, cfg, open);
        const buffer = await off.startRendering();
        group.baked[stroke] = buffer;
    }
}

function cutSurdoHit(hit, time, tau) {
    try { hit.bus.gain.setTargetAtTime(0, time, tau); } catch (e) { }
    // Depois do fade a batida está muda: para as fontes para não ficarem tocando silêncio até o fim natural
    // (com andamento alto isso somava centenas de nós vivos e o áudio do navegador não acompanhava)
    const ctx = Tone.getContext();
    if (isOfflineContext(ctx.rawContext)) {
        // Exportação: o stop é agendado no relógio do áudio (um setTimeout mataria batidas que ainda vão tocar)
        hit.sources.forEach(source => { try { source.stop(time + tau * 8); } catch (e) { } });
        return;
    }
    const delayMs = Math.max(0, (time + tau * 8 - ctx.currentTime) * 1000);
    setTimeout(() => hit.sources.forEach(source => { try { source.stop(); } catch (e) { } }), delayMs);
}

function cutSurdoHits(group, time, tau = 0.01, all = false) {
    group.hits.forEach(hit => {
        if (all || hit.start < time) cutSurdoHit(hit, time, tau);
    });
}

// Cadeia master: bus (compensação da soma) -> Limiter -> ganho 0,5x -> limitador suave -> saída. O Limiter do Tone deixa
// passar picos acima de 0 dBFS (clipping no destino); o limitador suave arredonda o sinal a partir de 0,85 e nunca passa
// de 1, mesmo com vários instrumentos juntos (abaixo de 0,85 é transparente; entrada 0,5x -> curva -> o mapa dobra de volta).
// Serve ao áudio ao vivo e à exportação (que roda num contexto offline), para os dois soarem iguais.
function buildMasterChain() {
    const softClip = new Tone.WaveShaper((u) => {
        const x = Math.abs(u * 2);
        const y = x <= 0.85 ? x : 0.85 + 0.15 * Math.tanh((x - 0.85) / 0.15);
        return Math.sign(u) * y;
    }, 4096);
    softClip.oversample = "2x";
    softClip.toDestination();
    const softClipGain = new Tone.Gain(0.5).connect(softClip);
    const limiter = new Tone.Limiter(-3).connect(softClipGain);
    // Bus mestre antes do limitador: a soma de vários instrumentos tocando juntos passava de 0 dB
    const bus = new Tone.Volume(0).connect(limiter);
    return { softClip, softClipGain, limiter, bus };
}

// Folga (dB) antes dos limitadores na exportação offline
const OFFLINE_HEADROOM_DB = 12;

export const audioEngine = {
    isPlaying: false,
    isPaused: false,
    hasSeekPosition: false, // playhead posicionado manualmente enquanto parado
    runId: 0, // identifica cada execução; eventos agendados por uma execução antiga não afetam a nova
    isInitialized: false,
    metronomeEnabled: false,
    metronomeVolume: 100,
    loopEventId: null,

    masterLimiter: null,
    masterSoftClip: null,
    masterSoftClipGain: null,
    masterBus: null,
    channels: {},
    synths: {},
    metronomeSynth: null,

    init() {
        if (this.isInitialized) return;

        // Limiter Master para evitar estouro de áudio em rajadas rápidas
        // Último estágio: limitador suave. O Limiter do Tone deixa passar picos acima de 0 dBFS (clipping no
        // destino); aqui o sinal é arredondado suavemente a partir de 0,85 e nunca passa de 1, mesmo com vários
        // instrumentos juntos. Abaixo de 0,85 é transparente. (entrada 0,5× -> curva -> o mapa dobra o valor de volta)
        const chain = buildMasterChain();
        this.masterSoftClip = chain.softClip;
        this.masterSoftClipGain = chain.softClipGain;
        this.masterLimiter = chain.limiter;
        this.masterBus = chain.bus;

        scoreState.instruments.forEach(inst => {
            this.initInstrumentChannel(inst);
        });

        // Sintetizador do Metrônomo
        this.metronomeSynth = new Tone.MembraneSynth({
            pitchDecay: 0.005,
            octaves: 2,
            oscillator: { type: "sine" },
            envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.05 }
        }).connect(this.masterLimiter);

        Tone.Transport.bpm.value = scoreState.bpm;
        this.updateMasterGain();
        this.isInitialized = true;
    },

    // ---- Exportação (renderização offline) ----
    offlineChannels: {},

    // Carrega (e espera) os .wav de todos os instrumentos do arranjo. Sem isso, exportar sem ter tocado antes (ou logo
    // depois de abrir) usava os sintetizadores de reserva, porque as amostras ainda não tinham chegado.
    // Começa a baixar os .wav dos instrumentos (sem esperar). Roda ao abrir a página, antes de qualquer clique, para o
    // primeiro toque ouvido já ser a gravação e não o sintetizador de reserva.
    preloadSamples(instruments = scoreState.instruments) {
        instruments.forEach(inst => {
            const baseType = inst.id.split("_")[0];
            loadInstrumentSamples(baseType);
            const marcacao = SURDO_MARCACAO[baseType];
            if (marcacao?.amostras) loadSurdoSamples(marcacao.amostras);
        });
    },

    async ensureSamplesLoaded(instruments) {
        this.preloadSamples(instruments);
        await Tone.loaded();
    },

    // Espera as amostras (no máximo `timeout` ms, para nunca travar o som numa rede ruim; passado o prazo toca o de reserva)
    async waitForSamples(instruments, timeout = 3000) {
        try {
            await Promise.race([this.ensureSamplesLoaded(instruments), new Promise(resolve => setTimeout(resolve, timeout))]);
        } catch (e) { /* amostra que falhou ao baixar: segue com o sintetizador de reserva */ }
    },

    // Monta, dentro do Tone.Offline, a mesma mixagem do app ao vivo: um canal por instrumento (volume do instrumento) ->
    // bus mestre (compensação pela quantidade de instrumentos) -> limitador -> limitador suave
    prepareOfflineMix(instruments) {
        const chain = buildMasterChain();
        const audible = instruments.length;
        // Folga de 12 dB: na exportação os limitadores não devem saturar (soaria "estourado" com muitos instrumentos juntos);
        // o export.js normaliza o pico do arquivo depois de renderizado
        chain.bus.volume.value = -OFFLINE_HEADROOM_DB - 5 * Math.log10(Math.max(1, audible));
        this.offlineChannels = {};
        instruments.forEach(inst => {
            this.offlineChannels[inst.id] = new Tone.Volume(this.calculateDb(inst.volume, inst.id)).connect(chain.bus);
        });
        return chain;
    },

    // Compensa a soma dos instrumentos audíveis (≈ -5 dB por década de instrumentos: 7 => -4 dB; 1 => 0 dB)
    updateMasterGain() {
        if (!this.masterBus) return;
        const audible = scoreState.instruments.filter(i => !isInstrumentHidden(i) && i.volume > 0).length;
        this.masterBus.volume.rampTo(-5 * Math.log10(Math.max(1, audible)), 0.05);
    },

    // Descarta todo o grafo de áudio e o estado do Transport. Depois do reset, o próximo init()/start()
    // reconstrói tudo do zero (idêntico à primeira reprodução após carregar a página).
    reset() {
        this.runId++;
        try {
            Tone.Transport.stop();
            Tone.Transport.cancel(0);
            Tone.Transport.ticks = 0;
            Tone.Transport.loop = false;
        } catch (e) { }

        const dispose = (node) => { try { node?.dispose?.(); } catch (e) { } };
        Object.values(this.synths).forEach(group => group && Object.values(group).forEach(dispose));
        Object.values(this.channels).forEach(dispose);
        dispose(this.metronomeSynth);
        dispose(this.masterBus);
        dispose(this.masterLimiter);
        dispose(this.masterSoftClipGain);
        dispose(this.masterSoftClip);

        this.synths = {};
        this.channels = {};
        this.metronomeSynth = null;
        this.masterBus = null;
        this.masterLimiter = null;
        this.masterSoftClipGain = null;
        this.masterSoftClip = null;
        this.isInitialized = false;
        this.isPlaying = false;
        this.isPaused = false;
        this.hasSeekPosition = false;
    },

    toggleMetronome() {
        this.metronomeEnabled = !this.metronomeEnabled;
        const btnMetronome = document.getElementById("btn-metronome");
        const toggleInput = document.getElementById("popover-metronome-toggle");

        if (btnMetronome) btnMetronome.classList.toggle("active", this.metronomeEnabled);
        if (toggleInput) toggleInput.checked = this.metronomeEnabled;

        return this.metronomeEnabled;
    },

    setMetronomeVolume(vol) {
        this.metronomeVolume = Math.min(Math.max(vol, 0), 100);
    },

    triggerMetronomeClick(isAccent, time) {
        if (!this.metronomeEnabled || !this.metronomeSynth || this.metronomeVolume <= 0) return;

        const pitch = isAccent ? "C5" : "C4";
        const volFactor = this.metronomeVolume / 100;
        const velocity = (isAccent ? 1.0 : 0.6) * volFactor;

        this.metronomeSynth.triggerAttackRelease(pitch, "32n", time, velocity);
    },

    calculateDb(volume, instId = "") {
        if (volume <= 0) return -Infinity;
        if (instId.startsWith("surdo")) {
            const { at50, at100 } = SURDO_VOLUME_DB;
            return volume <= 50 ? at50 + (volume - 50) * 0.48 : at50 + ((volume - 50) / 50) * (at100 - at50);
        }
        return ((volume - 50) / 50) * 24 - 4.5;
    },

    initInstrumentChannel(inst) {
        const destination = this.masterBus || this.masterLimiter || Tone.getDestination();

        if (!this.channels[inst.id]) {
            this.channels[inst.id] = new Tone.Volume(this.calculateDb(inst.volume, inst.id)).connect(destination);
        } else {
            this.setInstrumentVolume(inst.id, inst.volume);
        }

        if (!this.synths[inst.id]) {
            // Uma falha de síntese em um instrumento não pode derrubar o áudio dos outros
            try {
                this.synths[inst.id] = this.createSynthsForInstrument(inst.id);
            } catch (err) {
                console.warn(`[EasyGroove] Falha ao criar sintetizadores de ${inst.name || inst.id}:`, err);
                this.synths[inst.id] = {};
            }
        }
    },

    setInstrumentVolume(instId, volume) {
        if (this.channels[instId]) {
            const db = this.calculateDb(volume, instId);
            this.channels[instId].volume.rampTo(db, 0.03);
        }
    },

    createSynthsForInstrument(instId, isOffline = false) {
        const baseType = instId.split("_")[0];
        const destination = this.masterLimiter || Tone.getDestination();
        const channel = isOffline ? (this.offlineChannels[instId] || Tone.getDestination()) : (this.channels[instId] || onlineDestination);
        
        const marcacao = SURDO_MARCACAO[baseType];
        if (marcacao) {
            // Cadeia: batidas (nós nativos por toque) -> saturação suave -> trim -> canal. O trim sobe o nível
            // sem depender do volume do canal; a saturação (tanh) arredonda o ataque sem passar de 1.
            const trim = new Tone.Volume(marcacao.trimDb).connect(channel);
            const shaper = new Tone.WaveShaper((x) => Math.tanh(2.5 * x) / Math.tanh(2.5), 2048).connect(trim);
            const preGain = new Tone.Gain(0.5).connect(shaper);
            const group = { trim, shaper, preGain, marcacao, params: marcacao, hits: new Set(), baked: {} };

            // Aro e corpo (Surdo 3): amostras .wav carregadas uma vez
            if (marcacao.amostras) loadSurdoSamples(marcacao.amostras);

            // Pause/stop: silencia as batidas que ainda soam
            group.stopHits = () => cutSurdoHits(group, Tone.getContext().currentTime, 0.01, true);

            // Pré-renderiza aberto e abafado em segundo plano; até ficarem prontos (alguns ms) o surdo sintetiza ao vivo
            if (USE_SURDO_PRERENDER && !isOffline && typeof OfflineAudioContext !== "undefined") {
                bakeSurdoStrokes(group).catch(err => console.warn("[EasyGroove] Pré-render do surdo falhou:", err));
            }

            return group;
        }

        if (baseType === "caixa") {
            loadInstrumentSamples("caixa");
            const rimshotConfig = {
                frequency: 320, envelope: { attack: 0.001, decay: 0.05, release: 0.04 },
                harmonicity: 4.1, modulationIndex: 28, resonance: 2500, octaves: 1.2
            };
            const aroConfig = {
                pitchDecay: 0.01, octaves: 2, oscillator: { type: "square" },
                envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.03 }
            };

            return {
                pele: new Tone.MembraneSynth({
                    pitchDecay: 0.02, octaves: 2.5, oscillator: { type: "triangle" },
                    envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.04 }
                }).connect(channel),
                esteira: new Tone.NoiseSynth({
                    noise: { type: "white" },
                    envelope: { attack: 0.001, decay: 0.06, sustain: 0 }
                }).connect(channel),
                aro: new Tone.MembraneSynth(aroConfig).connect(channel),
                rimshot: new Tone.MetalSynth(rimshotConfig).connect(channel)
            };
        }

        if (baseType === "repique") {
            loadInstrumentSamples("repique");
            const rimshotConfig = {
                frequency: 320, envelope: { attack: 0.001, decay: 0.05, release: 0.04 },
                harmonicity: 4.1, modulationIndex: 28, resonance: 2500, octaves: 1.2
            };
            const aroConfig = {
                pitchDecay: 0.01, octaves: 2, oscillator: { type: "square" },
                envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.03 }
            };

            return {
                main: new Tone.MembraneSynth({
                    pitchDecay: 0.02, octaves: 3, oscillator: { type: "sine" },
                    envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.04 }
                }).connect(channel),
                aro: new Tone.MembraneSynth(aroConfig).connect(channel),
                rimshot: new Tone.MetalSynth(rimshotConfig).connect(channel)
            };
        }

        if (baseType === "chocalho") {
            loadInstrumentSamples("chocalho");
            const chocalhoFilter = new Tone.Filter(3500, "highpass").connect(channel);
            return {
                filter: chocalhoFilter,
                noise: new Tone.NoiseSynth({
                    noise: { type: "pink" },
                    envelope: { attack: 0.003, decay: 0.03, sustain: 0 }
                }).connect(chocalhoFilter)
            };
        }

        if (baseType === "tamborim") {
            loadInstrumentSamples("tamborim");
            return {
                main: new Tone.MembraneSynth({
                    pitchDecay: 0.02, octaves: 2.5, oscillator: { type: "triangle" },
                    envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.03 }
                }).connect(channel)
            };
        }

        if (baseType === "agogo") {
            loadInstrumentSamples("agogo");
            return {
                main: new Tone.FMSynth({
                    harmonicity: 5.07, modulationIndex: 6,
                    oscillator: { type: "sine" },
                    envelope: { attack: 0.001, decay: 0.18, sustain: 0, release: 0.1 },
                    modulation: { type: "square" },
                    modulationEnvelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.1 }
                }).connect(channel)
            };
        }

        if (baseType === "xequere") {
            loadInstrumentSamples("xequere");
            const xequereFilter = new Tone.Filter(2000, "highpass").connect(channel);
            return {
                filter: xequereFilter,
                baixo: new Tone.NoiseSynth({
                    noise: { type: "white" },
                    envelope: { attack: 0.003, decay: 0.1, sustain: 0 }
                }).connect(xequereFilter),
                cima: new Tone.NoiseSynth({
                    noise: { type: "white" },
                    envelope: { attack: 0.002, decay: 0.04, sustain: 0 }
                }).connect(xequereFilter)
            };
        }

        if (baseType === "triangulo") {
            loadInstrumentSamples("triangulo");
            // FMSynth leve e inarmônico: o MetalSynth (6 osciladores + filtros, ×3) derrubava o áudio do Chrome
            const trianguloSynth = (decay, release) => new Tone.FMSynth({
                harmonicity: 3.7, modulationIndex: 8,
                oscillator: { type: "sine" },
                envelope: { attack: 0.001, decay, sustain: 0, release },
                modulation: { type: "sine" },
                modulationEnvelope: { attack: 0.001, decay, sustain: 0, release }
            }).connect(channel);
            return {
                fechado: trianguloSynth(0.03, 0.02),
                curto: trianguloSynth(0.15, 0.1),
                longo: trianguloSynth(0.6, 0.4)
            };
        }

        if (baseType === "timbal") {
            loadInstrumentSamples("timbal");
            return {
                main: new Tone.MembraneSynth({
                    pitchDecay: 0.03, octaves: 2.5, oscillator: { type: "sine" },
                    envelope: { attack: 0.001, decay: 0.25, sustain: 0, release: 0.08 }
                }).connect(channel),
                slap: new Tone.MembraneSynth({
                    pitchDecay: 0.008, octaves: 2, oscillator: { type: "square" },
                    envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.04 }
                }).connect(channel)
            };
        }

        return {};
    },

    // O Tone lança "Start time must be strictly greater than previous start time" se uma mesma fonte for
    // reiniciada no mesmo instante (ou em instante já passado, que ele corrige para o relógio atual).
    // Garante tempos estritamente crescentes por sintetizador, mesmo quando um disparo chega atrasado.
    startTime(synth, time) {
        this._lastStart = this._lastStart || new WeakMap();
        // Folga de 15 ms sobre o relógio: o currentTime avança durante o próprio callback e o Tone
        // "corrige" tempos já passados para o relógio atual, o que igualaria disparos seguidos.
        let t = Math.max(time, Tone.context.currentTime + 0.015);
        const last = this._lastStart.get(synth);
        // O Tone compara com tolerância (~1e-6): diferenças de ponto flutuante (1.956 × 1.9560000000000002)
        // contam como "mesmo instante" e lançam o erro, então o passo mínimo precisa ser folgado (2 ms)
        if (last !== undefined && t < last + 0.002) t = last + 0.002;
        this._lastStart.set(synth, t);
        return t;
    },

    // Surdos 1ª/2ª/3ª: fundamental + parciais fixos, queda em dB/s; o abafado tem o mesmo timbre com queda rápida.
    // Cada batida cria seus próprios nós (ver startSurdoHit), então não há sintetizador para reiniciar.
    // Toca a batida pré-renderizada (aberto/abafado) com o mesmo choke da síntese ao vivo; false se ainda não está pronta
    playBakedSurdo(synths, stroke, time) {
        const buffer = synths.baked?.[stroke];
        if (!buffer) return false;

        // A saturação já está embutida na amostra: a batida entra direto no trim
        const hit = startSurdoHit(synths, time, synths.trim);
        cutSurdoHits(synths, hit.start, 0.012);

        const source = hit.ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(hit.hit.bus);
        source.start(hit.start);
        endSurdoVoice(synths, hit.hit, source, [source], hit.start + buffer.duration);
        return true;
    },

    triggerSurdoStroke(synths, stroke, time) {
        const cfg = synths.marcacao;

        // A mão na pele: interrompe a reverberação do aberto e faz uma nota baixa e curta
        if (stroke === "mao" && cfg.mao) {
            const hit = startSurdoHit(synths, time);
            cutSurdoHits(synths, hit.start);
            const body = cfg.mao.length - cfg.mao.fade;
            addSurdoSine(synths, hit, { freq: cfg.mao.freq, level: cfg.mao.velocity, body, sustain: 0.05, fade: cfg.mao.fade });
            addSurdoNoise(synths, hit, { cutoff: cfg.thump.cutoff, decay: cfg.thump.decay, level: cfg.mao.thumpLevel });
            return;
        }

        // Aro e corpo: amostra gravada, ou um som provisório simples
        if ((stroke === "aro" || stroke === "corpo") && cfg.amostras) {
            const { file, gain } = cfg.amostras[stroke];
            if (playSurdoSample(file, synths.trim, time, gain)) return;
            const hit = startSurdoHit(synths, time);
            if (stroke === "aro") {
                addSurdoPunch(synths, hit, { freq: 1200, glide: 1, pitchDecay: 0.01, decay: 0.08, level: 0.25, type: "triangle" });
            } else {
                addSurdoNoise(synths, hit, { cutoff: 500, decay: 0.05, level: 0.4 });
            }
            return;
        }

        const open = stroke === "pele-aberto";
        if (!open && stroke !== "abafado") return;

        // Batida pré-renderizada (2 nós em vez de ~15 por batida); sem ela ainda, sintetiza ao vivo
        if (this.playBakedSurdo(synths, stroke, time)) return;

        const hit = startSurdoHit(synths, time);

        // Cada surdo é uma pele só: uma nova batida corta o que ainda ressoa da anterior (aberto ou abafado). Sem isso
        // as batidas se somam (toques repetidos estouram) e o áudio pesa.
        cutSurdoHits(synths, hit.start, 0.012);
        buildSurdoVoices(synths, hit, cfg, open);
    },

    // Toca o .wav do toque; false se desligado, sem amostra para o toque ou ainda não carregada (usa o sintetizado)
    playInstrumentSample(baseType, stroke, destination, time) {
        const cfg = INSTRUMENT_SAMPLES[baseType];
        const amostra = cfg?.enabled && cfg.strokes[stroke];
        return !!amostra && !!destination && playSample(amostra.file, destination, time, amostra.gain);
    },

    triggerStroke(inst, stroke, time) {
        if (!stroke || inst.volume <= 0) return;

        const execTime = time || Tone.now();
        const instSynths = this.synths[inst.id];
        if (!instSynths) return;

        const baseType = inst.id.split("_")[0];

        if (instSynths.params) {
            this.triggerSurdoStroke(instSynths, stroke, execTime);
        } else if (baseType === "caixa") {
            if (this.playInstrumentSample("caixa", stroke, this.channels[inst.id], execTime)) return;
            if (stroke === "pele-aberto") {
                instSynths.pele.triggerAttackRelease("F2", "32n", this.startTime(instSynths.pele, execTime), 0.85);
                instSynths.esteira.triggerAttackRelease("32n", this.startTime(instSynths.esteira, execTime), 0.55);
            } else if (stroke === "fantasma") {
                instSynths.pele.triggerAttackRelease("E2", "32n", this.startTime(instSynths.pele, execTime), 0.25);
                instSynths.esteira.triggerAttackRelease("32n", this.startTime(instSynths.esteira, execTime), 0.12);
            } else if (stroke === "aro") {
                instSynths.aro.triggerAttackRelease("A4", "32n", this.startTime(instSynths.aro, execTime), 0.55);
            } else if (stroke === "rimshot" || stroke === "rimshot-forte") {
                instSynths.pele.triggerAttackRelease("A2", "32n", this.startTime(instSynths.pele, execTime), 0.95);
                instSynths.rimshot.triggerAttackRelease(RIMSHOT_NOTE, "32n", this.startTime(instSynths.rimshot, execTime), 0.8);
            } else if (stroke === "rimshot-fraco") {
                instSynths.pele.triggerAttackRelease("A2", "32n", this.startTime(instSynths.pele, execTime), 0.6);
                instSynths.rimshot.triggerAttackRelease(RIMSHOT_NOTE, "32n", this.startTime(instSynths.rimshot, execTime), 0.45);
            } else if (stroke === "rufo") {
                for (let r = 0; r < 3; r++) {
                    const subTime = Tone.Time(execTime).toSeconds() + (r * 0.02);
                    instSynths.esteira.triggerAttackRelease("32n", this.startTime(instSynths.esteira, subTime), 0.35 - (r * 0.07));
                }
            }
        } else if (baseType === "repique") {
            if (this.playInstrumentSample("repique", stroke, this.channels[inst.id], execTime)) return;
            if (stroke === "pele-aberto") {
                instSynths.main.triggerAttackRelease("D3", "32n", this.startTime(instSynths.main, execTime), 0.9);
            } else if (stroke === "rimshot") {
                instSynths.main.triggerAttackRelease("F3", "32n", this.startTime(instSynths.main, execTime), 0.95);
                instSynths.rimshot.triggerAttackRelease(RIMSHOT_NOTE, "32n", this.startTime(instSynths.rimshot, execTime), 0.65);
            } else if (stroke === "aro") {
                instSynths.aro.triggerAttackRelease("B4", "32n", this.startTime(instSynths.aro, execTime), 0.6);
            } else if (stroke === "slap") {
                instSynths.main.triggerAttackRelease("G3", "32n", this.startTime(instSynths.main, execTime), 0.95);
                instSynths.aro.triggerAttackRelease("D5", "32n", this.startTime(instSynths.aro, execTime), 0.45);
            } else if (stroke === "borda") {
                instSynths.main.triggerAttackRelease("E3", "32n", this.startTime(instSynths.main, execTime), 0.6);
                instSynths.aro.triggerAttackRelease("G4", "32n", this.startTime(instSynths.aro, execTime), 0.25);
            } else if (stroke === "corpo") {
                instSynths.main.triggerAttackRelease("A2", "32n", this.startTime(instSynths.main, execTime), 0.35);
            } else if (stroke === "rufo") {
                for (let r = 0; r < 3; r++) {
                    const subTime = Tone.Time(execTime).toSeconds() + (r * 0.02);
                    instSynths.main.triggerAttackRelease("D3", "32n", this.startTime(instSynths.main, subTime), 0.45);
                }
            }
        } else if (baseType === "chocalho") {
            if (this.playInstrumentSample("chocalho", stroke, this.channels[inst.id], execTime)) return;
            const acentuado = stroke.endsWith("-acentuado");
            if (instSynths.filter) instSynths.filter.frequency.setValueAtTime(acentuado ? 4200 : 3200, execTime);
            instSynths.noise.triggerAttackRelease("32n", this.startTime(instSynths.noise, execTime), acentuado ? 0.8 : 0.45);
        } else if (baseType === "tamborim") {
            if (this.playInstrumentSample("tamborim", stroke, this.channels[inst.id], execTime)) return;
            if (stroke === "tamborim-chapado") {
                instSynths.main.triggerAttackRelease("A3", "32n", this.startTime(instSynths.main, execTime), 0.9);
            } else if (stroke === "tamborim-ponta") {
                instSynths.main.triggerAttackRelease("F#3", "32n", this.startTime(instSynths.main, execTime), 0.7);
            } else if (stroke === "abafado") {
                instSynths.main.triggerAttackRelease("A3", "32n", this.startTime(instSynths.main, execTime), 0.35);
            } else if (stroke === "aro") {
                instSynths.main.triggerAttackRelease("E4", "32n", this.startTime(instSynths.main, execTime), 0.55);
            } else if (stroke === "volta") {
                instSynths.main.triggerAttackRelease("G#3", "32n", this.startTime(instSynths.main, execTime), 0.65);
            }
        } else if (baseType === "agogo") {
            if (this.playInstrumentSample("agogo", stroke, this.channels[inst.id], execTime)) return;
            const agogoNotes = { "agogo-1": "D5", "agogo-2": "G5", "agogo-3": "A5", "agogo-4": "D6" };
            if (agogoNotes[stroke]) {
                instSynths.main.triggerAttackRelease(agogoNotes[stroke], "32n", this.startTime(instSynths.main, execTime), 0.7);
            }
        } else if (baseType === "xequere") {
            if (this.playInstrumentSample("xequere", stroke, this.channels[inst.id], execTime)) return;
            if (stroke === "xequere-baixo") {
                if (instSynths.filter) instSynths.filter.frequency.setValueAtTime(1500, execTime);
                instSynths.baixo.triggerAttackRelease("16n", this.startTime(instSynths.baixo, execTime), 0.7);
            } else if (stroke === "xequere-cima") {
                if (instSynths.filter) instSynths.filter.frequency.setValueAtTime(3500, execTime);
                instSynths.cima.triggerAttackRelease("32n", this.startTime(instSynths.cima, execTime), 0.55);
            }
        } else if (baseType === "triangulo") {
            if (this.playInstrumentSample("triangulo", stroke, this.channels[inst.id], execTime)) return;
            if (stroke === "triangulo-fechado") {
                instSynths.fechado.triggerAttackRelease("E7", "32n", this.startTime(instSynths.fechado, execTime), 0.5);
            } else if (stroke === "triangulo-aberto-curto") {
                instSynths.curto.triggerAttackRelease("E7", "16n", this.startTime(instSynths.curto, execTime), 0.55);
            } else if (stroke === "triangulo-aberto-longo") {
                instSynths.longo.triggerAttackRelease("E7", "8n", this.startTime(instSynths.longo, execTime), 0.55);
            }
        } else if (baseType === "timbal") {
            if (this.playInstrumentSample("timbal", stroke, this.channels[inst.id], execTime)) return;
            if (stroke === "timbal-open") {
                instSynths.main.triggerAttackRelease("A3", "32n", this.startTime(instSynths.main, execTime), 0.85);
            } else if (stroke === "timbal-bass") {
                instSynths.main.triggerAttackRelease("D2", "32n", this.startTime(instSynths.main, execTime), 0.9);
            } else if (stroke === "timbal-fantasma") {
                instSynths.main.triggerAttackRelease("A3", "32n", this.startTime(instSynths.main, execTime), 0.2);
            } else if (stroke === "timbal-slap") {
                instSynths.slap.triggerAttackRelease("E4", "32n", this.startTime(instSynths.slap, execTime), 0.7);
                instSynths.main.triggerAttackRelease("A3", "32n", this.startTime(instSynths.main, execTime), 0.4);
            }
        }
    },

    triggerOfflineStroke(inst, stroke, time) {
        if (!this.isInitialized) this.init();
        this.triggerStroke(inst, stroke, time);
    },

    async previewStroke(instId, strokeType) {
        if (this.isPlaying || !strokeType || scoreState.strokeFeedback === false) return;
        if (!this.isInitialized) this.init();
        await Tone.start();

        const inst = scoreState.instruments.find(i => i.id === instId);
        if (!inst) return;
        await this.waitForSamples([inst]);

        // Instrumento mudo: o preview soa no volume padrão (50), o mesmo de um instrumento recém-criado
        const effectiveInst = inst.volume > 0 ? inst : { ...inst, volume: 50 };
        if (inst.volume <= 0) this.initInstrumentChannel(effectiveInst);

        this.triggerStroke(effectiveInst, strokeType, Tone.now());
    },

    // Ordem em que os compassos tocam (com ritornelos expandidos). Com loop ativo, só valem os ritornelos que cabem
    // inteiros dentro do trecho: um loop num compasso de dentro de um ritornelo repete esse compasso, e não os vizinhos
    // (antes o trecho "vazava" para o compasso ao lado). `ignoreLoop` dá a sequência completa (ex.: exportação).
    getPlaybackSequence(ignoreLoop = false) {
        const sequence = [];
        let m = 0;
        let repeats = (scoreState.repeats || []).slice().sort((a, b) => a.start - b.start);

        if (!ignoreLoop && this.isLoopActive()) {
            const { startMeasure, endMeasure } = scoreState.loopState;
            repeats = repeats.filter(r => r.start >= startMeasure && r.end <= endMeasure - 1);
        }

        while (m < scoreState.measuresCount) {
            const repeat = repeats.find(r => r.start === m);

            if (repeat && repeat.end >= repeat.start && repeat.end < scoreState.measuresCount) {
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
    },

    // Loop "armado" (ativo, mas ainda sem intervalo escolhido) não repete nada
    isLoopActive() {
        return scoreState.loopState.active && !scoreState.loopState.empty;
    },

    getLoopTickLimits() {
        const ppq = Tone.Transport.PPQ;
        let startTicks = 0;
        let endTicks = 0;

        const sequence = this.getPlaybackSequence();

        for (let i = 0; i < sequence.length; i++) {
            const mIdx = sequence[i];
            const sig = scoreState.measuresConfig?.[mIdx]?.timeSignature || scoreState.timeSignature || "4/4";
            const cfg = TIME_SIGNATURES[sig] || TIME_SIGNATURES["4/4"];
            const measureTicks = cfg.beats * ppq;

            if (mIdx < scoreState.loopState.startMeasure) startTicks += measureTicks;
            if (mIdx < scoreState.loopState.endMeasure) endTicks += measureTicks;
        }

        // Modo livre: soma o deslocamento (em subdivisões) dentro do compasso inicial/final
        const unitTicks = (m) => {
            const sig = scoreState.measuresConfig?.[m]?.timeSignature || scoreState.timeSignature || "4/4";
            const cfg = TIME_SIGNATURES[sig] || TIME_SIGNATURES["4/4"];
            return ppq / cfg.subdivisions;
        };
        const { startMeasure, endMeasure, startUnit = 0, endUnit = 0 } = scoreState.loopState;
        if (sequence.includes(startMeasure)) startTicks += Math.round(startUnit * unitTicks(startMeasure));
        if (sequence.includes(endMeasure)) endTicks += Math.round(endUnit * unitTicks(endMeasure));

        return { startTicks, endTicks };
    },

    updateTransportSettings() {
        if (!this.isInitialized) return;
        Tone.Transport.bpm.value = scoreState.bpm;

        if (this.isLoopActive()) {
            const { startTicks, endTicks } = this.getLoopTickLimits();
            if (endTicks > startTicks) {
                Tone.Transport.loop = true;
                Tone.Transport.loopStart = Tone.Time(startTicks, "i").toSeconds();
                Tone.Transport.loopEnd = Tone.Time(endTicks, "i").toSeconds();
            }
        } else {
            Tone.Transport.loop = false;
        }
    },

    cutAllSound() {
        Object.values(this.synths).forEach(synthGroup => {
            if (!synthGroup) return;
            if (typeof synthGroup.stopHits === "function") synthGroup.stopHits();
            Object.values(synthGroup).forEach(synth => {
                if (!synth) return;
                try {
                    if (typeof synth.releaseAll === 'function') synth.releaseAll();
                    else if (typeof synth.triggerRelease === 'function') synth.triggerRelease(Tone.now());
                } catch (e) { }
            });
        });
    },

    // Assinatura da estrutura (compassos, métricas e repetições): só ela exige reagendar a reprodução.
    // Notas, volumes, instrumentos ocultos etc. são lidos do scoreState no momento em que cada tempo toca.
    getStructureSignature() {
        const sigs = [];
        for (let m = 0; m < scoreState.measuresCount; m++) {
            sigs.push(scoreState.measuresConfig?.[m]?.timeSignature || scoreState.timeSignature || "4/4");
        }
        const repeats = (scoreState.repeats || []).map(r => [r.start, r.end, r.times]);
        // Quantas subdivisões cada tempo usa define em quais ticks os eventos são agendados
        const subdivisions = sigs.map((_, m) => this.getBeatSubdivisionOptions(m).map(opts => opts.join("")).join(","));
        // O trecho do loop também muda a ordem dos compassos (ritornelos) e a posição válida do cursor
        const loop = this.isLoopActive()
            ? [scoreState.loopState.startMeasure, scoreState.loopState.startUnit, scoreState.loopState.endMeasure, scoreState.loopState.endUnit]
            : null;
        return JSON.stringify([scoreState.measuresCount, sigs, repeats, subdivisions, this.isLoopActive(), loop]);
    },

    // Para cada tempo do compasso, a lista de subdivisões distintas usadas pelos instrumentos
    getBeatSubdivisionOptions(mIdx) {
        const sig = scoreState.measuresConfig?.[mIdx]?.timeSignature || scoreState.timeSignature || "4/4";
        const cfg = TIME_SIGNATURES[sig] || TIME_SIGNATURES["4/4"];
        const result = [];
        for (let b = 0; b < cfg.beats; b++) {
            const subs = new Set();
            scoreState.instruments.forEach(inst => {
                const beatObj = inst.pattern?.[mIdx]?.[b];
                if (beatObj?.subdivisions) subs.add(beatObj.subdivisions);
            });
            result.push([...subs].sort((a, c) => a - c));
        }
        return result;
    },

    // Toca uma posição (subdivisão) lendo o estado atual da partitura no instante em que ela soa,
    // o que permite editar durante a reprodução. Cada posição tem seu próprio evento no Transport
    // (nada é agendado para o futuro no áudio), então pausar/parar corta o som imediatamente.
    playSlot(mIdx, b, subdivisions, s, time) {
        scoreState.instruments.forEach(inst => {
            if (isInstrumentHidden(inst)) return;
            const beatObj = inst.pattern?.[mIdx]?.[b];
            if (!beatObj || beatObj.subdivisions !== subdivisions) return;

            const stroke = beatObj.notes[s];
            if (!stroke) return;
            // Instrumentos criados/duplicados durante a reprodução ainda não têm canal de áudio
            if (!this.synths[inst.id]) this.initInstrumentChannel(inst);

            // Um erro em um instrumento não pode calar os outros nem interromper o relógio do Transport
            try {
                this.triggerStroke(inst, stroke, time);
            } catch (err) {
                this.reportStrokeError(inst, stroke, err);
            }
        });
    },

    // Registra cada tipo de erro de síntese só uma vez, para não inundar o console
    reportStrokeError(inst, stroke, err) {
        this._reportedErrors = this._reportedErrors || new Set();
        const key = `${inst.id.split("_")[0]}:${stroke}:${err?.message}`;
        if (this._reportedErrors.has(key)) return;
        this._reportedErrors.add(key);
        console.warn(`[EasyGroove] Falha ao tocar "${stroke}" em ${inst.name || inst.id}:`, err);
    },

    schedulePlaybackSequence() {
        Tone.Transport.cancel(0);

        const sequence = this.getPlaybackSequence();
        const ppq = Tone.Transport.PPQ;
        let accumulatedTicks = 0;

        this.scheduledSequence = [];
        this.scheduleSignature = this.getStructureSignature();
        const runId = this.runId;

        for (let i = 0; i < sequence.length; i++) {
            const mIdx = sequence[i];
            const sig = scoreState.measuresConfig?.[mIdx]?.timeSignature || scoreState.timeSignature || "4/4";
            const cfg = TIME_SIGNATURES[sig] || TIME_SIGNATURES["4/4"];
            const measureTicks = cfg.beats * ppq;

            const subdivisionOptions = this.getBeatSubdivisionOptions(mIdx);

            for (let b = 0; b < cfg.beats; b++) {
                const beatTick = accumulatedTicks + b * ppq;

                Tone.Transport.schedule((time) => {
                    this.triggerMetronomeClick(b === 0, time);
                }, beatTick + "i");

                subdivisionOptions[b].forEach(subdivisions => {
                    for (let slot = 0; slot < subdivisions; slot++) {
                        const slotTick = beatTick + Math.round(slot * ppq / subdivisions);
                        Tone.Transport.schedule((time) => {
                            this.playSlot(mIdx, b, subdivisions, slot, time);
                        }, slotTick + "i");
                    }
                });
            }

            this.scheduledSequence.push({ mIdx, ticks: measureTicks });
            accumulatedTicks += measureTicks;
        }

        if (!this.isLoopActive()) {
            Tone.Transport.schedule((time) => {
                Tone.Draw.schedule(() => {
                    // Se outra execução já começou (troca rápida), este fim não pode parar a nova
                    if (runId !== this.runId) return;
                    this.stop();
                    const btnPlay = document.getElementById("btn-play");
                    const playIconImg = document.getElementById("play-icon-img");
                    if (btnPlay) btnPlay.classList.remove("active");
                    if (playIconImg) playIconImg.src = "assets/icons/play.svg";
                }, time);
            }, accumulatedTicks + "i");
        }
    },

    // Chamado após qualquer alteração na partitura: se a estrutura mudou durante a reprodução (ou pausa),
    // reagenda e mantém o cursor no mesmo compasso/posição em vez de quebrar ou reiniciar
    syncWithScore() {
        if (!this.isInitialized || !(this.isPlaying || this.isPaused)) return;
        if (this.getStructureSignature() === this.scheduleSignature) return;

        const oldSequence = this.scheduledSequence || [];
        let oldIdx = -1;
        let ticksInto = 0;
        let acc = 0;
        const currentTicks = Tone.Transport.ticks;

        for (let i = 0; i < oldSequence.length; i++) {
            if (currentTicks < acc + oldSequence[i].ticks) {
                oldIdx = i;
                ticksInto = currentTicks - acc;
                break;
            }
            acc += oldSequence[i].ticks;
        }
        const oldMeasure = oldIdx >= 0 ? oldSequence[oldIdx].mIdx : 0;

        this.schedulePlaybackSequence();
        this.updateTransportSettings();

        const seq = this.scheduledSequence;
        if (seq.length === 0) return;

        // Prefere a mesma posição na sequência; senão a primeira ocorrência do compasso; senão o mais próximo
        let newIdx = oldIdx >= 0 && seq[oldIdx]?.mIdx === oldMeasure ? oldIdx : seq.findIndex(s => s.mIdx === oldMeasure);
        if (newIdx < 0) newIdx = seq.findIndex(s => s.mIdx >= oldMeasure);
        if (newIdx < 0) newIdx = seq.length - 1;

        let newTicks = seq.slice(0, newIdx).reduce((sum, s) => sum + s.ticks, 0)
            + Math.min(ticksInto, seq[newIdx].ticks - 1);

        if (this.isLoopActive()) {
            const { startTicks, endTicks } = this.getLoopTickLimits();
            if (endTicks > startTicks && (newTicks < startTicks || newTicks >= endTicks)) newTicks = startTicks;
        }

        Tone.Transport.ticks = newTicks;
        if (window.updatePlayheadPosition) window.updatePlayheadPosition();
    },

    // Limites (em ticks) em que o playhead pode ficar: dentro do loop ativo ou do arranjo inteiro
    getSeekLimits() {
        if (this.isLoopActive()) {
            const { startTicks, endTicks } = this.getLoopTickLimits();
            return { min: startTicks, max: Math.max(startTicks, endTicks - 1) };
        }
        const total = this.getPlaybackSequence().length
            ? this.scheduledSequenceTotalTicks()
            : 0;
        return { min: 0, max: Math.max(0, total - 1) };
    },

    scheduledSequenceTotalTicks() {
        const ppq = Tone.Transport.PPQ;
        return this.getPlaybackSequence().reduce((sum, mIdx) => {
            const sig = scoreState.measuresConfig?.[mIdx]?.timeSignature || scoreState.timeSignature || "4/4";
            return sum + (TIME_SIGNATURES[sig] || TIME_SIGNATURES["4/4"]).beats * ppq;
        }, 0);
    },

    // Converte {compasso, subdivisão} em ticks; com repetições, usa a passada mais próxima do cursor
    getTickForPosition(measure, unit) {
        const ppq = Tone.Transport.PPQ;
        const current = Tone.Transport.ticks;
        let acc = 0;
        let best = null;

        this.getPlaybackSequence().forEach(mIdx => {
            const sig = scoreState.measuresConfig?.[mIdx]?.timeSignature || scoreState.timeSignature || "4/4";
            const cfg = TIME_SIGNATURES[sig] || TIME_SIGNATURES["4/4"];
            const measureTicks = cfg.beats * ppq;

            if (mIdx === measure) {
                const distance = current < acc ? acc - current : Math.max(0, current - (acc + measureTicks));
                if (!best || distance < best.distance) {
                    best = { distance, tick: acc + Math.round(unit * ppq / cfg.subdivisions) };
                }
            }
            acc += measureTicks;
        });

        return best ? best.tick : null;
    },

    // Move o cursor de reprodução (tocando, pausado ou parado), respeitando loop e limites do arranjo
    seekToTicks(ticks) {
        const { min, max } = this.getSeekLimits();
        const target = Math.min(Math.max(Math.round(ticks), min), max);

        Tone.Transport.ticks = target;
        if (!this.isPlaying && !this.isPaused) this.hasSeekPosition = true;

        if (window.updatePlayheadPosition) window.updatePlayheadPosition();
    },

    async start() {
        if (!this.isInitialized) this.init();
        if (!this.isPaused) this.runId++; // retomar após pausa continua a mesma execução
        await Tone.start();
        await this.waitForSamples(scoreState.instruments);

        this.updateTransportSettings();
        this.updateMasterGain();

        if (!this.isPaused) {
            this.schedulePlaybackSequence();

            if (this.hasSeekPosition) {
                // Começa de onde o playhead foi posicionado manualmente (dentro dos limites atuais)
                const { min, max } = this.getSeekLimits();
                Tone.Transport.ticks = Math.min(Math.max(Tone.Transport.ticks, min), max);
            } else if (this.isLoopActive()) {
                const { startTicks } = this.getLoopTickLimits();
                Tone.Transport.ticks = startTicks;
            } else {
                Tone.Transport.ticks = 0;
            }
            this.hasSeekPosition = false;
        }

        // Um pequeno adiantamento evita que o primeiro tempo seja agendado "no passado"
        Tone.Transport.start("+0.05");
        this.isPlaying = true;
        this.isPaused = false;

        if (window.startPlayheadAnimation) window.startPlayheadAnimation();
    },

    pause() {
        if (!this.isPlaying) return;

        Tone.Transport.pause();
        this.cutAllSound();

        this.isPlaying = false;
        this.isPaused = true;
        if (window.pausePlayheadAnimation) window.pausePlayheadAnimation();
    },

    stop() {
        this.runId++;
        Tone.Transport.stop();
        this.cutAllSound();

        this.isPlaying = false;
        this.isPaused = false;
        this.hasSeekPosition = false;

        if (this.isLoopActive()) {
            const { startTicks } = this.getLoopTickLimits();
            Tone.Transport.ticks = startTicks;
        } else {
            Tone.Transport.ticks = 0;
        }

        if (window.stopPlayheadAnimation) window.stopPlayheadAnimation();
    }
};

window.audioEngine = audioEngine;