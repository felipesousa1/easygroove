"""Configuração comum: banco SQLite em memória, novo a cada teste, e clientes HTTP.

Os testes rodam a partir da raiz do repositório (app/main.py usa caminhos relativos).
"""
import os
import tempfile

# Antes de importar o app: nada de Postgres, de modo produção, de SMTP real nem do easygroove.db
for variavel in (
    "DATABASE_URL", "EASYGROOVE_ENV", "EASYGROOVE_SECRET_KEY",
    "EASYGROOVE_SMTP_USER", "EASYGROOVE_SMTP_PASSWORD", "EASYGROOVE_BASE_URL",
):
    os.environ.pop(variavel, None)
os.environ["EASYGROOVE_DB"] = os.path.join(tempfile.mkdtemp(prefix="easygroove-testes-"), "nao-usado.db")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402
from sqlmodel import Session, SQLModel, create_engine  # noqa: E402

import app.database  # noqa: E402
import app.main  # noqa: E402

SENHA = "senha-segura-123"


@pytest.fixture
def engine(monkeypatch):
    motor = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        json_serializer=app.database._json_serializer,
    )
    SQLModel.metadata.create_all(motor)
    # O startup do app cria as tabelas no engine do módulo: aponta também para o de teste
    monkeypatch.setattr(app.database, "engine", motor)
    monkeypatch.setattr(app.main, "engine", motor)

    def sessao_de_teste():
        with Session(motor) as sessao:
            yield sessao

    app.main.app.dependency_overrides[app.database.get_session] = sessao_de_teste
    yield motor
    app.main.app.dependency_overrides.clear()
    motor.dispose()


@pytest.fixture
def session(engine):
    with Session(engine) as sessao:
        yield sessao


@pytest.fixture
def client(engine):
    """Visitante sem login."""
    with TestClient(app.main.app) as cliente:
        yield cliente


def cadastrar(cliente, usuario="ana", email=None, senha=SENHA):
    return cliente.post("/api/auth/register", json={
        "username": usuario, "email": email or f"{usuario}@exemplo.com", "password": senha,
    })


def entrar(cliente, usuario="ana", senha=SENHA):
    return cliente.post("/api/auth/login", json={"username": usuario, "password": senha})


@pytest.fixture
def novo_usuario(engine):
    """Devolve uma função que cria um usuário e um cliente já logado nele."""
    def criar(usuario):
        cliente = TestClient(app.main.app)
        assert cadastrar(cliente, usuario).status_code == 201
        assert entrar(cliente, usuario).status_code == 200
        return cliente
    return criar


@pytest.fixture
def ana(novo_usuario):
    return novo_usuario("ana")


@pytest.fixture
def bruno(novo_usuario):
    return novo_usuario("bruno")


def partitura(titulo="Samba"):
    return {
        "title": titulo, "bpm": 100, "measuresCount": 1,
        "measuresConfig": [{"timeSignature": "2/4"}],
        "instruments": [{
            "id": "surdo1", "name": "Surdo 1ª", "iconSvg": "assets/icons/inst-surdo1.svg",
            "pattern": [[{"subdivisions": 4, "notes": ["pele-aberto", None, None, None]}]],
        }],
    }


def criar_arranjo(cliente, nome="Samba"):
    resposta = cliente.post("/api/arrangements", json={"name": nome, "score_data": partitura(nome)})
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


def criar_colecao(cliente, nome="Carnaval"):
    resposta = cliente.post("/api/collections", json={"name": nome})
    assert resposta.status_code == 201, resposta.text
    return resposta.json()
