from conftest import criar_arranjo, criar_colecao


def test_criar_e_listar_em_ordem_alfabetica(ana):
    assert criar_colecao(ana, "  Samba   de roda ")["name"] == "Samba de roda"
    criar_colecao(ana, "Afoxé")
    assert [c["name"] for c in ana.get("/api/collections").json()] == ["Afoxé", "Samba de roda"]


def test_nome_vazio_e_recusado(ana):
    assert ana.post("/api/collections", json={"name": "  "}).status_code == 400
    colecao = criar_colecao(ana)
    assert ana.put(f"/api/collections/{colecao['id']}", json={"name": " "}).status_code == 400


def test_nome_repetido_e_recusado_ao_criar_e_ao_renomear(ana):
    primeira = criar_colecao(ana, "Um")
    criar_colecao(ana, "Dois")
    assert ana.post("/api/collections", json={"name": "UM"}).status_code == 400
    assert ana.put(f"/api/collections/{primeira['id']}", json={"name": "dois"}).status_code == 400


def test_renomear(ana):
    colecao = criar_colecao(ana)
    resposta = ana.put(f"/api/collections/{colecao['id']}", json={"name": "Ensaios"})
    assert resposta.status_code == 200 and resposta.json()["name"] == "Ensaios"


def test_excluir_colecao_mantem_os_arranjos(ana):
    arranjo, colecao = criar_arranjo(ana), criar_colecao(ana)
    ana.post(f"/api/arrangements/{arranjo['id']}/collections/{colecao['id']}")
    assert ana.delete(f"/api/collections/{colecao['id']}").status_code == 204
    assert ana.get("/api/collections").json() == []
    assert ana.get(f"/api/arrangements/{arranjo['id']}").status_code == 200


def test_colecao_inexistente_responde_404(ana):
    assert ana.put("/api/collections/999", json={"name": "X"}).status_code == 404
    assert ana.delete("/api/collections/999").status_code == 404
