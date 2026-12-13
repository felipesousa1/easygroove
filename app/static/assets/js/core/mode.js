// Modo de uso do editor: "edição" (escreve a partitura) ou "estudo" (só toca e acompanha; a estrutura do arranjo fica travada).
// No computador o usuário alterna pelo botão do cabeçalho (Shift+D); em aparelhos de toque (celular/tablet) só existe o estudo.
// Este módulo guarda apenas o estado, sem depender de nenhum outro; a interface reage ao evento "modechange".

// Aparelho cujo ponteiro principal é o toque (sem mouse): só estudo
const TOUCH_ONLY = typeof window !== "undefined" && typeof window.matchMedia === "function"
    && window.matchMedia("(hover: none) and (pointer: coarse)").matches;

let studyMode = TOUCH_ONLY;

export function isTouchOnly() {
    return TOUCH_ONLY;
}

export function isStudyMode() {
    return studyMode;
}

// Define o modo; devolve false se já estava assim (ou se não é permitido: aparelho de toque não sai do estudo)
export function setStudyMode(value) {
    const next = TOUCH_ONLY ? true : Boolean(value);
    if (next === studyMode) return false;
    studyMode = next;
    document.body.classList.toggle("study-mode", studyMode);
    window.dispatchEvent(new CustomEvent("modechange", { detail: { study: studyMode } }));
    return true;
}
