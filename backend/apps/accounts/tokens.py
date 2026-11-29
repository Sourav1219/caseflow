"""Refresh-token helpers shared by auth views and the patient portal logins."""
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from .models import User


def blacklist_all_tokens(user: User) -> None:
    """Invalidate every refresh token the user holds (log out all sessions)."""
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)
