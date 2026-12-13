"""Um usuário não pode ver nem mexer no que é de outro: a API responde como se o registro não existisse."""
import pytest
from sqlmodel import select

from app.models.domain import ArrangementCollectionLink
from conftest import criar_arranjo, criar_colecao


@pytest.fixture
def da_ana(ana):
    arranjo, colecao = criar_arranjo(ana, "Segredo"), criar_colecao(ana, "Privada")
    ana.post(f"/api/arrangements/{arranjo['id']}/collections/{colecao['id']}")
    return arranjo["id"], colecao["id"]


@pytest.mark.parametrize("metodo, url, corpo", [
    ("get", "/api/arrangements/{a}", None),
    ("put", "/api/arrangements/{a}", {"name": "Invadido"}),
    ("delete", "/api/arrangements/{a}", None),
    ("post", "/api/arrangements/{a}/duplicate", None),
    ("put", "/api/arrangements/{a}/collections", {"collection_ids": []}),
    ("post", "/api/arrangements/{a}/collections/{c}", None),
    ("put", "/api/collections/{c}", {"name": "Invadida"}),
    ("delete", "/api/collections/{c}", None),
])
def test_registro_de_outro_usuario_responde_404(ana, bruno, da_ana, metodo, url, corpo):
    a, c = da_ana
    argumentos = {"json": corpo} if corpo is not None else {}
    resposta = bruno.request(metodo.upper(), url.format(a=a, c=c), **argumentos)
    assert resposta.status_code == 404

    # nada mudou para a dona
    assert ana.get(f"/api/arrangements/{a}").json()["name"] == "Segredo"
    assert [x["name"] for x in ana.get("/api/collections").json()] == ["Privada"]


def test_nao_vincula_arranjo_proprio_a_colecao_alheia(bruno, da_ana, session):
    _, colecao_da_ana = da_ana
    meu = criar_arranjo(bruno)
    assert bruno.post(f"/api/arrangements/{meu['id']}/collections/{colecao_da_ana}").status_code == 404
    bruno.put(f"/api/arrangements/{meu['id']}/collections", json={"collection_ids": [colecao_da_ana]})
    ligados = session.exec(select(ArrangementCollectionLink).where(
        ArrangementCollectionLink.arrangement_id == meu["id"])).all()
    assert ligados == []


def test_desvincular_alheio_nao_faz_nada(bruno, da_ana, session):
    a, c = da_ana
    # 204 também para vínculo inexistente: a resposta não revela se o registro existe
    assert bruno.delete(f"/api/arrangements/{a}/collections/{c}").status_code == 204
    assert bruno.delete("/api/arrangements/999/collections/999").status_code == 204
    assert session.get(ArrangementCollectionLink, (a, c)) is not None


def test_listas_e_biblioteca_mostram_so_o_que_e_seu(bruno, da_ana):
    _, colecao_da_ana = da_ana
    assert bruno.get("/api/arrangements").json() == []
    assert bruno.get("/api/collections").json() == []
    for url in ("/biblioteca", "/biblioteca/search", f"/biblioteca/search?collection_id={colecao_da_ana}",
                "/biblioteca/collections"):
        pagina = bruno.get(url).text
        assert "Segredo" not in pagina and "Privada" not in pagina, url


def test_nomes_repetidos_entre_usuarios_sao_permitidos(bruno, da_ana):
    criar_arranjo(bruno, "Segredo")
    criar_colecao(bruno, "Privada")


@pytest.mark.parametrize("metodo, url, corpo", [
    ("GET", "/api/arrangements", None),
    ("POST", "/api/arrangements", {"name": "x", "score_data": {}}),
    ("POST", "/api/arrangements/import", {"name": "x", "score_data": {}}),
    ("GET", "/api/arrangements/1", None),
    ("PUT", "/api/arrangements/1", {}),
    ("DELETE", "/api/arrangements/1", None),
    ("POST", "/api/arrangements/1/duplicate", None),
    ("PUT", "/api/arrangements/1/collections", {"collection_ids": []}),
    ("POST", "/api/arrangements/1/collections/1", None),
    ("DELETE", "/api/arrangements/1/collections/1", None),
    ("GET", "/api/collections", None),
    ("POST", "/api/collections", {"name": "x"}),
    ("PUT", "/api/collections/1", {"name": "x"}),
    ("DELETE", "/api/collections/1", None),
    ("GET", "/api/auth/me", None),
    ("GET", "/biblioteca/search", None),
    ("GET", "/biblioteca/collections", None),
])
def test_sem_login_responde_401(client, metodo, url, corpo):
    argumentos = {"json": corpo} if corpo is not None else {}
    assert client.request(metodo, url, **argumentos).status_code == 401
