from datetime import datetime, timedelta, timezone

import jwt
import pytest

from app.auth import email as modulo_email
from app.auth.security import ALGORITHM, SECRET_KEY
from conftest import cadastrar, entrar

NOVA = "senha-nova-456"


@pytest.fixture
def enviados(monkeypatch):
    """Simula o envio: nenhum e-mail sai de verdade. O roteador importa as funções pelo nome."""
    caixa = []
    monkeypatch.setattr("app.routers.auth.email_configured", lambda: True)
    monkeypatch.setattr("app.routers.auth.send_reset_email", lambda para, token: caixa.append((para, token)))
    return caixa


def pedir(client, email):
    return client.post("/api/auth/forgot-password", json={"email": email})


def redefinir(client, token, senha=NOVA):
    return client.post("/api/auth/reset-password", json={"token": token, "new_password": senha})


def test_resposta_igual_exista_ou_nao_o_email(client, enviados):
    cadastrar(client)
    existente, inexistente = pedir(client, "  ANA@exemplo.com "), pedir(client, "x@exemplo.com")
    assert existente.status_code == inexistente.status_code == 200
    assert existente.json() == inexistente.json()
    assert [para for para, _ in enviados] == ["ana@exemplo.com"]


def test_limite_por_email(client, enviados):
    for _ in range(3):
        assert pedir(client, "ana@exemplo.com").status_code == 200
    assert pedir(client, "ana@exemplo.com").status_code == 429


def test_limite_por_ip(client, enviados):
    for i in range(5):
        assert pedir(client, f"{i}@exemplo.com").status_code == 200
    assert pedir(client, "6@exemplo.com").status_code == 429


def test_falha_no_envio_nao_muda_a_resposta(client, monkeypatch):
    def estourar(*_):
        raise OSError("SMTP fora do ar")
    monkeypatch.setattr("app.routers.auth.email_configured", lambda: True)
    monkeypatch.setattr("app.routers.auth.send_reset_email", estourar)
    cadastrar(client)
    assert pedir(client, "ana@exemplo.com").status_code == 200


def test_sem_smtp_em_desenvolvimento_o_link_sai_no_terminal(client, capsys):
    cadastrar(client)
    assert pedir(client, "ana@exemplo.com").status_code == 200
    assert "reset_token=" in capsys.readouterr().out


def test_redefinicao_com_token_valido_e_uso_unico(client, enviados):
    cadastrar(client)
    pedir(client, "ana@exemplo.com")
    token = enviados[0][1]

    assert redefinir(client, token).status_code == 200
    assert entrar(client).status_code == 401
    assert entrar(client, senha=NOVA).status_code == 200
    # a senha mudou: o mesmo link não vale mais
    assert redefinir(client, token, "mais-uma-senha").status_code == 400


def test_redefinicao_libera_o_login_bloqueado(client, enviados):
    cadastrar(client)
    for _ in range(5):
        entrar(client, senha="errada-123")
    pedir(client, "ana@exemplo.com")
    redefinir(client, enviados[0][1])
    assert entrar(client, senha=NOVA).status_code == 200


def token_de_teste(**campos):
    dados = {"sub": "ana@exemplo.com", "type": "password_reset", "fp": "0" * 16,
             "exp": datetime.now(timezone.utc) + timedelta(minutes=5), **campos}
    return jwt.encode(dados, SECRET_KEY, algorithm=ALGORITHM)


@pytest.mark.parametrize("token", [
    "lixo",
    token_de_teste(),  # impressão digital de outra senha
    token_de_teste(type="login"),
    token_de_teste(exp=datetime.now(timezone.utc) - timedelta(minutes=1)),
    token_de_teste(sub="ninguem@exemplo.com"),
])
def test_redefinicao_recusa_token_invalido(client, token):
    cadastrar(client)
    resposta = redefinir(client, token)
    assert resposta.status_code == 400
    assert "inválido ou expirado" in resposta.json()["detail"]
    assert entrar(client).status_code == 200


def test_redefinicao_valida_a_nova_senha(client):
    assert redefinir(client, "lixo", "curta").json()["detail"].startswith("A senha deve ter")


def test_limite_de_tentativas_de_redefinicao(client):
    for _ in range(10):
        assert redefinir(client, "lixo").status_code == 400
    assert redefinir(client, "lixo").status_code == 429


def test_email_enviado_leva_o_link(monkeypatch):
    mensagens = []

    class SmtpFalso:
        def __init__(self, *args, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def starttls(self): pass
        def login(self, *args): pass
        def send_message(self, mensagem): mensagens.append(mensagem)

    monkeypatch.setattr(modulo_email.smtplib, "SMTP", SmtpFalso)
    monkeypatch.setattr(modulo_email, "BASE_URL", "https://exemplo.com")
    modulo_email.send_reset_email("ana@exemplo.com", "abc")
    assert mensagens[0]["To"] == "ana@exemplo.com"
    assert "https://exemplo.com/login?reset_token=abc" in mensagens[0].get_content()


def test_email_so_esta_configurado_com_usuario_senha_e_endereco(monkeypatch):
    assert modulo_email.email_configured() is False
    for nome in ("SMTP_USER", "SMTP_PASSWORD", "BASE_URL"):
        monkeypatch.setattr(modulo_email, nome, "x")
    assert modulo_email.email_configured() is True
