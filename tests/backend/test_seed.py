import pytest
from sqlmodel import select

import seed
from app.models.domain import Arrangement
from conftest import entrar


@pytest.fixture
def populado(engine, monkeypatch, capsys):
    monkeypatch.setattr(seed, "engine", engine)
    monkeypatch.delenv("EASYGROOVE_SEED_PASSWORD", raising=False)
    seed.run_seed()
    return capsys.readouterr().out


def test_usuario_de_exemplo_entra_com_a_senha_mostrada(client, populado):
    senha = populado.strip().rsplit("a senha: ", 1)[1]
    assert len(senha) >= 8
    assert entrar(client, "felipe", senha).status_code == 200


def test_senha_pode_vir_do_ambiente(client, engine, monkeypatch):
    monkeypatch.setattr(seed, "engine", engine)
    monkeypatch.setenv("EASYGROOVE_SEED_PASSWORD", "minha-senha-de-teste")
    seed.run_seed()
    assert entrar(client, "felipe", "minha-senha-de-teste").status_code == 200


def test_rodar_de_novo_nao_duplica(session, populado, capsys):
    seed.run_seed()
    assert "Ignorando seed" in capsys.readouterr().out
    assert len(session.exec(select(Arrangement)).all()) == 2


def test_um_arranjo_fica_na_colecao_e_o_outro_solto(session, populado):
    colecoes = {a.name: [c.name for c in a.collections] for a in session.exec(select(Arrangement)).all()}
    assert colecoes == {"Bossa Nova Principal": ["Samba Enredo 2026"], "Levada de Samba Raiz": []}


def test_notas_estao_no_formato_do_editor(populado):
    partitura = seed.SAMPLE_SCORE_STATE
    for instrumento in partitura["instruments"]:
        assert len(instrumento["pattern"]) == partitura["measuresCount"], instrumento["id"]
        for compasso in instrumento["pattern"]:
            assert len(compasso) == 4
            for tempo in compasso:
                assert tempo["subdivisions"] == len(tempo["notes"]) == 4
                assert all(n is None or n in instrumento["availableStrokes"] for n in tempo["notes"])
