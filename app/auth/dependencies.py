from typing import Optional
from fastapi import Cookie, Depends, HTTPException, status
from sqlmodel import Session

from app.auth.security import decode_access_token
from app.database import get_session
from app.models.domain import User


def get_user_from_cookie(
    access_token: Optional[str] = Cookie(default=None),
    session: Session = Depends(get_session),
) -> Optional[User]:
    """Usuário do cookie HTTP-Only access_token, ou None (para páginas que aceitam visitantes)."""
    if not access_token:
        return None

    # Trata o prefixo 'Bearer ' caso exista no valor do cookie
    token_str = access_token
    if access_token.startswith("Bearer "):
        token_str = access_token.split(" ")[1]

    payload = decode_access_token(token_str)
    if not payload:
        return None

    user_id: Optional[str] = payload.get("sub")
    if not user_id:
        return None

    return session.get(User, int(user_id))


def get_current_user(user: Optional[User] = Depends(get_user_from_cookie)) -> User:
    """Igual ao get_user_from_cookie, mas exige o login."""
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciais de autenticação não fornecidas ou inválidas.",
        )
    return user
