"""Small request helpers."""
import ipaddress

from rest_framework.request import Request
from rest_framework.throttling import BaseThrottle


def client_ip(request: Request) -> str | None:
    """Real client IP, honouring REST_FRAMEWORK["NUM_PROXIES"] (TRUSTED_PROXY_COUNT) like the throttle does."""
    ident = BaseThrottle().get_ident(request)
    try:
        return str(ipaddress.ip_address(ident.strip()))
    except ValueError:
        return None
