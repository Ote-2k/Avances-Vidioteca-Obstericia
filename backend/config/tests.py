from django.test import TestCase


class ApiStatusPageTests(TestCase):
    def test_root_displays_public_service_status_and_links(self):
        response = self.client.get("/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "text/html; charset=utf-8")
        self.assertContains(response, "Videoteca UCEN API")
        self.assertContains(response, 'href="/api/"')
        self.assertContains(response, 'href="/admin/"')
        self.assertContains(response, "Comandos frecuentes")
        self.assertContains(response, "python manage.py test")
        self.assertContains(response, "npm.cmd test")
        self.assertContains(response, "Prueba de carga con Locust")
        self.assertContains(response, '$env:LOAD_TEST_PASSWORD = "password"')
        self.assertContains(response, "python -m locust -f loadtests")
        self.assertNotContains(response, "no verifica la conexión a la base de datos")

    def test_root_does_not_accept_post_requests(self):
        response = self.client.post("/")

        self.assertEqual(response.status_code, 405)
