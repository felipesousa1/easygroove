"""Metadados e miniatura (app/score_meta.py): o score_data não tem schema, então nada pode lançar exceção."""
import pytest

from app.score_meta import get_arrangement_meta, render_score_preview
from conftest import partitura


def tempo(*notas, subdivisoes=4):
    return {"subdivisions": subdivisoes, "notes": list(notas)}


def test_partitura_completa():
    meta = get_arrangement_meta(partitura())
    assert meta == {
        "compassos": 1, "bpm": 100, "metricas": ["2/4"], "metrica": "2/4",
        "instrumentos": [{"id": "surdo1", "nome": "Surdo 1ª", "icone": "assets/icons/inst-surdo1.svg"}],
    }
    svg = str(render_score_preview(partitura()))
    assert svg.startswith('<svg class="lib-card-preview" viewBox="0 0 32 8"')
    assert "M2 4h0" in svg


def test_partitura_antiga_sem_campos_novos():
    antiga = {"instruments": [{"id": "caixa", "pattern": [[tempo("aro")], [tempo(None)]]}]}
    meta = get_arrangement_meta(antiga)
    assert (meta["compassos"], meta["bpm"], meta["metrica"]) == (2, 0, "4/4")
    assert "<svg" in str(render_score_preview(antiga))


def test_formulas_compostas_e_mistas():
    dados = {"measuresCount": 2, "measuresConfig": [{"timeSignature": "6/8"}, {"timeSignature": "12/8"}],
             "instruments": [{"id": "surdo1", "pattern": [
                 [tempo("x", None, None, subdivisoes=3)], [tempo(None, "x", None, subdivisoes=3)]]}]}
    meta = get_arrangement_meta(dados)
    assert meta["metrica"] == "Misto" and meta["metricas"] == ["6/8", "12/8"]
    # 6/8 = 2 tempos de 3; 12/8 = 4 tempos de 3; 4 px por subdivisão
    assert 'viewBox="0 0 72 8"' in str(render_score_preview(dados))


def test_instrumentos_repetidos_aparecem_uma_vez():
    dados = {"instruments": [{"id": "caixa"}, {"id": "caixa_2"}, {"id": "repique"}]}
    assert [i["id"] for i in get_arrangement_meta(dados)["instrumentos"]] == ["caixa", "repique"]


def test_miniatura_limita_compassos_e_linhas():
    dados = {"measuresCount": 40, "instruments": [{"id": f"i{n}"} for n in range(12)]}
    # 5 compassos 4/4 (16 subdivisões) x 4 px; 7 linhas x 8 px
    assert 'viewBox="0 0 320 56"' in str(render_score_preview(dados))


def test_sem_instrumentos_nao_ha_miniatura():
    assert str(render_score_preview({})) == ""


@pytest.mark.parametrize("dados", [
    None, 5, "texto", [], {},
    {"instruments": None}, {"instruments": []}, {"instruments": [1, "a", None]},
    {"instruments": 5},
    {"instruments": [{}]},
    {"instruments": [{"pattern": 5}]},
    {"instruments": [{"pattern": "abc"}]},
    {"instruments": [{"pattern": []}]},
    {"instruments": [{"pattern": [None, 3, "x", {}]}]},
    {"instruments": [{"pattern": [[None, "pele-aberto", 7]]}]},
    {"instruments": [{"pattern": [[{"subdivisions": "4", "notes": ["x"]}]]}]},
    {"instruments": [{"pattern": [[{"subdivisions": -1, "notes": ["x"]}]]}]},
    {"instruments": [{"pattern": [[{"subdivisions": 4, "notes": 9}]]}]},
    {"instruments": [{"iconSvg": ["lista"]}]},
    {"instruments": [{}], "measuresConfig": 3},
    {"instruments": [{}], "measuresConfig": {"0": "4/4"}},
    {"instruments": [{}], "measuresConfig": [None, "4/4"]},
    {"instruments": [{}], "measuresConfig": [{"timeSignature": ["4/4"]}]},
    {"instruments": [{}], "timeSignature": {"a": 1}},
    {"instruments": [{}], "measuresCount": "3"},
    {"instruments": [{}], "measuresCount": -2},
    {"instruments": [{}], "bpm": "rápido"},
    {"instruments": [{}], "bpm": [1]},
    {"instruments": [{}], "bpm": float("inf")},
])
def test_partitura_malformada_nao_lanca_excecao(dados):
    meta = get_arrangement_meta(dados)
    assert meta["compassos"] >= 1 and isinstance(meta["bpm"], int)
    render_score_preview(dados)
