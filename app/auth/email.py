import os
import smtplib
from email.message import EmailMessage

from app.config import SITE

# Envio por SMTP (ex.: Gmail com "senha de app"). Tudo vem do ambiente; sem isso o e-mail não é enviado.
SMTP_HOST = os.getenv("EASYGROOVE_SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("EASYGROOVE_SMTP_PORT", "587"))
SMTP_USER = os.getenv("EASYGROOVE_SMTP_USER", "")
SMTP_PASSWORD = os.getenv("EASYGROOVE_SMTP_PASSWORD", "")
# Endereço público do site, usado no link do e-mail (nunca derivado do cabeçalho Host, que o visitante controla)
BASE_URL = os.getenv("EASYGROOVE_BASE_URL", "").rstrip("/")


def email_configured() -> bool:
    return bool(SMTP_USER and SMTP_PASSWORD and BASE_URL)


def reset_link(token: str) -> str:
    return f"{BASE_URL or 'http://localhost:8000'}/login?reset_token={token}"


def confirm_link(token: str) -> str:
    return f"{BASE_URL or 'http://localhost:8000'}/api/auth/confirm-email?token={token}"


def _message(to: str, subject: str, content: str) -> EmailMessage:
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"EasyGroove <{SMTP_USER}>"
    msg["To"] = to
    msg.set_content(content)
    return msg


def _send(*messages: EmailMessage) -> None:
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as smtp:
        smtp.starttls()
        smtp.login(SMTP_USER, SMTP_PASSWORD)
        for msg in messages:
            smtp.send_message(msg)


def send_reset_email(to: str, token: str) -> None:
    _send(_message(
        to,
        "EasyGroove: redefinição de senha",
        "Recebemos um pedido para redefinir a senha da sua conta no EasyGroove.\n\n"
        f"Clique no link abaixo (vale por 15 minutos e só funciona uma vez):\n{reset_link(token)}\n\n"
        "Se não foi você, ignore este e-mail: sua senha continua a mesma.",
    ))


def send_signup_emails(to: str, token: str) -> None:
    """Confirmação e boas-vindas. Os textos não levam o nome de usuário: ele é escolhido por quem se cadastra,
    que poderia usá-lo para mandar texto próprio ao endereço de outra pessoa."""
    _send(
        _message(
            to,
            "EasyGroove: confirme seu e-mail",
            "Uma conta no EasyGroove foi criada com este endereço.\n\n"
            f"Para confirmar que o e-mail é seu, clique no link abaixo (vale por 7 dias):\n{confirm_link(token)}\n\n"
            "Se não foi você, ignore esta mensagem.",
        ),
        _message(
            to,
            "Boas-vindas ao EasyGroove",
            "Que bom ter você no EasyGroove!\n\n"
            "Com ele dá para escrever, ouvir e organizar partituras simplificadas de percussão.\n"
            f"Sua biblioteca: {BASE_URL or 'http://localhost:8000'}/biblioteca\n\n"
            f"Dúvidas ou sugestões: {SITE['email']}",
        ),
    )
