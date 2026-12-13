from datetime import datetime, timedelta, timezone

import pytest

from app.main import format_relative_time
from conftest import criar_arranjo, criar_colecao


def test_inicio_sem_login_mostra_a_pagina_de_entrada(client):
    resposta = client.get("/", follow_redirects=False)
    assert resposta.status_code == 200 and "text/html" in resposta.headers["content-type"]


@pytest.mark.parametrize("url", ["/", "/login"])
def test_logado_vai_para_a_biblioteca(ana, url):
    resposta = ana.get(url, follow_redirects=False)
    assert resposta.status_code == 303 and resposta.headers["location"] == "/biblioteca"


def test_link_de_recuperacao_abre_o_login_mesmo_logado(ana):
    assert ana.get("/login?reset_token=abc", follow_redirects=False).status_code == 200


def test_biblioteca_sem_login_redireciona(client):
    resposta = client.get("/biblioteca", follow_redirects=False)
    assert resposta.status_code == 303 and resposta.headers["location"] == "/login"


@pytest.mark.parametrize("cliente", ["client", "ana"])
def test_editor_responde_200(request, cliente):
    assert request.getfixturevalue(cliente).get("/app").status_code == 200


@pytest.mark.parametrize("token", ["lixo", "Bearer a.b.c"])
def test_cookie_invalido_e_tratado_como_visitante(client, token):
    client.cookies.set("access_token", token)
    assert client.get("/", follow_redirects=False).status_code == 200


def test_biblioteca_lista_arranjos_e_colecoes(ana):
    arranjo, colecao = criar_arranjo(ana, "Samba Exaltação"), criar_colecao(ana, "Desfile")
    ana.post(f"/api/arrangements/{arranjo['id']}/collections/{colecao['id']}")
    criar_arranjo(ana, "Maracatu")
    pagina = ana.get("/biblioteca").text
    assert "Samba Exaltação" in pagina and "Maracatu" in pagina and "Desfile" in pagina
    assert "Desfile" in ana.get("/biblioteca/collections").text


@pytest.mark.parametrize("consulta, visiveis", [
    ("q=samba", ["Alfa samba"]),
    ("collection_id=1", ["Alfa samba"]),
    ("collection_id=", ["Zulu", "Alfa samba"]),  # padrão: edição mais recente primeiro
    ("sort_by=az", ["Alfa samba", "Zulu"]),
    ("sort_by=az&sort_reverse=1", ["Zulu", "Alfa samba"]),
    ("sort_by=created", ["Zulu", "Alfa samba"]),
    ("sort_by=edited&sort_reverse=1", ["Alfa samba", "Zulu"]),
])
def test_busca_filtro_e_ordenacao(ana, consulta, visiveis):
    alfa = criar_arranjo(ana, "Alfa samba")
    criar_arranjo(ana, "Zulu")
    colecao = criar_colecao(ana)
    ana.post(f"/api/arrangements/{alfa['id']}/collections/{colecao['id']}")
    pagina = ana.get(f"/biblioteca/search?{consulta}").text
    presentes = [nome for nome in ("Alfa samba", "Zulu") if nome in pagina]
    assert sorted(presentes) == sorted(visiveis)
    assert sorted(visiveis, key=pagina.index) == visiveis


def test_verificacao_de_saude_e_cache_dos_estaticos(client):
    assert client.get("/healthz").json() == {"status": "ok"}
    estatico = client.get("/assets/js/core/timeline.js")
    assert estatico.status_code == 200 and estatico.headers["cache-control"] == "no-cache"


@pytest.mark.parametrize("atras, texto", [
    (timedelta(seconds=5), "editado agora há pouco"),
    (timedelta(seconds=-60), "editado agora há pouco"),
    (timedelta(days=30), "editado em "),
])
def test_tempo_relativo(atras, texto):
    assert format_relative_time(datetime.now(timezone.utc) - atras).startswith(texto)


@pytest.mark.parametrize("agora_menos, texto", [
    (timedelta(minutes=5), "editado há 5 min"),
    (timedelta(hours=3), "editado há 3h"),
    (timedelta(days=1), "editado ontem"),
])
def test_tempo_relativo_no_mesmo_dia_e_ontem(monkeypatch, agora_menos, texto):
    meio_do_dia = datetime(2026, 5, 10, 12, 0, tzinfo=timezone.utc)

    class Relogio(datetime):
        @classmethod
        def now(cls, tz=None):
            return meio_do_dia

    monkeypatch.setattr("app.main.datetime", Relogio)
    # sem fuso, como vem do SQLite
    assert format_relative_time((meio_do_dia - agora_menos).replace(tzinfo=None)) == texto
