let hideTimer = null;

export function showToast(message, isError = false) {
    let toast = document.getElementById("toast-notification");
    if (!toast) {
        toast = document.createElement("div");
        toast.id = "toast-notification";
        document.body.appendChild(toast);
    }

    // Uma mensagem nova substitui a anterior e reinicia o tempo (senão o fim da antiga apagava a nova antes da hora)
    clearTimeout(hideTimer);

    toast.className = isError ? "toast-error" : "toast-success";
    // textContent: mensagens podem trazer texto do usuário ou do servidor (ex.: nome do arranjo)
    toast.textContent = message;

    const selectedEl = document.querySelector(".measure-container.selected") || document.querySelector(".measure-container.in-clipboard");

    if (selectedEl) {
        const rect = selectedEl.getBoundingClientRect();
        toast.style.transform = "";
        toast.style.top = `${Math.max(8, rect.top - 40)}px`;
        toast.style.left = `${Math.max(8, rect.left + (rect.width / 2) - 60)}px`;
    } else {
        toast.style.top = "80px";
        toast.style.left = "50%";
        toast.style.transform = "translateX(-50%)";
    }

    toast.style.opacity = "1";

    // Erros ficam um pouco mais na tela para dar tempo de ler
    hideTimer = setTimeout(() => {
        toast.style.opacity = "0";
    }, isError ? 3500 : 2000);
}
