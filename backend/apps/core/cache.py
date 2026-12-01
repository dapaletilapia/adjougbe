"""Cache des réponses publiques et invalidation automatique.

Redis quand `REDIS_URL` (ou `KV_URL`) est défini, mémoire du processus sinon (voir settings.CACHES).
Les réponses des pages publiques sont gardées pour les visiteurs non connectés ; toute modification
d'un contenu (œuvre, article, formation, réglages…) change la « version du contenu » et périme
d'un coup toutes les réponses en cache, sans avoir à les lister.
"""
from functools import wraps

from django.core.cache import cache
from rest_framework.response import Response

VERSION_KEY = "content:version"


def content_version() -> int:
    v = cache.get(VERSION_KEY)
    if v is None:
        v = 1
        cache.set(VERSION_KEY, v, None)
    return v


def bump_content_version(*_args, **_kwargs):
    try:
        cache.incr(VERSION_KEY)
    except ValueError:  # clé absente (cache vidé) : on repart d'une nouvelle version
        cache.set(VERSION_KEY, 2, None)


def _key(request) -> str:
    return f"pub:{content_version()}:{request.get_full_path()}"


def public_cache(ttl: int = 60):
    """Décorateur de vue (fonction) : réponse en cache pour les visiteurs non connectés."""
    def deco(fn):
        @wraps(fn)
        def wrapper(request, *args, **kwargs):
            if request.method != "GET" or request.user.is_authenticated:
                return fn(request, *args, **kwargs)
            key = _key(request)
            data = cache.get(key)
            if data is not None:
                return Response(data, headers={"X-Cache": "HIT"})
            resp = fn(request, *args, **kwargs)
            if resp.status_code == 200:
                cache.set(key, resp.data, ttl)
            return resp
        return wrapper
    return deco


class PublicCacheMixin:
    """Même chose pour les vues génériques DRF (liste, détail)."""
    public_cache_ttl = 60

    def get(self, request, *args, **kwargs):
        if request.user.is_authenticated:
            return super().get(request, *args, **kwargs)
        key = _key(request)
        data = cache.get(key)
        if data is not None:
            return Response(data, headers={"X-Cache": "HIT"})
        resp = super().get(request, *args, **kwargs)
        if resp.status_code == 200:
            cache.set(key, resp.data, self.public_cache_ttl)
        return resp
