import json

from django.contrib.auth.models import AnonymousUser
from django.core.exceptions import FieldDoesNotExist
from django.test import Client, TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient, APIRequestFactory

from contenido.models import Asignatura

from .models import User
from .permissions import (
    CanViewProfessorDirectory,
    IsApplicationAdmin,
    IsProfessorOrAreaTeacher,
)


class UserManagerTests(TestCase):
    def test_create_user_uses_email_and_hashes_password(self):
        user = User.objects.create_user(
            email="alumna@EXAMPLE.COM",
            password="Clave-segura-123",
        )

        self.assertEqual(user.email, "alumna@example.com")
        self.assertEqual(user.role, User.Role.ALUMNO)
        self.assertTrue(user.check_password("Clave-segura-123"))
        self.assertNotEqual(user.password, "Clave-segura-123")
        self.assertEqual(User.USERNAME_FIELD, "email")
        with self.assertRaises(FieldDoesNotExist):
            User._meta.get_field("username")

    def test_create_user_accepts_profesor_de_area_role(self):
        user = User.objects.create_user(
            email="profesora@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR_AREA,
        )

        self.assertEqual(user.role, User.Role.PROFESOR_AREA)

    def test_create_user_requires_email(self):
        with self.assertRaisesMessage(ValueError, "El correo electrónico es obligatorio."):
            User.objects.create_user(email="", password="Clave-segura-123")

    def test_create_superuser_enables_admin_access(self):
        user = User.objects.create_superuser(
            email="admin@example.com",
            password="Clave-segura-123",
        )

        self.assertEqual(user.role, User.Role.ADMIN)
        self.assertTrue(user.is_staff)
        self.assertTrue(user.is_superuser)

    def test_create_superuser_rejects_non_staff_account(self):
        with self.assertRaisesMessage(ValueError, "Un superusuario debe tener is_staff=True."):
            User.objects.create_superuser(
                email="admin@example.com",
                password="Clave-segura-123",
                is_staff=False,
            )

    def test_create_superuser_rejects_non_superuser_account(self):
        with self.assertRaisesMessage(ValueError, "Un superusuario debe tener is_superuser=True."):
            User.objects.create_superuser(
                email="admin@example.com",
                password="Clave-segura-123",
                is_superuser=False,
            )


class UserAdminTests(TestCase):
    def setUp(self):
        self.admin_user = User.objects.create_superuser(
            email="admin@example.com",
            password="Clave-segura-123",
        )
        self.client.force_login(self.admin_user)

    def test_user_admin_lists_accounts(self):
        response = self.client.get(reverse("admin:usuarios_user_changelist"))

        self.assertEqual(response.status_code, 200)

    def test_user_admin_add_form_uses_email_and_role(self):
        response = self.client.get(reverse("admin:usuarios_user_add"))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'name="email"')
        self.assertContains(response, 'name="role"')
        self.assertContains(response, 'name="password1"')
        self.assertContains(response, 'name="password2"')

    def test_user_admin_can_create_account_with_selected_role(self):
        response = self.client.post(
            reverse("admin:usuarios_user_add"),
            {
                "email": "profesora@example.com",
                "role": User.Role.PROFESOR_AREA,
                "password1": "Clave-segura-123",
                "password2": "Clave-segura-123",
            },
        )

        self.assertEqual(response.status_code, 302)
        user = User.objects.get(email="profesora@example.com")
        self.assertEqual(user.role, User.Role.PROFESOR_AREA)
        self.assertTrue(user.check_password("Clave-segura-123"))
        self.assertFalse(user.is_staff)


class UserProfileApiTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="alumna@example.com",
            password="Clave-segura-123",
            first_name="Ana",
            last_name="Ejemplo",
        )
        self.profile_url = reverse("usuarios:current-user")

    def test_anonymous_user_cannot_access_profile(self):
        response = self.client.get(self.profile_url)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_authenticated_user_can_read_own_profile(self):
        self.client.force_login(self.user)

        response = self.client.get(self.profile_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.json(),
            {
                "id": self.user.pk,
                "email": "alumna@example.com",
                "first_name": "Ana",
                "last_name": "Ejemplo",
                "role": User.Role.ALUMNO,
            },
        )
        self.assertNotIn("password", response.json())
        self.assertNotIn("is_staff", response.json())
        self.assertNotIn("is_superuser", response.json())

    def test_profile_is_read_only(self):
        self.client.force_login(self.user)

        response = self.client.post(self.profile_url, {"role": User.Role.ADMIN})

        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, User.Role.ALUMNO)

    def test_browsable_api_login_route_is_available(self):
        response = self.client.get(reverse("rest_framework:login"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_api_login_redirects_to_api_root_instead_of_missing_profile_page(self):
        response = self.client.post(
            reverse("rest_framework:login"),
            {
                "username": self.user.email,
                "password": "Clave-segura-123",
            },
            follow=True,
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.redirect_chain, [("/api/", 302)])
        self.assertContains(response, "asignaturas")


class SessionAuthApiTests(TestCase):
    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.user = User.objects.create_user(
            email="alumna@example.com",
            password="Clave-segura-123",
            first_name="Ana",
            last_name="Ejemplo",
        )
        self.csrf_url = reverse("usuarios:csrf")
        self.login_url = reverse("usuarios:session-login")
        self.logout_url = reverse("usuarios:session-logout")
        self.profile_url = reverse("usuarios:current-user")

    def get_csrf_token(self):
        response = self.client.get(self.csrf_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("csrftoken", response.cookies)
        return response.json()["csrfToken"]

    def post_json(self, url, payload, csrf_token=None):
        headers = {}
        if csrf_token:
            headers["HTTP_X_CSRFTOKEN"] = csrf_token
        return self.client.post(
            url,
            data=json.dumps(payload),
            content_type="application/json",
            **headers,
        )

    def test_csrf_endpoint_returns_token_and_sets_cookie(self):
        response = self.client.get(self.csrf_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.json()["csrfToken"])
        self.assertIn("csrftoken", response.cookies)

    def test_login_requires_csrf_token(self):
        response = self.post_json(
            self.login_url,
            {"email": self.user.email, "password": "Clave-segura-123"},
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_registration_requires_csrf_token(self):
        response = self.post_json(
            reverse("usuarios:register"),
            {
                "name": "Nueva Alumna",
                "email": "nueva@example.com",
                "password": "Clave-segura-123",
            },
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(User.objects.filter(email="nueva@example.com").exists())

    def test_login_returns_profile_and_creates_session(self):
        csrf_token = self.get_csrf_token()

        response = self.post_json(
            self.login_url,
            {"email": self.user.email, "password": "Clave-segura-123"},
            csrf_token,
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["email"], self.user.email)
        self.assertEqual(response.json()["role"], User.Role.ALUMNO)
        self.assertNotIn("password", response.json())

        profile_response = self.client.get(self.profile_url)
        self.assertEqual(profile_response.status_code, status.HTTP_200_OK)
        self.assertEqual(profile_response.json()["id"], self.user.pk)

    def test_login_rejects_invalid_credentials(self):
        csrf_token = self.get_csrf_token()

        response = self.post_json(
            self.login_url,
            {"email": self.user.email, "password": "incorrecta"},
            csrf_token,
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(
            self.client.get(self.profile_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_login_rejects_invalid_payload(self):
        csrf_token = self.get_csrf_token()

        response = self.post_json(
            self.login_url,
            {"email": self.user.email},
            csrf_token,
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_logout_requires_csrf_and_ends_session(self):
        csrf_token = self.get_csrf_token()
        login_response = self.post_json(
            self.login_url,
            {"email": self.user.email, "password": "Clave-segura-123"},
            csrf_token,
        )
        self.assertEqual(login_response.status_code, status.HTTP_200_OK)

        missing_token_response = self.post_json(self.logout_url, {})
        self.assertEqual(
            missing_token_response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

        csrf_token = self.get_csrf_token()
        logout_response = self.post_json(self.logout_url, {}, csrf_token)
        self.assertEqual(logout_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.client.get(self.profile_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )


class CorsApiTests(TestCase):
    @override_settings(
        CORS_ALLOWED_ORIGINS=["https://frontend.example"],
        CORS_ALLOW_CREDENTIALS=True,
    )
    def test_preflight_allows_configured_frontend_with_credentials(self):
        response = Client().options(
            reverse("usuarios:session-login"),
            HTTP_ORIGIN="https://frontend.example",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS="content-type,x-csrftoken",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response["Access-Control-Allow-Origin"],
            "https://frontend.example",
        )
        self.assertEqual(response["Access-Control-Allow-Credentials"], "true")
        self.assertIn("POST", response["Access-Control-Allow-Methods"])

    @override_settings(
        CORS_ALLOWED_ORIGINS=["https://frontend.example"],
        CORS_ALLOW_CREDENTIALS=True,
    )
    def test_cors_does_not_allow_unlisted_origin(self):
        response = Client().get(
            reverse("usuarios:csrf"),
            HTTP_ORIGIN="https://untrusted.example",
        )

        self.assertNotIn("Access-Control-Allow-Origin", response)


class UserListApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(
            email="admin@example.com",
            password="Clave-segura-123",
            role=User.Role.ADMIN,
        )
        self.user = User.objects.create_user(
            email="alumna@example.com",
            password="Clave-segura-123",
            first_name="Ana",
            last_name="Ejemplo",
        )
        self.list_url = reverse("user-list")
        self.manage_url = reverse(
            "usuarios:manage-user-detail",
            args=(self.user.pk,),
        )

    def test_api_root_links_to_user_list(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(reverse("api-root"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("usuarios", response.data)
        self.assertEqual(response.data["usuarios"], "http://testserver/api/usuarios/")

    def test_admin_can_list_basic_user_data(self):
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.list_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)
        self.assertEqual(
            response.data["results"][0],
            {
                "id": self.admin.pk,
                "email": "admin@example.com",
                "first_name": "",
                "last_name": "",
                "role": User.Role.ADMIN,
            },
        )
        self.assertEqual(
            set(response.data["results"][1]),
            {"id", "email", "first_name", "last_name", "role"},
        )

    def test_only_application_admin_can_list_users(self):
        for role in (
            User.Role.ALUMNO,
            User.Role.PROFESOR,
            User.Role.PROFESOR_AREA,
        ):
            with self.subTest(role=role):
                user = User.objects.create_user(
                    email=f"{role}@example.com",
                    password="Clave-segura-123",
                    role=role,
                )
                self.client.force_authenticate(user)

                response = self.client.get(self.list_url)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_403_FORBIDDEN,
                )

    def test_anonymous_user_cannot_list_users(self):
        response = self.client.get(self.list_url)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_user_list_is_read_only(self):
        self.client.force_authenticate(self.admin)

        response = self.client.post(
            self.list_url,
            {"email": "nuevo@example.com", "role": User.Role.ALUMNO},
            format="json",
        )
        detail_response = self.client.get(
            reverse("user-list") + f"{self.user.pk}/",
        )

        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(detail_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(User.objects.filter(email="nuevo@example.com").exists())

    def test_admin_can_create_account_with_admin_role(self):
        self.client.force_authenticate(self.admin)

        response = self.client.post(
            reverse("usuarios:manage-users"),
            {
                "email": "nuevo.admin@example.com",
                "first_name": "Nuevo",
                "last_name": "Admin",
                "password": "Clave-segura-123",
                "role": User.Role.ADMIN,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["role"], User.Role.ADMIN)
        self.assertEqual(response.data["first_name"], "Nuevo")
        self.assertEqual(response.data["last_name"], "Admin")
        self.assertTrue(User.objects.filter(email="nuevo.admin@example.com", role=User.Role.ADMIN).exists())

    def test_admin_account_creation_rejects_invalid_role(self):
        self.client.force_authenticate(self.admin)

        response = self.client.post(
            reverse("usuarios:manage-users"),
            {
                "email": "rol.invalido@example.com",
                "password": "Clave-segura-123",
                "role": "superadmin",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["role"], "Rol no válido.")
        self.assertFalse(User.objects.filter(email="rol.invalido@example.com").exists())

    def test_admin_can_update_user_email_name_and_password(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            self.manage_url,
            {
                "email": "ana.actualizada@example.com",
                "first_name": "Ana María",
                "last_name": "Nueva",
                "password": "Nueva-clave-segura-123",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["email"], "ana.actualizada@example.com")
        self.assertEqual(response.data["first_name"], "Ana María")
        self.assertEqual(response.data["last_name"], "Nueva")
        self.assertNotIn("password", response.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("Nueva-clave-segura-123"))
        self.assertFalse(self.user.check_password("Clave-segura-123"))

    def test_admin_can_update_user_profile_without_changing_password(self):
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            self.manage_url,
            {"first_name": "Ana actualizada"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, "Ana actualizada")
        self.assertTrue(self.user.check_password("Clave-segura-123"))

    def test_admin_cannot_delete_professor_assigned_to_assignments(self):
        professor = User.objects.create_user(
            email="profesora@example.com",
            password="Clave-segura-123",
            first_name="María",
            role=User.Role.PROFESOR,
        )
        for title in ("Obstetricia", "Anatomía"):
            assignment = Asignatura.objects.create(title=title, owner=self.admin)
            assignment.assigned_professors.add(professor)
        self.client.force_authenticate(self.admin)

        response = self.client.delete(
            reverse("usuarios:manage-user-detail", args=(professor.pk,)),
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data["detail"],
            "No se puede eliminar este profesor porque está asignado a las "
            "siguientes asignaturas: Anatomía, Obstetricia.",
        )
        self.assertTrue(User.objects.filter(pk=professor.pk).exists())

    def test_admin_can_delete_professor_without_assigned_assignments(self):
        professor = User.objects.create_user(
            email="profesor.sin.asignaturas@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR,
        )
        self.client.force_authenticate(self.admin)

        response = self.client.delete(
            reverse("usuarios:manage-user-detail", args=(professor.pk,)),
        )

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(User.objects.filter(pk=professor.pk).exists())

    def test_admin_update_rejects_duplicate_email_and_weak_password(self):
        existing_user = User.objects.create_user(
            email="otro@example.com",
            password="Clave-segura-123",
        )
        self.client.force_authenticate(self.admin)

        duplicate_response = self.client.patch(
            self.manage_url,
            {"email": existing_user.email},
            format="json",
        )
        weak_password_response = self.client.patch(
            self.manage_url,
            {"password": "123"},
            format="json",
        )

        self.assertEqual(duplicate_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(weak_password_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "alumna@example.com")
        self.assertTrue(self.user.check_password("Clave-segura-123"))

    def test_only_admin_can_update_user_account_details(self):
        self.client.force_authenticate(self.user)

        response = self.client.patch(
            self.manage_url,
            {"first_name": "No autorizado"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, "Ana")

    def test_user_list_is_paginated(self):
        User.objects.bulk_create(
            [
                User(
                    email=f"alumno{index}@example.com",
                    role=User.Role.ALUMNO,
                )
                for index in range(10)
            ],
        )
        self.client.force_authenticate(self.admin)

        response = self.client.get(self.list_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 12)
        self.assertEqual(len(response.data["results"]), 10)


class ProfessorDirectoryApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.url = reverse("usuarios:professor-directory")
        self.area_teacher = User.objects.create_user(
            email="area@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR_AREA,
        )
        self.teacher = User.objects.create_user(
            email="profesor@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR,
            first_name="Ana",
        )
        User.objects.create_user(
            email="alumna@example.com",
            password="Clave-segura-123",
            role=User.Role.ALUMNO,
        )

    def test_area_teacher_can_list_only_assignable_teachers(self):
        self.client.force_authenticate(self.area_teacher)

        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)
        self.assertEqual(
            {item["role"] for item in response.data["results"]},
            {User.Role.PROFESOR, User.Role.PROFESOR_AREA},
        )

    def test_regular_professor_and_anonymous_user_cannot_list_directory(self):
        self.client.force_authenticate(self.teacher)
        teacher_response = self.client.get(self.url)
        self.client.force_authenticate(None)
        anonymous_response = self.client.get(self.url)

        self.assertEqual(teacher_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(anonymous_response.status_code, status.HTTP_403_FORBIDDEN)


class RolePermissionTests(TestCase):
    def setUp(self):
        self.request_factory = APIRequestFactory()
        self.view = object()

    def check_permission(self, permission_class, role=None):
        request = self.request_factory.get("/")
        if role is not None:
            request.user = User(role=role, is_active=True)
        else:
            request.user = AnonymousUser()

        return permission_class().has_permission(request, self.view)

    def test_professors_and_area_teachers_can_edit_content(self):
        for role in (User.Role.PROFESOR, User.Role.PROFESOR_AREA, User.Role.ADMIN):
            with self.subTest(role=role):
                self.assertTrue(self.check_permission(IsProfessorOrAreaTeacher, role))

    def test_students_cannot_edit_content(self):
        self.assertFalse(self.check_permission(IsProfessorOrAreaTeacher, User.Role.ALUMNO))

    def test_only_application_admin_has_admin_role_permission(self):
        self.assertTrue(self.check_permission(IsApplicationAdmin, User.Role.ADMIN))
        for role in (User.Role.ALUMNO, User.Role.PROFESOR, User.Role.PROFESOR_AREA):
            with self.subTest(role=role):
                self.assertFalse(self.check_permission(IsApplicationAdmin, role))

    def test_anonymous_user_has_no_role_permissions(self):
        self.assertFalse(self.check_permission(IsProfessorOrAreaTeacher))
        self.assertFalse(self.check_permission(IsApplicationAdmin))

    def test_only_admin_and_area_teacher_can_view_professor_directory(self):
        self.assertTrue(self.check_permission(CanViewProfessorDirectory, User.Role.ADMIN))
        self.assertTrue(self.check_permission(CanViewProfessorDirectory, User.Role.PROFESOR_AREA))
        self.assertFalse(self.check_permission(CanViewProfessorDirectory, User.Role.PROFESOR))
        self.assertFalse(self.check_permission(CanViewProfessorDirectory, User.Role.ALUMNO))
        self.assertFalse(self.check_permission(CanViewProfessorDirectory))
