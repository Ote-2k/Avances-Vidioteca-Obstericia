# Videoteca de Obstetricia

Plataforma web para organizar asignaturas, unidades y recursos educativos de
Obstetricia. La aplicación está compuesta por un frontend React/TypeScript y una
API Django REST.

## Arquitectura actual

- **Frontend:** React, TypeScript, Vite y React Router, dentro de `Frontend/`.
- **API:** Django REST Framework, dentro de `backend/`.
- **Autenticación:** sesiones Django con roles `alumno`, `profesor`,
  `profesor_area` y `admin`.
- **Datos:** SQLite por defecto en desarrollo; MySQL compatible con TiDB en
  despliegues configurados.
- **Archivos:** almacenamiento local en desarrollo y Cloudflare R2 cuando se
  configuran sus variables de entorno.

El frontend consume rutas como `/api/usuarios/login/`, `/api/asignaturas/` y
`/api/recursos/`. En Vercel, estas rutas se reenvían al backend manteniendo el
mismo origen del frontend, para que las cookies de sesión y CSRF no dependan de
cookies de terceros. No configures `VITE_API_URL` en Vercel. En desarrollo
local, puedes configurarla con el origen del backend (sin `/api`), como se
muestra a continuación.

Los archivos de Firebase que permanecen en el repositorio son legado del
prototipo anterior. El flujo activo de autenticación y datos usa la API Django.

## Ejecutar localmente

Desde la raíz, instala y ejecuta el backend en una terminal:

```powershell
python -m pip install -r backend\requirements.txt
python backend\manage.py migrate
python backend\manage.py runserver
```

En otra terminal, configura el frontend para hablar con el backend local y
arráncalo:

```powershell
$env:VITE_API_URL = "http://127.0.0.1:8000"
npm.cmd ci --prefix Frontend
npm.cmd --prefix Frontend run dev
```

Abre `http://localhost:5173/login`. La configuración local usa SQLite por
defecto. Para conectar MySQL/TiDB, preparar Render, configurar TLS y R2, o
ejecutar pruebas de carga, sigue [backend/README.md](./backend/README.md).

## Pruebas del frontend

Desde la raíz del proyecto, ejecuta las pruebas automatizadas de React y
TypeScript con:

```powershell
npm.cmd ci --prefix Frontend
npm.cmd --prefix Frontend test
```

La suite comprueba utilidades de validación y marcas de tiempo, la interacción
de respuestas a comentarios y las operaciones del cliente de favoritos e
historial. No requiere una API desplegada: las solicitudes del servicio se
simulan para que cada prueba sea repetible. Para generar cobertura:

```powershell
npm.cmd --prefix Frontend run test:coverage
```

Estas pruebas no sustituyen las pruebas manuales de aceptación ni las pruebas
de carga descritas en el README del backend.

## Rutas principales

- `/login` y `/registro`: acceso y registro de estudiantes.
- `/alumno`: asignaturas publicadas y contenido visible.
- `/profesor`: gestión de asignaturas y recursos asignados.
- `/admin`: administración de usuarios y asignaturas.
- `/profesor/asignaturas/:id`: contenido de una asignatura.

El registro desde la interfaz crea usuarios con rol de estudiante. Para
administradores y profesores, consulta las instrucciones de gestión de usuarios
en el README del backend.
