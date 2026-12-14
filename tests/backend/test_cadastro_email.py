"""E-mails do cadastro: confirmação e boas-vindas. Nenhum e-mail é enviado de verdade."""
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from sqlmodel import select

import app.auth.email as modulo_email
from app.auth.security import ALGORITHM, SECRET_KEY
from app.models.domain import EmailConfirmation
from conftest import cadastrar, entrar


@pytest.fixture
def caixa(monkeypatch):
    enviados = []
    monkeypatch.setattr("app.routers.auth.email_configured", lambda: True)
    monkeypatch.setattr("app.routers.auth.send_signup_emails", lambda para, token: enviados.append((para, token)))
    return enviados


def confirmar(cliente, token):
    return cliente.get("/api/auth/confirm-email", params={"token": token}, follow_redirects=False)


def confirmados(session):
    return [c.user_id for c in session.exec(select(EmailConfirmation)).all()]


def test_cadastro_envia_e_o_link_confirma(client, session, caixa):
    resposta = cadastrar(client)
    assert resposta.json()["email_enviado"] is True
    [(para, token)] = caixa
    assert para == "ana@exemplo.com"
    assert confirmados(session) == []

    for _ in range(2):  # abrir o link duas vezes não dá erro
        volta = confirmar(client, token)
        assert volta.status_code == 303
        assert volta.headers["location"] == "/login?email_confirmado=1"
    assert confirmados(session) == [resposta.json()["id"]]


def test_entra_sem_confirmar(client, caixa):
    cadastrar(client)
    assert entrar(client).status_code == 200


def test_falha_no_envio_nao_desfaz_o_cadastro(client, monkeypatch):
    def estourar(para, token):
        raise OSError("sem rede")

    monkeypatch.setattr("app.routers.auth.email_configured", lambda: True)
    monkeypatch.setattr("app.routers.auth.send_signup_emails", estourar)
    resposta = cadastrar(client)
    assert resposta.status_code == 201
    assert resposta.json()["email_enviado"] is False
    assert entrar(client).status_code == 200


def test_sem_smtp_em_desenvolvimento_mostra_o_link(client, capsys):
    assert cadastrar(client).json()["email_enviado"] is False
    assert "/api/auth/confirm-email?token=" in capsys.readouterr().out


@pytest.mark.parametrize("dados", [
    {"uid": 1, "email": "outra@exemplo.com", "type": "email_confirm"},  # e-mail diferente do da conta
    {"uid": 999, "email": "ana@exemplo.com", "type": "email_confirm"},  # conta inexistente
    {"uid": 1, "email": "ana@exemplo.com", "type": "password_reset"},   # token de outro uso
    {"uid": 1, "email": "ana@exemplo.com", "type": "email_confirm",
     "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},        # expirado
])
def test_link_invalido_nao_confirma(client, session, caixa, dados):
    cadastrar(client)
    volta = confirmar(client, jwt.encode(dados, SECRET_KEY, algorithm=ALGORITHM))
    assert volta.headers["location"] == "/login?email_confirmado=0"
    assert confirmados(session) == []


def test_token_de_confirmacao_nao_serve_de_login(client, caixa):
    cadastrar(client)
    client.cookies.set("access_token", f"Bearer {caixa[0][1]}")
    assert client.get("/api/auth/me").status_code == 401


def test_link_aparece_mesmo_para_quem_ja_esta_logado(ana):
    assert ana.get("/login?email_confirmado=1", follow_redirects=False).status_code == 200


def test_manda_as_duas_mensagens_numa_conexao(monkeypatch):
    conexoes = []

    class SMTPFalso:
        def __init__(self, *args, **kwargs):
            self.mensagens = []
            conexoes.append(self)

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self):
            pass

        def login(self, *args):
            pass

        def send_message(self, mensagem):
            self.mensagens.append(mensagem)

    monkeypatch.setattr(modulo_email.smtplib, "SMTP", SMTPFalso)
    modulo_email.send_signup_emails("ana@exemplo.com", "abc")

    [conexao] = conexoes
    assert [m["Subject"] for m in conexao.mensagens] == ["EasyGroove: confirme seu e-mail", "Boas-vindas ao EasyGroove"]
    assert all(m["To"] == "ana@exemplo.com" for m in conexao.mensagens)
    assert "confirm-email?token=abc" in conexao.mensagens[0].get_content()
