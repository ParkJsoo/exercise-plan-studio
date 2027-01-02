"""Loopback check for the local report reader."""
from ipaddress import ip_address


def local(host: str | None) -> bool:
    if host == "localhost":
        return True
    try:
        return ip_address(host).is_loopback
    except ValueError:
        return False
