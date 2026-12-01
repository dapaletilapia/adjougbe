class PublicAssetCacheMiddleware:
    """Images et réglages publics : cachables par le CDN de Vercel.

    La session (lue par les middlewares d'authentification) ajoute « Vary: Cookie », ce qui empêche
    le CDN de garder ces réponses : chaque couverture repassait par Python et la base (≈ 0,5 s).
    Pour ces chemins, le contenu ne dépend pas du visiteur : on retire Vary et Set-Cookie.
    """

    PATHS = ("/media/", "/static/")

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        resp = self.get_response(request)
        if request.method == "GET" and resp.status_code == 200 and request.path.startswith(self.PATHS):
            for h in ("Vary", "Set-Cookie"):
                if h in resp:
                    del resp[h]
            resp.cookies.clear()
        return resp
