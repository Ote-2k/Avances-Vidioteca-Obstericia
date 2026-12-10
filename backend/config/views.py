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
    <section aria-labelledby="commands-title">
      <h2 id="commands-title">Comandos frecuentes</h2>
      <p>Backend (ejecutar desde la carpeta <code>backend</code>):</p>
      <pre><code>python manage.py help
python manage.py check
python manage.py migrate
python manage.py test</code></pre>
      <p>Frontend (ejecutar desde la carpeta <code>Frontend</code>):</p>
      <pre><code>npm.cmd run
npm.cmd test
npm.cmd run build</code></pre>
    </section>
  </main>
</body>
</html>""",
        content_type="text/html; charset=utf-8",
    )
