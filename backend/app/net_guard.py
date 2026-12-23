"""SSRF guard: reject URLs that resolve to private / loopback / link-local /
metadata addresses. Used before the server makes any outbound HTTP request on
behalf of a user (webhooks, LLM provider base URLs, LMS, SSO).

Dos piezas:

* `assert_public_url` valida una URL y da un mensaje claro (al guardar una
  configuración, por ejemplo).
* `safe_client` es el cliente HTTP con el que se sale. Resuelve el host una sola
  vez y se conecta a ESA dirección: validar primero y dejar que el cliente
  resuelva de nuevo permitía que el DNS contestara otra cosa la segunda vez.
"""

import asyncio
import ipaddress
import socket
from urllib.parse import urlparse
from urllib.request import getproxies

import httpx

_NAT64 = ipaddress.ip_network("64:ff9b::/96")


class UnsafeUrlError(ValueError):
    pass


class UnsafeTargetError(UnsafeUrlError, httpx.ConnectError):
    """El destino resultó interno recién al conectar. También es un error de
    httpx: quien ya maneja «no se pudo conectar» maneja esto."""


def _is_blocked_ip(ip: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip.split("%", 1)[0])
    except ValueError:
        return True  # not a literal IP → treated by caller via resolution
    if addr.version == 6:
        # Una IPv4 envuelta en IPv6 vale lo que vale la IPv4.
        if addr.ipv4_mapped:
            addr = addr.ipv4_mapped
        elif addr in _NAT64:
            addr = ipaddress.ip_address(int(addr) & 0xFFFFFFFF)
    # `is_global` deja afuera las privadas, loopback, link-local (169.254/16,
    # metadata de la nube), reservadas y la 100.64/10 de los proveedores.
    return not addr.is_global or addr.is_multicast or addr.is_reserved


def _public_addresses(host: str, port: int) -> list[str]:
    """Las direcciones de `host`, o UnsafeUrlError si ALGUNA es interna."""
    host_l = host.lower().rstrip(".")
    if host_l == "localhost" or host_l.endswith(".localhost") or host_l.endswith(".internal"):
        raise UnsafeUrlError("Host no permitido")
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except (socket.gaierror, UnicodeError):
        raise UnsafeUrlError("No se pudo resolver el host")
    ips = list(dict.fromkeys(info[4][0] for info in infos))
    if not ips or any(_is_blocked_ip(ip) for ip in ips):
        raise UnsafeUrlError("La URL apunta a una dirección interna no permitida")
    return ips


def assert_public_url(url: str, *, require_https: bool = False) -> str:
    """Validate a user-supplied outbound URL. Raises UnsafeUrlError if the scheme
    is wrong or the host resolves to a non-public address. Returns the url.

    Honors ENCUESTUM_ALLOW_PRIVATE_OUTBOUND (single-tenant self-host escape)."""
    parsed = urlparse((url or "").strip())
    if parsed.scheme not in ("http", "https"):
        raise UnsafeUrlError("La URL debe empezar con http:// o https://")
    if require_https and parsed.scheme != "https":
        raise UnsafeUrlError("La URL debe usar HTTPS")
    host = parsed.hostname
    if not host:
        raise UnsafeUrlError("URL sin host")
    from app.config import get_settings

    if get_settings().allow_private_outbound:
        return url  # trusted single-tenant instance
    _public_addresses(host, parsed.port or (443 if parsed.scheme == "https" else 80))
    return url


class _PinnedTransport(httpx.AsyncHTTPTransport):
    """Conecta a la dirección que se validó, conservando el nombre para el
    `Host` y para verificar el certificado."""

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        host = request.url.host
        port = request.url.port or (443 if request.url.scheme == "https" else 80)
        try:
            ips = await asyncio.to_thread(_public_addresses, host, port)
        except UnsafeUrlError as exc:
            raise UnsafeTargetError(str(exc)) from exc
        # IPv4 primero: muchos contenedores no tienen salida IPv6.
        ip = next((x for x in ips if ":" not in x), ips[0])
        request.extensions = {**request.extensions, "sni_hostname": host}
        request.url = request.url.copy_with(host=ip)
        return await super().handle_async_request(request)


def safe_client(**kwargs) -> httpx.AsyncClient:
    """`httpx.AsyncClient` para destinos que eligió un usuario. No sigue
    redirecciones salvo que se pida; cada una pasa por la misma validación."""
    from app.config import get_settings

    # Detrás de un proxy de salida el que resuelve y conecta es el proxy: ahí
    # queda sólo la validación previa de `assert_public_url`.
    if get_settings().allow_private_outbound or getproxies().get("https") or getproxies().get("http"):
        return httpx.AsyncClient(**kwargs)
    return httpx.AsyncClient(transport=_PinnedTransport(), **kwargs)
