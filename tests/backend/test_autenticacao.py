from datetime import timedelta

import pytest
from sqlmodel import select

from app.auth.security import create_access_token, decode_access_token, get_password_hash, verify_password
from app.models.domain import User
from conftest import SENHA, cadastrar, entrar


def test_cadastro_com_sucesso_guarda_so_o_hash(client, session):
    resposta = cadastrar(client)
    assert resposta.status_code == 201
    assert resposta.json() == {"id": 1, "username": "ana", "email": "ana@exemplo.com", "email_enviado": False}
    guardada = session.exec(select(User)).one().hashed_password
    assert guardada != SENHA and verify_password(SENHA, guardada)


@pytest.mark.parametrize("usuario, email", [("ana", "outro@exemplo.com"), ("outra", "ana@exemplo.com")])
def test_cadastro_recusa_usuario_ou_email_repetido(client, usuario, email):
    cadastrar(client)
    resposta = cadastrar(client, usuario, email)
    assert resposta.status_code == 400
    assert resposta.json()["detail"] == "Nome de usuário ou e-mail já cadastrado."


@pytest.mark.parametrize("email", ["ANA@exemplo.com", "Ana@Exemplo.Com", "  ana@exemplo.com  "])
def test_cadastro_recusa_email_repetido_com_outras_maiusculas_ou_espacos(client, email):
    cadastrar(client)
    assert cadastrar(client, "outra", email).status_code == 400


def test_cadastro_guarda_o_email_sem_espacos_nas_pontas(client):
    assert cadastrar(client, email="  Ana@exemplo.com ").json()["email"] == "Ana@exemplo.com"


def test_cadastro_recusa_senha_curta(client):
    resposta = cadastrar(client, senha="1234567")
    assert resposta.status_code == 400
    assert "pelo menos 8" in resposta.json()["detail"]


@pytest.mark.parametrize("senha", ["a" * 73, "ç" * 37])
def test_cadastro_recusa_senha_acima_de_72_bytes(client, senha):
    resposta = cadastrar(client, senha=senha)
    assert resposta.status_code == 400
    assert "72 bytes" in resposta.json()["detail"]


def test_cadastro_aceita_senha_de_exatamente_72_bytes(client):
    assert cadastrar(client, senha="ç" * 36).status_code == 201


def test_login_define_cookie_http_only(client):
    cadastrar(client)
    resposta = entrar(client)
    assert resposta.status_code == 200 and resposta.json()["username"] == "ana"
    cookie = resposta.headers["set-cookie"].lower()
    assert cookie.startswith('access_token="bearer ')
    assert "httponly" in cookie and "samesite=lax" in cookie and "secure" not in cookie


@pytest.mark.parametrize("usuario, senha", [("ana", "senha-errada"), ("ninguem", SENHA)])
def test_login_recusado_nao_revela_qual_campo_errou(client, usuario, senha):
    cadastrar(client)
    resposta = entrar(client, usuario, senha)
    assert resposta.status_code == 401
    assert resposta.json()["detail"] == "Credenciais inválidas."
    assert "set-cookie" not in resposta.headers


def test_me_com_e_sem_cookie(client):
    assert client.get("/api/auth/me").status_code == 401
    cadastrar(client)
    entrar(client)
    assert client.get("/api/auth/me").json()["username"] == "ana"


def test_logout_encerra_a_sessao(ana):
    assert ana.post("/api/auth/logout").status_code == 200
    assert ana.get("/api/auth/me").status_code == 401


@pytest.mark.parametrize("token", [
    "lixo",
    "Bearer a.b.c",
    "Bearer " + create_access_token({"sub": "1"}, timedelta(seconds=-10)),  # expirado
    "Bearer " + create_access_token({"username": "sem-sub"}),
    "Bearer " + create_access_token({"sub": "999"}),  # usuário que não existe
])
def test_token_invalido_e_recusado(client, token):
    cadastrar(client)
    client.cookies.set("access_token", token)
    assert client.get("/api/auth/me").status_code == 401


def test_token_sem_prefixo_bearer_tambem_vale(client):
    cadastrar(client)
    client.cookies.set("access_token", create_access_token({"sub": "1"}))
    assert client.get("/api/auth/me").status_code == 200


def test_hash_de_senha_usa_sal_e_confere():
    primeiro, segundo = get_password_hash(SENHA), get_password_hash(SENHA)
    assert primeiro != segundo
    assert verify_password(SENHA, primeiro) and not verify_password("outra-senha", primeiro)


def test_token_carrega_os_dados_e_expira():
    assert decode_access_token(create_access_token({"sub": "7"}))["sub"] == "7"
    assert decode_access_token(create_access_token({"sub": "7"}, timedelta(seconds=-1))) is None
