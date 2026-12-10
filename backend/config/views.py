from django.http import HttpResponse
from django.views.decorators.http import require_safe


@require_safe
def api_status(request):
    """Public landing page and lightweight HTTP status for the API service."""
    return HttpResponse(
        """<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Videoteca UCEN API</title>
</head>
<body>
  <main>
    <h1>Videoteca UCEN API</h1>
    <p role="status">Servicio en línea.</p>
    <nav aria-label="Enlaces del servicio">
      <a href="/api/">Explorar la API</a>
      <a href="/admin/">Administración</a>
    </nav>
    <p>Esta página confirma que el servicio web responde; no verifica la conexión a la base de datos.</p>
  </main>
</body>
</html>""",
        content_type="text/html; charset=utf-8",
    )
