"""A sign-in limit for the Django admin's own login page, like the API's (5 a minute per address).

Django's admin login has no limit of its own, and the admin can open every record, so guessing its
password must be slow. The address is worked out the same way as for the API throttles (NUM_PROXIES).
"""
from collections.abc import Callable
from functools import wraps
from typing import Any

from django.core.cache import cache
from django.http import HttpRequest, HttpResponse
from rest_framework.throttling import BaseThrottle

ATTEMPTS = 5
WINDOW_SECONDS = 60


def limit_admin_login(view: Callable[..., HttpResponse]) -> Callable[..., HttpResponse]:
    """Wrap AdminSite.login: the sixth POST within a minute from one address gets 429."""

    @wraps(view)
    def wrapped(request: HttpRequest, *args: Any, **kwargs: Any) -> HttpResponse:
        if request.method == "POST":
            key = f"admin-login:{BaseThrottle().get_ident(request)}"
            cache.add(key, 0, WINDOW_SECONDS)
            try:
                attempts = cache.incr(key)
            except ValueError:  # expired between add and incr
                cache.set(key, 1, WINDOW_SECONDS)
                attempts = 1
            if attempts > ATTEMPTS:
                return HttpResponse("Too many sign-in attempts. Wait a minute, then try again.",
                                    status=429, content_type="text/plain")
        return view(request, *args, **kwargs)

    return wrapped
