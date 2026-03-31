from __future__ import annotations

import ipaddress
import re
import socket
from pathlib import Path
from urllib.parse import urlparse


_SAFE_COMPONENT_PATTERN = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_storage_component(value: str | None, default: str = "item", max_length: int = 80) -> str:
    cleaned = _SAFE_COMPONENT_PATTERN.sub("-", value or "").strip("-.")
    if not cleaned:
        cleaned = default
    return cleaned[:max_length]


def validate_http_url(url: str, *, allow_private: bool) -> str:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("Only http:// and https:// URLs are supported.")
    if not parsed.hostname:
        raise ValueError("URL host is required.")
    if parsed.username or parsed.password:
        raise ValueError("Embedded credentials in URL are not allowed.")
    _validate_hostname(parsed.hostname, allow_private=allow_private)
    return url


def validate_trusted_http_url(url: str, *, allow_private: bool = False) -> str:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("Trusted callback URL must use http:// or https://.")
    if not parsed.hostname:
        raise ValueError("Trusted callback URL must include a valid host.")
    if parsed.username or parsed.password:
        raise ValueError("Embedded credentials in trusted callback URLs are not allowed.")
    _validate_hostname(parsed.hostname, allow_private=allow_private)
    return url


def resolve_local_path(source: str, *, roots: tuple[Path, ...]) -> Path:
    candidate = Path(source).expanduser().resolve(strict=True)
    for root in roots:
        resolved_root = root.expanduser().resolve()
        try:
            candidate.relative_to(resolved_root)
            return candidate
        except ValueError:
            continue
    allowed = ", ".join(str(root) for root in roots)
    raise ValueError(f"Local file access outside allowed roots is not permitted. Allowed roots: {allowed}")


def _validate_hostname(hostname: str, *, allow_private: bool) -> None:
    addresses = _resolve_addresses(hostname)
    if allow_private:
        return
    for address in addresses:
        ip = ipaddress.ip_address(address)
        if any(
            (
                ip.is_private,
                ip.is_loopback,
                ip.is_link_local,
                ip.is_multicast,
                ip.is_reserved,
                ip.is_unspecified,
            )
        ):
            raise ValueError(f"Private or unsafe network targets are not allowed: {hostname}")


def _resolve_addresses(hostname: str) -> set[str]:
    try:
        infos = socket.getaddrinfo(hostname, None, proto=socket.IPPROTO_TCP)
    except socket.gaierror as exc:
        raise ValueError(f"Unable to resolve host: {hostname}") from exc
    return {info[4][0] for info in infos}
