"""Prueba de lectura con límite bajo para la API de demostración."""

import os
from urllib.parse import urlsplit

from locust import HttpUser, LoadTestShape, between, task
from locust.exception import StopUser


LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


class DemoStudentApiUser(HttpUser):
    """Simula un alumno leyendo endpoints sin modificar datos."""

    host = os.environ.get("LOCUST_HOST", "http://127.0.0.1:8000").rstrip("/")
    wait_time = between(2, 4)

    def on_start(self):
        parsed_host = urlsplit(self.host)
        if parsed_host.scheme not in ("http", "https") or not parsed_host.hostname:
            raise StopUser("LOCUST_HOST debe ser una URL HTTP o HTTPS.")
        is_local = parsed_host.hostname.lower() in LOCAL_HOSTS
        remote_opt_in = os.environ.get("LOAD_TEST_ALLOW_REMOTE", "").lower()
        if not is_local and remote_opt_in not in ("1", "true"):
            raise StopUser(
                "Para una API remota, confirma que es tuya con "
                "LOAD_TEST_ALLOW_REMOTE=true."
            )

        email = os.environ.get("LOAD_TEST_EMAIL", "").strip()
        password = os.environ.get("LOAD_TEST_PASSWORD", "")
        if not email or not password:
            raise StopUser(
                "Define LOAD_TEST_EMAIL y LOAD_TEST_PASSWORD para la cuenta de prueba."
            )

        with self.client.get(
            "/api/usuarios/csrf/",
            name="GET /api/usuarios/csrf/",
            catch_response=True,
        ) as response:
            if response.status_code != 200:
                response.failure(f"El endpoint CSRF respondió {response.status_code}.")
                raise StopUser()
            try:
                csrf_payload = response.json()
            except ValueError:
                csrf_payload = None
            csrf_token = (
                csrf_payload.get("csrfToken")
                if isinstance(csrf_payload, dict)
                else None
            )
            if not csrf_token:
                response.failure("La respuesta CSRF no contiene csrfToken.")
                raise StopUser()

        with self.client.post(
            "/api/usuarios/login/",
            json={"email": email, "password": password},
            headers={"X-CSRFToken": csrf_token},
            name="POST /api/usuarios/login/",
            catch_response=True,
        ) as response:
            if response.status_code != 200:
                response.failure(f"El inicio de sesión respondió {response.status_code}.")
                raise StopUser()

    @task(4)
    def list_assignments(self):
        self.client.get("/api/asignaturas/", name="GET /api/asignaturas/")

    @task(4)
    def list_resources(self):
        self.client.get("/api/recursos/", name="GET /api/recursos/")

    @task(2)
    def list_favorites(self):
        self.client.get("/api/favoritos/", name="GET /api/favoritos/")

    @task(2)
    def list_history(self):
        self.client.get("/api/historial/", name="GET /api/historial/")

    @task(1)
    def read_profile(self):
        self.client.get("/api/usuarios/me/", name="GET /api/usuarios/me/")


class ConservativeDemoLoadShape(LoadTestShape):
    """Limita la prueba a 10 usuarios virtuales durante un máximo de 150 s."""

    stages = (
        (30, 2, 1),
        (90, 5, 1),
        (150, 10, 1),
    )

    def tick(self):
        run_time = self.get_run_time()
        for duration, user_count, spawn_rate in self.stages:
            if run_time < duration:
                return user_count, spawn_rate
        return None
