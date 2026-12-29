import asyncio
import ipaddress
import logging
import re
import socket
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

import httpx

logger = logging.getLogger(__name__)

URL_PATTERN = re.compile(r"https?://[^\s<>()\"']+", re.IGNORECASE)
MAX_FETCH_BYTES = 512_000
MAX_PAGE_CHARS = 10_000


class _ReadableHtmlParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self._in_title = False
        self.title_parts: list[str] = []
        self.text_parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        lower = tag.lower()
        if lower in {"script", "style", "noscript", "svg", "iframe"}:
            self._skip_depth += 1
        elif lower == "title":
            self._in_title = True

    def handle_endtag(self, tag: str) -> None:
        lower = tag.lower()
        if lower in {"script", "style", "noscript", "svg", "iframe"} and self._skip_depth > 0:
            self._skip_depth -= 1
        elif lower == "title":
            self._in_title = False
        elif lower in {"p", "div", "br", "li", "h1", "h2", "h3", "h4", "tr", "article", "section"}:
            self.text_parts.append("\n")

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0:
            return
        cleaned = data.strip()
        if not cleaned:
            return
        if self._in_title:
            self.title_parts.append(cleaned)
        else:
            self.text_parts.append(cleaned)


def extract_urls(text: str, limit: int = 2) -> list[str]:
    found: list[str] = []
    seen: set[str] = set()
    for match in URL_PATTERN.findall(text):
        cleaned = match.rstrip(".,;:!?)")
        if cleaned not in seen:
            seen.add(cleaned)
            found.append(cleaned)
            if len(found) >= limit:
                break
    return found


def _is_ip_public(raw_ip: str) -> bool:
    try:
        addr = ipaddress.ip_address(raw_ip.split("%")[0])
        return bool(
            addr.is_global
            and not addr.is_private
            and not addr.is_loopback
            and not addr.is_link_local
            and not addr.is_multicast
            and not addr.is_reserved
        )
    except ValueError:
        return False


def _validate_public_url(url: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        return False
    host = (parsed.hostname or "").strip().lower()
    if not host or host in {"localhost", "127.0.0.1", "0.0.0.0", "::1"}:
        return False
    if host.endswith(".local") or host.endswith(".internal"):
        return False
    try:
        infos = socket.getaddrinfo(host, None)
    except OSError:
        return False
    ips = {info[4][0] for info in infos if info and info[4]}
    return bool(ips) and all(_is_ip_public(ip) for ip in ips)


async def fetch_webpage_text(url: str) -> dict[str, str] | None:
    is_safe = await asyncio.to_thread(_validate_public_url, url)
    if not is_safe:
        return None

    headers = {"User-Agent": "HarshaAI-URLReader/1.0"}
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=False) as client:
            current_url = url
            response = None
            for _ in range(3):
                response = await client.get(current_url, headers=headers)
                if response.is_redirect:
                    next_loc = response.headers.get("location")
                    if not next_loc:
                        return None
                    next_url = urljoin(current_url, next_loc)
                    if not await asyncio.to_thread(_validate_public_url, next_url):
                        return None
                    current_url = next_url
                    continue
                break

            if response is None or response.status_code >= 400:
                return None

            raw_bytes = response.content[:MAX_FETCH_BYTES]
            ctype = (response.headers.get("content-type") or "").lower()
            if "text/html" in ctype or "application/xhtml" in ctype:
                html_text = raw_bytes.decode("utf-8", errors="ignore")
                parser = _ReadableHtmlParser()
                parser.feed(html_text)
                title = " ".join(parser.title_parts).strip()[:160] or current_url
                body = re.sub(r"\n{3,}", "\n\n", " ".join(parser.text_parts).replace(" \n ", "\n"))
                body = re.sub(r"[ \t]{2,}", " ", body).strip()
                return {
                    "url": current_url,
                    "title": title,
                    "content": body[:MAX_PAGE_CHARS],
                }
            if "text/" in ctype or "application/json" in ctype:
                plain = raw_bytes.decode("utf-8", errors="ignore").strip()
                return {
                    "url": current_url,
                    "title": current_url,
                    "content": plain[:MAX_PAGE_CHARS],
                }
    except Exception as exc:
        logger.warning("URL fetch failed for %s: %s", url, exc)
    return None


async def fetch_urls_from_text(text: str, limit: int = 2) -> list[dict[str, str]]:
    urls = extract_urls(text, limit=limit)
    if not urls:
        return []
    results = await asyncio.gather(*(fetch_webpage_text(url) for url in urls))
    return [item for item in results if item and item.get("content")]
