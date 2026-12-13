from datetime import timedelta

from sqlmodel import select

from app.auth import ratelimit
from app.models.domain import AttemptLog
from conftest import cadastrar, entrar


def test_sexto_login_errado_do_mesmo_usuario_recebe_429(client):
    cadastrar(client)
    for _ in range(5):
        assert entrar(client, senha="errada-123").status_code == 401
    assert entrar(client, senha="errada-123").status_code == 429
    # bloqueado mesmo com a senha certa, e com outras maiúsculas no nome
    assert entrar(client).status_code == 429
    assert entrar(client, "ANA", "errada-123").status_code == 429


def test_login_certo_zera_o_contador_do_usuario(client):
    cadastrar(client)
    for _ in range(4):
        entrar(client, senha="errada-123")
    assert entrar(client).status_code == 200
    for _ in range(5):
        assert entrar(client, senha="errada-123").status_code == 401


def test_limite_de_login_por_ip_vale_para_varios_usuarios(client):
    for i in range(20):
        assert entrar(client, f"alguem{i}", "errada-123").status_code == 401
    assert entrar(client, "mais-um", "errada-123").status_code == 429


def test_limite_de_cadastros_por_ip(client):
    for i in range(10):
        assert cadastrar(client, f"usuario{i}").status_code == 201
    assert cadastrar(client, "onze").status_code == 429
    # outro IP (cabeçalho definido pela plataforma) não é afetado
    resposta = client.post("/api/auth/register", headers={"x-forwarded-for": "203.0.113.9, 10.0.0.1"},
                           json={"username": "onze", "email": "onze@exemplo.com", "password": "senha-segura-123"})
    assert resposta.status_code == 201


def test_so_conta_o_que_esta_dentro_da_janela(session):
    session.add(AttemptLog(kind="x", key="k", created_at=ratelimit._now() - timedelta(minutes=20)))
    session.commit()
    assert ratelimit.count_recent(session, "x", "k", timedelta(minutes=15)) == 0
    assert ratelimit.count_recent(session, "x", "k", timedelta(minutes=30)) == 1


def test_registros_com_mais_de_um_dia_sao_descartados(session):
    session.add(AttemptLog(kind="x", key="velho", created_at=ratelimit._now() - timedelta(days=2)))
    session.commit()
    ratelimit.record(session, "x", "novo")
    assert [r.key for r in session.exec(select(AttemptLog)).all()] == ["novo"]
