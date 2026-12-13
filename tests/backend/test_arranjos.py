import pytest
from sqlmodel import select

from app.models.domain import ArrangementCollectionLink
from conftest import criar_arranjo, criar_colecao, partitura


def vinculos(session):
    session.expire_all()
    return sorted((v.arrangement_id, v.collection_id) for v in session.exec(select(ArrangementCollectionLink)).all())


def test_criar_normaliza_o_nome_e_ler_devolve_a_partitura(ana):
    criado = criar_arranjo(ana, "  Samba   Enredo ")
    assert criado["name"] == "Samba Enredo"
    lido = ana.get(f"/api/arrangements/{criado['id']}").json()
    assert lido["score_data"] == partitura("  Samba   Enredo ")


def test_listar(ana):
    assert ana.get("/api/arrangements").json() == []
    criar_arranjo(ana, "Um")
    criar_arranjo(ana, "Dois")
    assert {a["name"] for a in ana.get("/api/arrangements").json()} == {"Um", "Dois"}


@pytest.mark.parametrize("nome", ["", "   "])
def test_criar_recusa_nome_vazio(ana, nome):
    assert ana.post("/api/arrangements", json={"name": nome, "score_data": {}}).status_code == 400


def test_criar_recusa_nome_repetido_sem_diferenciar_maiusculas(ana):
    criar_arranjo(ana, "Samba")
    resposta = ana.post("/api/arrangements", json={"name": "SAMBA", "score_data": {}})
    assert resposta.status_code == 400 and "já possui" in resposta.json()["detail"]


def test_criar_recusa_partitura_grande_demais(ana):
    resposta = ana.post("/api/arrangements", json={"name": "Enorme", "score_data": {"x": "a" * 500_001}})
    assert resposta.status_code == 422


def test_atualizar_nome_e_partitura(ana):
    criado = criar_arranjo(ana)
    resposta = ana.put(f"/api/arrangements/{criado['id']}", json={"name": "Novo  nome", "score_data": {"bpm": 90}})
    assert resposta.status_code == 200
    assert resposta.json()["name"] == "Novo nome" and resposta.json()["score_data"] == {"bpm": 90}
    assert resposta.json()["updated_at"] > criado["updated_at"]


def test_atualizar_pode_manter_o_proprio_nome_mas_nao_usar_o_de_outro(ana):
    primeiro = criar_arranjo(ana, "Um")
    criar_arranjo(ana, "Dois")
    url = f"/api/arrangements/{primeiro['id']}"
    assert ana.put(url, json={"name": "UM"}).status_code == 200
    assert ana.put(url, json={"name": "dois"}).status_code == 400
    assert ana.put(url, json={"name": "   "}).status_code == 400


@pytest.mark.parametrize("corpo", [{"name": None}, {"score_data": None}, {"name": None, "score_data": None}])
def test_atualizar_ignora_campos_nulos(ana, corpo):
    criado = criar_arranjo(ana)
    resposta = ana.put(f"/api/arrangements/{criado['id']}", json=corpo)
    assert resposta.status_code == 200
    assert resposta.json()["name"] == criado["name"]
    assert resposta.json()["score_data"] == criado["score_data"]
    assert ana.get("/api/arrangements").status_code == 200


def test_atualizar_campo_nulo_nao_impede_o_outro(ana):
    criado = criar_arranjo(ana)
    resposta = ana.put(f"/api/arrangements/{criado['id']}", json={"name": "Outro", "score_data": None})
    assert resposta.json()["name"] == "Outro" and resposta.json()["score_data"] == criado["score_data"]


def test_excluir_remove_tambem_os_vinculos(ana, session):
    arranjo, colecao = criar_arranjo(ana), criar_colecao(ana)
    ana.post(f"/api/arrangements/{arranjo['id']}/collections/{colecao['id']}")
    assert ana.delete(f"/api/arrangements/{arranjo['id']}").status_code == 204
    assert ana.get(f"/api/arrangements/{arranjo['id']}").status_code == 404
    assert vinculos(session) == []


def test_importar_nome_repetido_ganha_numero(ana):
    criar_arranjo(ana, "Samba")
    corpo = {"name": "Samba", "score_data": partitura("Samba")}
    nomes = [ana.post("/api/arrangements/import", json=corpo).json()["name"] for _ in range(2)]
    assert nomes == ["Samba (2)", "Samba (3)"]


def test_importar_grava_o_titulo_igual_ao_nome_e_aceita_nome_vazio(ana):
    resposta = ana.post("/api/arrangements/import", json={"name": "  ", "score_data": partitura("outro")})
    assert resposta.status_code == 201
    assert resposta.json()["name"] == resposta.json()["score_data"]["title"] == "Novo arranjo"


@pytest.mark.parametrize("dados", [{}, {"instruments": []}, {"instruments": "surdo"}])
def test_importar_recusa_estrutura_invalida(ana, dados):
    resposta = ana.post("/api/arrangements/import", json={"name": "X", "score_data": dados})
    assert resposta.status_code == 400


def test_duplicar_gera_nome_unico_e_mantem_colecoes(ana, session):
    original, colecao = criar_arranjo(ana, "Samba"), criar_colecao(ana)
    ana.post(f"/api/arrangements/{original['id']}/collections/{colecao['id']}")
    copias = [ana.post(f"/api/arrangements/{original['id']}/duplicate").json() for _ in range(2)]
    assert [c["name"] for c in copias] == ["Samba (Cópia)", "Samba (Cópia 2)"]
    assert copias[0]["score_data"]["title"] == "Samba (Cópia)"
    assert vinculos(session) == [(a["id"], colecao["id"]) for a in [original, *copias]]


def test_vincular_e_desvincular_colecao(ana, session):
    arranjo, colecao = criar_arranjo(ana), criar_colecao(ana)
    url = f"/api/arrangements/{arranjo['id']}/collections/{colecao['id']}"
    assert ana.post(url).status_code == 201
    assert ana.post(url).status_code == 201  # repetir não duplica o vínculo
    assert vinculos(session) == [(arranjo["id"], colecao["id"])]
    assert ana.delete(url).status_code == 204
    assert vinculos(session) == []


def test_sincronizar_colecoes_substitui_os_vinculos(ana, session):
    arranjo = criar_arranjo(ana)
    um, dois = criar_colecao(ana, "Um"), criar_colecao(ana, "Dois")
    url = f"/api/arrangements/{arranjo['id']}/collections"
    assert ana.put(url, json={"collection_ids": [um["id"]]}).status_code == 200
    assert ana.put(url, json={"collection_ids": [dois["id"], 999]}).status_code == 200
    assert vinculos(session) == [(arranjo["id"], dois["id"])]
    ana.put(url, json={"collection_ids": []})
    assert vinculos(session) == []


def test_arranjo_inexistente_responde_404(ana):
    for metodo, url in [("get", "/api/arrangements/999"), ("delete", "/api/arrangements/999"),
                        ("post", "/api/arrangements/999/duplicate"), ("post", "/api/arrangements/999/collections/1")]:
        assert getattr(ana, metodo)(url).status_code == 404, url
