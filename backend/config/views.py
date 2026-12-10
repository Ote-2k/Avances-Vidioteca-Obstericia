from django.http import HttpResponse
from django.views.decorators.http import require_safe


@require_safe
def api_status(request):
    """Public landing page and lightweight HTTP status for the API service."""
    return HttpResponse(
        r"""<!doctype html>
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
          <section aria-labelledby="load-test-title">
            <h2 id="load-test-title">Prueba de carga con Locust</h2>
            <p>Ejecuta estos pasos contra tu backend local. La prueba usa hasta 10 usuarios virtuales durante 150 segundos.</p>
            <h3>Terminal 1: preparar los datos e iniciar Django</h3>
            <pre style="white-space: pre-wrap; overflow-wrap: anywhere;"><code>cd backend
      .\.venv\Scripts\Activate.ps1
      python -m pip install -r requirements-loadtest.txt
      $env:DEMO_STUDENT_EMAIL = "alumno.demo@example.com"
      $env:DEMO_STUDENT_PASSWORD = "password"
      $env:DEMO_PROFESSOR_EMAIL = "profesor.demo@example.com"
      $env:DEMO_PROFESSOR_PASSWORD = "password"
      python manage.py migrate
      python manage.py seed_demo_data</code></pre>
            <p>Reemplaza <code>password</code> por una clave temporal que cumpla las reglas de Django; la palabra literal puede ser rechazada por ser débil. La contraseña del alumno debe ser la misma en ambas terminales. La contraseña del profesor solo se necesita si la cuenta docente de demostración aún no existe.</p>
            <p>Para asegurar que la clave del alumno coincida con Locust, restablécela después de crear los datos y antes de iniciar el servidor. Ejecuta este paso únicamente contra la base local, nunca contra producción:</p>
            <pre style="white-space: pre-wrap; overflow-wrap: anywhere;"><code>python manage.py shell -c "import os; from django.contrib.auth.password_validation import validate_password; from usuarios.models import User; u=User.objects.get(email='alumno.demo@example.com'); p=os.environ['DEMO_STUDENT_PASSWORD']; validate_password(p, u); u.set_password(p); u.save(update_fields=['password'])"</code></pre>
            <pre><code>python manage.py runserver 127.0.0.1:8000</code></pre>
            <h3>Terminal 2: ejecutar Locust</h3>
            <pre style="white-space: pre-wrap; overflow-wrap: anywhere;"><code>cd backend
      .\.venv\Scripts\Activate.ps1
      $env:LOAD_TEST_EMAIL = "alumno.demo@example.com"
      $env:LOAD_TEST_PASSWORD = "password"
      New-Item -ItemType Directory -Force .\load-test-results | Out-Null
      python -m locust -f loadtests\locustfile.py --headless --host http://127.0.0.1:8000 --html load-test-results\report.html --csv load-test-results\api</code></pre>
            <p>Sustituye <code>password</code> por la misma clave temporal del alumno y mantén abierta la Terminal 1. El informe queda en <code>backend\load-test-results\report.html</code>. No ejecutes una prueba remota salvo contra un servicio propio y autorizado.</p>
          </section>
  </main>
</body>
</html>""",
        content_type="text/html; charset=utf-8",
    )
