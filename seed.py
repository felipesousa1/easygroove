import os
import secrets

from sqlmodel import Session, select, SQLModel
from app.auth.security import get_password_hash
from app.database import engine
from app.models.domain import User, Collection, Arrangement

# Toques de um compasso 4/4, um tempo por linha: "x" são os toques do instrumento e None é pausa
def _padrao(*toques, compassos=3):
    """Padrão no formato do editor: compasso > tempo ({subdivisions, notes}). Só o primeiro compasso tem notas."""
    primeiro = list(toques) or [None] * 16
    notas = [primeiro] + [[None] * 16 for _ in range(compassos - 1)]
    return [[{"subdivisions": 4, "notes": compasso[t:t + 4]} for t in range(0, 16, 4)] for compasso in notas]


def _instrumento(chave, nome, volume, toques_disponiveis, padrao):
    return {
        "id": chave,
        "name": nome,
        "iconSvg": f"assets/icons/inst-{chave}.svg",
        "volume": volume,
        "availableStrokes": toques_disponiveis,
        "pattern": padrao,
    }


_ = None
A, F, R, S = "pele-aberto", "fantasma", "rimshot", "slap"
CF, CT = "chocalho-frente", "chocalho-tras"

SAMPLE_SCORE_STATE = {
    "title": "Bossa Nova Principal",
    "bpm": 120,
    "timeSignature": "4/4",
    "measuresCount": 3,
    "measuresConfig": [{"timeSignature": "4/4"} for _i in range(3)],
    "instruments": [
        _instrumento("surdo1", "Surdo 1ª", 80, ["pele-aberto", "abafado"], _padrao(
            A, _, _, _,  _, _, _, _,  A, _, _, _,  _, _, _, _)),
        _instrumento("surdo2", "Surdo 2ª", 80, ["pele-aberto", "abafado"], _padrao(
            _, _, _, _,  A, _, _, _,  _, _, _, _,  A, _, _, _)),
        _instrumento("surdo3", "Surdo 3ª", 80, ["pele-aberto", "abafado", "mao", "aro", "corpo"], _padrao(
            A, _, _, _,  A, _, A, _,  A, _, _, _,  A, A, _, A)),
        _instrumento("caixa", "Caixa", 83,
                     ["pele-aberto", "fantasma", "rimshot-fraco", "rimshot-forte", "rufo", "aro"], _padrao(
            A, F, F, A,  F, F, F, F,  A, F, F, F,  A, F, F, F)),
        _instrumento("repique", "Repique", 80,
                     ["pele-aberto", "borda", "rimshot", "slap", "rufo", "aro", "corpo"], _padrao(
            *[A, A, R, S] * 4)),
        _instrumento("chocalho", "Chocalho", 100,
                     ["chocalho-frente", "chocalho-tras", "chocalho-frente-acentuado", "chocalho-tras-acentuado"],
                     _padrao(*[CF, CT] * 8)),
        _instrumento("tamborim", "Tamborim", 80, ["tamborim-chapado", "tamborim-ponta", "volta", "abafado"],
                     _padrao()),
    ],
}


def run_seed():
    # Garante que as tabelas existem antes de inserir
    SQLModel.metadata.create_all(engine)

    with Session(engine) as session:
        # Verifica se já existe o usuário mock
        existing_user = session.exec(select(User).where(User.username == "felipe")).first()
        if existing_user:
            print("Base já populada. Ignorando seed.")
            return

        # 1. Usuário de exemplo. A senha nunca é fixa: o seed também pode popular um banco de produção
        senha = os.getenv("EASYGROOVE_SEED_PASSWORD") or secrets.token_urlsafe(9)
        mock_user = User(
            username="felipe",
            email="felipe@easygroove.com",
            hashed_password=get_password_hash(senha)
        )
        session.add(mock_user)
        session.commit()
        session.refresh(mock_user)

        # 2. Coleção de exemplo
        mock_collection = Collection(
            name="Samba Enredo 2026",
            user_id=mock_user.id
        )
        session.add(mock_collection)
        session.commit()
        session.refresh(mock_collection)

        # 3. Arranjo 1 (Associado à coleção)
        arrangement_1 = Arrangement(
            name="Bossa Nova Principal",
            score_data=SAMPLE_SCORE_STATE,
            user_id=mock_user.id,
            collections=[mock_collection]
        )

        # 4. Arranjo 2 (Solto na raiz da biblioteca)
        score_state_samba = dict(SAMPLE_SCORE_STATE)
        score_state_samba["title"] = "Levada de Samba Raiz"
        arrangement_2 = Arrangement(
            name="Levada de Samba Raiz",
            score_data=score_state_samba,
            user_id=mock_user.id
        )

        session.add(arrangement_1)
        session.add(arrangement_2)
        session.commit()

        print("Seed executado com sucesso: 1 usuário, 1 coleção e 2 arranjos criados.")
        print(f"Entre com o usuário \"felipe\" e a senha: {senha}")


if __name__ == "__main__":
    run_seed()