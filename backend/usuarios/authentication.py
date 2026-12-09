"""Autenticación de sesión sin bloqueo CSRF para peticiones desde Vercel."""

from rest_framework.authentication import SessionAuthentication


class CsrfExemptSessionAuthentication(SessionAuthentication):
    """Permite peticiones con cookie de sesión desde el frontend en Vercel."""

    def enforce_csrf(self, request):
        return
        