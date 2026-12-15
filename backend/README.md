# Backend de Videoteca

## Requisitos

- Python 3.10 o posterior.
- MySQL Community Server para ejecutar el proyecto con MySQL.

## Instalar dependencias

Desde esta carpeta, activa el entorno virtual y sincroniza las dependencias:

```powershell
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

En Windows, Django usa PyMySQL al seleccionar MySQL para evitar problemas de
TLS del conector nativo. En Linux, incluido Render, se conserva `mysqlclient`.

## Base de datos local

Por defecto, Django utiliza SQLite en `db.sqlite3`. No se necesita un servidor
de base de datos para ejecutar las pruebas:

```powershell
python manage.py check
python manage.py test
```

Para usar MySQL, primero crea una base de datos vacía en MySQL Community Server.
En la misma terminal de PowerShell donde ejecutarás Django, define las variables
de conexión:

```powershell
$env:DB_ENGINE = "mysql"
$env:DB_NAME = "videoteca"
$env:DB_USER = "tu_usuario"
$env:DB_PASSWORD = "tu_contraseña"
$env:DB_HOST = "127.0.0.1"
$env:DB_PORT = "3306"
```

Si omites `DB_HOST` y `DB_PORT`, se usan `127.0.0.1` y `3306`. El nombre, el
usuario y la contraseña deben estar definidos al seleccionar MySQL. No guardes
contraseñas reales en este archivo ni en Git.

Comprueba la conexión y aplica las migraciones a la base seleccionada:

```powershell
python manage.py check
python manage.py migrate
```

Para volver a SQLite en esa terminal:

```powershell
$env:DB_ENGINE = "sqlite"
```

## Conexión con el frontend

En desarrollo, el backend permite por defecto el origen local de Vite,
`http://localhost:5173`. Para otros orígenes, configura `FRONTEND_ORIGINS` con
los orígenes exactos del frontend, separados por comas y sin rutas:

```powershell
$env:FRONTEND_ORIGINS = "http://localhost:5173,https://videoteca.example"
```

La lista se aplica tanto a CORS como a los orígenes de confianza de CSRF. Las
solicitudes del frontend deben incluir credenciales para mantener la sesión
Django. No uses `*` como origen permitido; configura la URL pública exacta en
el entorno del despliegue.

En Vercel, `Frontend/vercel.json` reenvía `/api/*` al servicio de Render y el
cliente usa rutas del mismo origen para que el navegador envíe las cookies de
sesión y CSRF incluso si bloquea cookies de terceros. No configures
`VITE_API_URL` en el entorno de producción de Vercel; en desarrollo local sí
puedes usarla para apuntar al backend. Cada deployment de preview de Vercel
puede tener un origen distinto: agrega su URL HTTPS exacta a `FRONTEND_ORIGINS`
en Render si necesitas probar operaciones de escritura desde ese preview. Si no,
Django puede rechazar el guardado con un error CSRF aunque la aplicación cargue.

## Preparación para producción en Render

El backend está preparado para desplegarse como un servicio web de Render con
una base de datos MySQL-compatible y archivos en Cloudflare R2. Define en el
entorno de Render las variables siguientes; no las guardes en el repositorio:

La ruta raíz `/` muestra una página pública con el estado HTTP del servicio y
enlaces a `/api/` y `/admin/`. Esta comprobación no valida la conexión a la base
de datos.

- `DJANGO_DEBUG=False` y `SECRET_KEY` con una clave aleatoria generada fuera de
  Git.
- `ALLOWED_HOSTS` con los dominios públicos adicionales, si corresponde.
  Render añade automáticamente `RENDER_EXTERNAL_HOSTNAME`.
- `FRONTEND_ORIGINS` con el origen exacto de Vercel, por ejemplo
  `https://videoteca.example`, sin rutas.
- `DB_ENGINE=mysql`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` y
  `DB_SSL_CA`, con los datos de conexión y la ruta al certificado CA. Django
  verifica el certificado y la identidad del servidor. TiDB Cloud Starter usa
  certificados de Let's Encrypt; en Windows puedes usar el PEM de ISRG Root X1,
  y en Render Linux suele estar disponible el bundle del sistema en
  `/etc/ssl/certs/ca-certificates.crt`.
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y
  `R2_BUCKET_NAME`. El bucket se mantiene privado y Django entrega URLs firmadas
  para los archivos.

Para generar una clave localmente, ejecuta
`python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"`
y copia el resultado directamente al gestor de variables de Render, no a un
archivo versionado. En producción, Django exige una clave, hosts, origen del
frontend, conexión MySQL con TLS y credenciales R2; si falta alguno, el arranque
falla con un error explícito. Las cookies de sesión y CSRF usan HTTPS y
`SameSite=None` para permitir solicitudes desde el frontend desplegado.
`SECURE_HSTS_SECONDS` se deja en `0` hasta confirmar que el dominio público usa
HTTPS de forma permanente; después de esa comprobación puedes configurarlo en
Render. Mantén `SECURE_HSTS_INCLUDE_SUBDOMAINS` y `SECURE_HSTS_PRELOAD` apagados
salvo que controles y hayas verificado todos los subdominios.

Configura el directorio raíz del servicio como `backend`. Usa estos comandos
en Render:

```text
Build: pip install -r requirements.txt && python manage.py collectstatic --no-input
Start: python manage.py migrate --noinput && gunicorn config.wsgi:application --bind 0.0.0.0:$PORT
```

WhiteNoise sirve los archivos estáticos de Django; los videos y documentos
cargados, junto con las portadas de asignaturas, se guardan en R2, porque el
disco local de Render no es persistente. El navegador sube los archivos a la API
de Django; no se usa IndexedDB ni se conecta directamente al bucket.

Como el bucket es privado, Django entrega URLs firmadas para leer los archivos.
Configura CORS en R2 para permitir `GET` y `HEAD` desde el dominio exacto de
Vercel, permitir el encabezado `Range` y exponer `Accept-Ranges`,
`Content-Length`, `Content-Range`, `Content-Type` y `ETag`. Antes de la
demostración, comprueba login, cookies, reproducción de videos y descarga de
documentos desde el navegador publicado.

## Prueba de carga controlada

Locust prueba los endpoints de lectura con una cuenta de alumno. La simulación
usa como máximo 10 usuarios virtuales, aumenta gradualmente durante 150 segundos
y solo lee contenido; cada usuario crea una sesión al iniciar. Instala sus
dependencias opcionales:

```powershell
python -m pip install -r requirements-loadtest.txt
```

Inicia Django y crea los datos de demostración en una terminal. En otra,
configura `LOAD_TEST_EMAIL` como `alumno.demo@example.com` y
`LOAD_TEST_PASSWORD` con la misma contraseña que usaste para
`DEMO_STUDENT_PASSWORD`; crea la carpeta de resultados y ejecuta la prueba:

```powershell
New-Item -ItemType Directory -Force .\load-test-results | Out-Null
python -m locust -f loadtests\locustfile.py --headless --host http://127.0.0.1:8000 --html load-test-results\report.html --csv load-test-results\api
```

Por defecto solo se permite probar `localhost`. Para probar tu propio servicio
remoto, define `LOAD_TEST_ALLOW_REMOTE=true` y especifica su URL con `--host`.
No ejecutes la prueba contra servicios ajenos. Los resultados locales quedan en
`load-test-results/`, carpeta excluida de Git. Este escenario no comprueba CORS
ni el comportamiento de cookies en navegador; eso se valida con el frontend.

## Inicio de sesión y perfil de usuario

La API usa sesiones Django. Antes de cada solicitud que modifica datos, el
frontend obtiene un token desde `/api/usuarios/csrf/` y lo envía en el
encabezado `X-CSRFToken`, además de incluir credenciales para mantener la
sesión. El inicio de sesión, el registro, el cierre de sesión y las operaciones
autenticadas requieren ese token. Las rutas `/api/usuarios/session-login/` y
`/api/usuarios/session-logout/` son alias compatibles con los endpoints
`/api/usuarios/login/` y `/api/usuarios/logout/`.

El perfil se consulta en `/api/usuarios/me/`. La interfaz navegable de Django
REST Framework también está disponible para probar la API. Primero crea una
cuenta administradora:

```powershell
python manage.py createsuperuser
```

Inicia el servidor y abre `http://127.0.0.1:8000/api-auth/login/` para iniciar
sesión; el acceso directo redirige a la raíz navegable `/api/`. Luego visita
`http://127.0.0.1:8000/api/usuarios/me/` para ver el perfil de la cuenta
autenticada. Las solicitudes anónimas no pueden consultar ese endpoint. La
respuesta incluye el correo, nombre, apellido y rol; no expone la contraseña ni
los permisos internos de Django.

El API Root también ofrece `/api/usuarios/`, un listado paginado y de solo
lectura accesible únicamente para cuentas con el rol de aplicación `admin`.
Devuelve solo ID, correo, nombre, apellido y rol; no permite consultar cuentas
individuales por esta ruta ni expone contraseñas o permisos internos.
El panel administrativo puede crear, cambiar el rol, editar correo y nombre,
restablecer contraseña o eliminar una cuenta mediante `/api/usuarios/manage/`
y `/api/usuarios/manage/{id}/`. La contraseña es opcional al editar y se guarda
con los validadores y el hash de Django; los demás usuarios deberán iniciar
sesión de nuevo después de un cambio de contraseña.

## Datos de demostración

Después de aplicar las migraciones, puedes crear cuentas de alumno y profesor,
una asignatura publicada con unidad, recurso y pop-up, además de un favorito y
una visita de ejemplo:

```powershell
python manage.py migrate
python manage.py seed_demo_data
```

La primera ejecución requiere las variables de entorno
`DEMO_STUDENT_PASSWORD` y `DEMO_PROFESSOR_PASSWORD`. Las cuentas usan por defecto
`alumno.demo@example.com` y `profesor.demo@example.com`; puedes cambiar esos
correos con `DEMO_STUDENT_EMAIL` y `DEMO_PROFESSOR_EMAIL`. Las contraseñas deben
cumplir los validadores de Django. Configúralas directamente en el entorno local
o en el proveedor de despliegue; no las agregues a Git, al README ni a archivos
de ejemplo.

El comando es idempotente: actualizará el contenido de demostración sin
duplicarlo y no cambiará las contraseñas de cuentas que ya existan. Las
contraseñas solo se requieren al crear cada cuenta. El usuario profesor no
recibe acceso al panel Django Admin; para ello se necesita una cuenta de
personal autorizada creada mediante `createsuperuser`.

## Permisos por rol

Las clases `IsProfessorOrAreaTeacher` e `IsApplicationAdmin` de
`usuarios.permissions` permiten reutilizar los roles al proteger futuras vistas
de la API. El rol `admin` tiene acceso a endpoints de la API que acepten estas
clases; el acceso al panel Django Admin sigue dependiendo de `is_staff`.
Profesores y profesores de área comparten el permiso para operaciones de
contenido, limitado a sus propias asignaturas. Los alumnos no reciben permiso
para modificar asignaturas ni unidades.

## Asignaturas

Las asignaturas tienen un profesor propietario, título, descripción, URL
opcional de portada, estado de publicación y un campo heredado de alumnos inscritos.
Los profesores de área pueden crear y gestionar sus propias asignaturas; el
rol `admin` puede gestionar todas. Los profesores pueden consultar las
asignaturas que tienen asignadas, pero no crearlas, editarlas ni eliminarlas.
Todos los alumnos pueden ver todas las asignaturas publicadas, sin importar el
campo heredado `enrolled_students`. La API
ofrece el CRUD en
`/api/asignaturas/` y la interfaz navegable de DRF permite probarlo tras iniciar
sesión. El listado permite buscar por título o descripción con `?search=texto`,
filtrar el estado con `?published=true` o `?published=false`, ordenar por título
o fecha con `?ordering=title` o `?ordering=-created_at`, y paginar con
`?page=2&page_size=10`. La página predeterminada contiene 10 resultados y el
tamaño solicitado se limita a 100.

## Unidades

Las unidades pertenecen a una asignatura y se administran desde rutas anidadas:
`/api/asignaturas/{id}/unidades/` lista o crea unidades y
`/api/asignaturas/{id}/unidades/{unidad_id}/` consulta, edita o elimina una.
Profesores y profesores de área solo pueden gestionar unidades de sus
asignaturas. Todos los alumnos pueden consultarlas cuando la asignatura está
publicada. La asignatura asociada se toma de la ruta para impedir mover una
unidad a otra asignatura modificando la solicitud.

## Recursos, documentos y comentarios

Los comentarios directos de una asignatura se guardan en
`/api/asignaturas/{id}/comentarios/`. El endpoint permite listar y crear
comentarios y respuestas para usuarios autenticados que tengan acceso a la
asignatura; las respuestas deben pertenecer al mismo hilo. Los comentarios de
recursos se mantienen en `/api/comentarios/`.

La app `recursos` relaciona cada recurso con una unidad y con el usuario que lo
creó. Conserva los campos de visibilidad, borrador y tramo de reproducción del
frontend. El video puede ser un archivo subido o una URL externa. Los videos y
documentos subidos se guardan en el almacenamiento configurado: R2 en
producción y `media/` durante el desarrollo local; la base de datos conserva la
ruta del objeto.

El editor acepta videos fuente de hasta 250 MB y los convierte en el navegador
a WebM. La API solo acepta la salida WebM, comprueba su encabezado de contenedor
y limita el archivo recibido a 300 MB. Los documentos adjuntos se limitan a
25 MB; la API contrasta la extensión y el contenido para PDF, Office, texto,
PNG y JPEG. Estas validaciones del servidor son obligatorias aunque se omita el
frontend.

Cada recurso puede tener documentos/materiales adjuntos como archivos subidos
o enlaces externos, y comentarios con respuestas. En desarrollo, Django guarda
los archivos bajo `media/`; esa carpeta no se incluye en Git. En producción, el
almacenamiento predeterminado es Cloudflare R2.

La API registra estos endpoints en el API Root:

- `/api/recursos/`: profesores y profesores de área pueden crear y gestionar
  recursos de sus propias asignaturas; el rol `admin` puede gestionar todos.
  Los alumnos pueden consultar los recursos visibles de todas las asignaturas
  publicadas; los ocultos y borradores siguen restringidos. El listado permite
  filtrar por asignatura con `?asignatura={id}` o por unidad con `?unidad={id}`;
  los filtros respetan los permisos y la visibilidad del usuario.
- `/api/popups/`: permite listar y gestionar los pop-ups de los recursos
  accesibles; se puede filtrar por recurso con `?recurso={id}`. Los profesores
  propietarios y `admin` pueden modificarlos. La API valida duración, posición,
  asociación del material y solapamientos temporales.
- `/api/favoritos/`: permite listar, guardar y eliminar favoritos de asignaturas,
  unidades y recursos. Cada usuario solo consulta y elimina los suyos; la API
  comprueba que el contenido esté disponible para su rol y genera los títulos y
  enlaces desde los datos guardados.
- `/api/historial/`: permite listar las últimas 10 visitas y registrar una nueva
  visita a una asignatura, unidad o recurso accesible. El historial es privado
  por usuario, actualiza la fecha si se vuelve a visitar el mismo destino y
  descarta los destinos menos recientes cuando supera el límite de 10.
- `/api/documentos/`: gestión de archivos y enlaces de apoyo asociados a un
  recurso accesible; la edición corresponde al profesor propietario o al rol
  `admin`.
- `/api/comentarios/`: usuarios autenticados pueden comentar o responder en
  recursos accesibles. Cada usuario puede editar o eliminar sus comentarios;
  el profesor propietario y `admin` también pueden moderarlos.

Los archivos de video, documentos y portadas se envían como `multipart/form-data`.
Un recurso o documento admite un archivo subido o una URL externa, pero no ambos a
la vez. Las respuestas a comentarios deben pertenecer al mismo recurso.
