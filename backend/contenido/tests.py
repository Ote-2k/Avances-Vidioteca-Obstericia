import os
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlparse
from unittest.mock import patch

from django.core.management import call_command, CommandError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from recursos.models import Favorito, HistorialEntrada, Popup, Recurso
from usuarios.models import User

from .models import Asignatura, ComentarioAsignatura, Unidad


class AsignaturaApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.teacher = User.objects.create_user(
            email="profesora@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR,
        )
        self.other_teacher = User.objects.create_user(
            email="otro.profesor@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR_AREA,
        )
        self.student = User.objects.create_user(
            email="alumna@example.com",
            password="Clave-segura-123",
        )
        self.assignment = Asignatura.objects.create(
            title="Obstetricia",
            owner=self.teacher,
        )
        self.list_url = reverse("asignatura-list")
        self.detail_url = reverse("asignatura-detail", args=(self.assignment.pk,))

    def test_anonymous_user_cannot_list_assignments(self):
        response = self.client.get(self.list_url)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_professor_cannot_create_assignment(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.post(
            self.list_url,
            {
                "title": "Salud materna",
                "published": False,
                "owner": self.other_teacher.pk,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Asignatura.objects.filter(title="Salud materna").exists())

    def test_professor_cannot_enroll_another_professor(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.patch(
            self.detail_url,
            {"enrolled_students": [self.other_teacher.pk]},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(self.assignment.enrolled_students.exists())

    def test_professor_cannot_edit_own_assignment(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.patch(
            self.detail_url,
            {"title": "Obstetricia clínica"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assignment.refresh_from_db()
        self.assertEqual(self.assignment.title, "Obstetricia")

    def test_professor_can_read_own_assignment(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.get(self.detail_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["id"], self.assignment.pk)

    def test_professor_cannot_read_or_edit_another_professors_assignment(self):
        self.client.force_authenticate(self.other_teacher)

        read_response = self.client.get(self.detail_url)
        update_response = self.client.patch(
            self.detail_url,
            {"title": "Cambio no autorizado"},
            format="json",
        )

        self.assertEqual(read_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(update_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assignment.refresh_from_db()
        self.assertEqual(self.assignment.title, "Obstetricia")

    def test_student_sees_all_published_assignments_without_enrollment(self):
        enrolled = Asignatura.objects.create(
            title="Asignatura inscrita",
            owner=self.teacher,
            published=True,
        )
        enrolled.enrolled_students.add(self.student)
        unpublished = Asignatura.objects.create(
            title="Asignatura no publicada",
            owner=self.teacher,
            published=False,
        )
        unpublished.enrolled_students.add(self.student)
        unassigned = Asignatura.objects.create(
            title="Asignatura sin inscripción",
            owner=self.teacher,
            published=True,
        )
        self.client.force_authenticate(self.student)

        response = self.client.get(self.list_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in response.data["results"]],
            [enrolled.pk, unassigned.pk, self.assignment.pk],
        )

    def test_assignment_list_can_filter_by_publication_status(self):
        unpublished = Asignatura.objects.create(
            title="Borrador",
            owner=self.teacher,
            published=False,
        )
        self.client.force_authenticate(self.teacher)

        published_response = self.client.get(self.list_url, {"published": "true"})
        unpublished_response = self.client.get(self.list_url, {"published": "false"})

        self.assertEqual(
            [item["id"] for item in published_response.data["results"]],
            [self.assignment.pk],
        )
        self.assertEqual(
            [item["id"] for item in unpublished_response.data["results"]],
            [unpublished.pk],
        )

    def test_assignment_list_searches_title_and_description(self):
        described = Asignatura.objects.create(
            title="Clínica",
            description="Atención prenatal y salud materna",
            owner=self.teacher,
        )
        self.client.force_authenticate(self.teacher)

        title_response = self.client.get(self.list_url, {"search": "Obstetricia"})
        description_response = self.client.get(self.list_url, {"search": "prenatal"})

        self.assertEqual(
            [item["id"] for item in title_response.data["results"]],
            [self.assignment.pk],
        )
        self.assertEqual(
            [item["id"] for item in description_response.data["results"]],
            [described.pk],
        )

    def test_assignment_list_can_order_results(self):
        second = Asignatura.objects.create(
            title="Biología",
            owner=self.teacher,
        )
        self.client.force_authenticate(self.teacher)

        response = self.client.get(self.list_url, {"ordering": "-title"})

        self.assertEqual(
            [item["id"] for item in response.data["results"]],
            [self.assignment.pk, second.pk],
        )

    def test_assignment_list_supports_page_size_and_page_navigation(self):
        assignments = [
            Asignatura(title=f"Asignatura {index:02}", owner=self.teacher)
            for index in range(12)
        ]
        Asignatura.objects.bulk_create(assignments)
        self.client.force_authenticate(self.teacher)

        response = self.client.get(self.list_url, {"page": 2, "page_size": 5})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 13)
        self.assertEqual(
            parse_qs(urlparse(response.data["next"]).query),
            {"page": ["3"], "page_size": ["5"]},
        )
        self.assertEqual(
            parse_qs(urlparse(response.data["previous"]).query),
            {"page_size": ["5"]},
        )
        self.assertEqual(len(response.data["results"]), 5)

    def test_assignment_list_caps_requested_page_size(self):
        Asignatura.objects.bulk_create(
            [
                Asignatura(title=f"Asignatura {index:03}", owner=self.teacher)
                for index in range(105)
            ],
        )
        self.client.force_authenticate(self.teacher)

        response = self.client.get(self.list_url, {"page_size": 500})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 106)
        self.assertEqual(len(response.data["results"]), 100)

    def test_assignment_list_exposes_search_and_filter_controls_in_browsable_api(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.get(self.list_url, HTTP_ACCEPT="text/html")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertContains(response, 'name="search"')
        self.assertContains(response, 'name="published"')

    def test_student_cannot_create_or_edit_assignments(self):
        self.client.force_authenticate(self.student)

        create_response = self.client.post(
            self.list_url,
            {"title": "No autorizada"},
            format="json",
        )
        update_response = self.client.patch(
            self.detail_url,
            {"title": "Cambio no autorizado"},
            format="json",
        )

        self.assertEqual(create_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(update_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_professor_area_can_manage_owned_assignment(self):
        self.client.force_authenticate(self.other_teacher)

        create_response = self.client.post(
            self.list_url,
            {"title": "Área de salud"},
            format="json",
        )
        assignment = Asignatura.objects.get(title="Área de salud")
        update_response = self.client.patch(
            reverse("asignatura-detail", args=(assignment.pk,)),
            {
                "title": "Área de salud actualizada",
                "description": "Descripción del área",
                "assigned_professors": [self.other_teacher.pk, self.teacher.pk],
            },
            format="json",
        )

        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(assignment.owner, self.other_teacher)
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        assignment.refresh_from_db()
        self.assertEqual(assignment.title, "Área de salud actualizada")
        self.assertEqual(assignment.description, "Descripción del área")
        self.assertEqual(
            set(assignment.assigned_professors.values_list("pk", flat=True)),
            {self.teacher.pk, self.other_teacher.pk},
        )

    def test_professor_area_cannot_remove_themselves_from_owned_assignment(self):
        self.client.force_authenticate(self.other_teacher)
        create_response = self.client.post(
            self.list_url,
            {"title": "Asignatura del área"},
            format="json",
        )
        assignment_id = create_response.data["id"]

        update_response = self.client.patch(
            reverse("asignatura-detail", args=(assignment_id,)),
            {"assigned_professors": [self.teacher.pk]},
            format="json",
        )

        self.assertEqual(update_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("No puedes quitarte", str(update_response.data))

    def test_admin_role_can_access_and_manage_all_assignments(self):
        admin = User.objects.create_user(
            email="admin@example.com",
            password="Clave-segura-123",
            role=User.Role.ADMIN,
        )
        self.client.force_authenticate(admin)

        list_response = self.client.get(self.list_url)
        update_response = self.client.patch(
            self.detail_url,
            {"title": "Actualizada por admin"},
            format="json",
        )

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data["results"]), 1)
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)

    def test_admin_can_assign_professors_and_assigned_professors_can_read_assignment(self):
        admin = User.objects.create_user(
            email="admin@example.com",
            password="Clave-segura-123",
            role=User.Role.ADMIN,
        )
        self.client.force_authenticate(admin)

        create_response = self.client.post(
            self.list_url,
            {
                "title": "Asignatura asignada",
                "assigned_professors": [self.teacher.pk, self.other_teacher.pk],
            },
            format="json",
        )

        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        assignment_id = create_response.data["id"]
        self.assertEqual(
            create_response.data["assigned_professors"],
            [self.teacher.pk, self.other_teacher.pk],
        )
        assignment = Asignatura.objects.get(pk=assignment_id)
        self.assertEqual(assignment.owner, self.teacher)

        self.client.force_authenticate(self.other_teacher)
        list_response = self.client.get(self.list_url)
        detail_response = self.client.get(
            reverse("asignatura-detail", args=(assignment_id,)),
        )

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in list_response.data["results"]],
            [assignment_id],
        )
        self.assertEqual(detail_response.status_code, status.HTTP_200_OK)

    def test_admin_can_upload_assignment_cover(self):
        admin = User.objects.create_user(
            email="admin@example.com",
            password="Clave-segura-123",
            role=User.Role.ADMIN,
        )
        self.client.force_authenticate(admin)

        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                response = self.client.post(
                    self.list_url,
                    {
                        "title": "Asignatura con portada",
                        "assigned_professors": [self.teacher.pk],
                        "cover_file": SimpleUploadedFile(
                            "portada.jpg",
                            b"imagen de prueba",
                            content_type="image/jpeg",
                        ),
                    },
                    format="multipart",
                )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("portadas/", response.data["cover_file"])

    def test_professor_cannot_delete_own_assignment(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.delete(self.detail_url)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(Asignatura.objects.filter(pk=self.assignment.pk).exists())


class ComentarioAsignaturaApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.teacher = User.objects.create_user(
            email="profesora@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR,
        )
        self.assigned_teacher = User.objects.create_user(
            email="asignada@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR_AREA,
        )
        self.other_teacher = User.objects.create_user(
            email="otra@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR,
        )
        self.student = User.objects.create_user(
            email="alumna@example.com",
            password="Clave-segura-123",
            first_name="Ana",
            last_name="Ejemplo",
        )
        self.assignment = Asignatura.objects.create(
            title="Obstetricia",
            owner=self.teacher,
        )
        self.assignment.assigned_professors.add(self.assigned_teacher)
        self.other_assignment = Asignatura.objects.create(
            title="Otra asignatura",
            owner=self.other_teacher,
        )
        self.url = reverse(
            "asignatura-comentarios",
            args=(self.assignment.pk,),
        )

    def test_student_can_create_assignment_comment_and_reply(self):
        self.client.force_authenticate(self.student)

        comment_response = self.client.post(
            self.url,
            {"text": "Pregunta de la estudiante"},
            format="json",
        )
        reply_response = self.client.post(
            self.url,
            {
                "text": "Respuesta de la estudiante",
                "respuesta_a": comment_response.data["id"],
            },
            format="json",
        )

        self.assertEqual(comment_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(comment_response.data["autor"], self.student.pk)
        self.assertEqual(comment_response.data["autor_nombre"], "Ana Ejemplo")
        self.assertEqual(reply_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reply_response.data["autor_nombre"], "Ana Ejemplo")
        self.assertEqual(
            reply_response.data["respuesta_a"],
            comment_response.data["id"],
        )
        self.assertEqual(
            ComentarioAsignatura.objects.filter(
                asignatura=self.assignment,
            ).count(),
            2,
        )

    def test_assigned_teacher_can_read_and_comment_on_assignment(self):
        self.client.force_authenticate(self.assigned_teacher)

        create_response = self.client.post(
            self.url,
            {"text": "Comentario docente"},
            format="json",
        )
        list_response = self.client.get(self.url)

        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_response.data), 1)

    def test_teacher_cannot_read_or_comment_on_unassigned_course(self):
        self.client.force_authenticate(self.teacher)
        other_url = reverse(
            "asignatura-comentarios",
            args=(self.other_assignment.pk,),
        )

        list_response = self.client.get(other_url)
        create_response = self.client.post(
            other_url,
            {"text": "No autorizado"},
            format="json",
        )

        self.assertEqual(list_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(create_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_reply_must_be_from_the_same_assignment(self):
        parent = ComentarioAsignatura.objects.create(
            asignatura=self.other_assignment,
            autor=self.student,
            text="Comentario de otra asignatura",
        )
        self.client.force_authenticate(self.student)

        response = self.client.post(
            self.url,
            {"text": "Respuesta", "respuesta_a": parent.pk},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(
            ComentarioAsignatura.objects.filter(
                asignatura=self.assignment,
            ).exists()
        )

    def test_student_cannot_comment_on_unpublished_assignment(self):
        unpublished = Asignatura.objects.create(
            title="No publicada",
            owner=self.teacher,
            published=False,
        )
        self.client.force_authenticate(self.student)

        response = self.client.post(
            reverse("asignatura-comentarios", args=(unpublished.pk,)),
            {"text": "Comentario"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class UnidadApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.teacher = User.objects.create_user(
            email="profesora@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR,
        )
        self.other_teacher = User.objects.create_user(
            email="otra.profesor@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR_AREA,
        )
        self.student = User.objects.create_user(
            email="alumna@example.com",
            password="Clave-segura-123",
        )
        self.assignment = Asignatura.objects.create(
            title="Obstetricia",
            owner=self.teacher,
        )
        self.unit = Unidad.objects.create(
            asignatura=self.assignment,
            name="Unidad inicial",
        )
        self.list_url = reverse("unidad-list", args=(self.assignment.pk,))
        self.detail_url = reverse(
            "unidad-detail",
            args=(self.assignment.pk, self.unit.pk),
        )

    def test_anonymous_user_cannot_list_units(self):
        response = self.client.get(self.list_url)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_professor_can_create_unit_in_owned_assignment(self):
        self.client.force_authenticate(self.teacher)

        response = self.client.post(
            self.list_url,
            {"name": "Atención prenatal", "asignatura": 9999},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        unit = Unidad.objects.get(name="Atención prenatal")
        self.assertEqual(unit.asignatura, self.assignment)
        self.assertEqual(response.data["asignatura"], self.assignment.pk)

    def test_assigned_professor_can_create_unit_in_assignment(self):
        self.assignment.assigned_professors.add(self.other_teacher)
        self.client.force_authenticate(self.other_teacher)

        response = self.client.post(
            self.list_url,
            {"name": "Unidad asignada"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["asignatura"], self.assignment.pk)

    def test_professor_can_update_and_delete_owned_unit(self):
        self.client.force_authenticate(self.teacher)

        update_response = self.client.patch(
            self.detail_url,
            {"name": "Unidad actualizada"},
            format="json",
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.unit.refresh_from_db()
        self.assertEqual(self.unit.name, "Unidad actualizada")

        delete_response = self.client.delete(self.detail_url)
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Unidad.objects.filter(pk=self.unit.pk).exists())

    def test_professor_cannot_manage_units_in_another_professors_assignment(self):
        other_assignment = Asignatura.objects.create(
            title="Otra asignatura",
            owner=self.other_teacher,
        )
        other_unit = Unidad.objects.create(
            asignatura=other_assignment,
            name="Otra unidad",
        )
        self.client.force_authenticate(self.teacher)

        list_response = self.client.get(
            reverse("unidad-list", args=(other_assignment.pk,)),
        )
        create_response = self.client.post(
            reverse("unidad-list", args=(other_assignment.pk,)),
            {"name": "No autorizada"},
            format="json",
        )
        update_response = self.client.patch(
            reverse("unidad-detail", args=(other_assignment.pk, other_unit.pk)),
            {"name": "Cambio no autorizado"},
            format="json",
        )

        self.assertEqual(list_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(create_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(update_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_student_can_read_units_in_published_assignment_without_enrollment(self):
        self.client.force_authenticate(self.student)

        list_response = self.client.get(self.list_url)
        detail_response = self.client.get(self.detail_url)

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in list_response.data], [self.unit.pk])
        self.assertEqual(detail_response.status_code, status.HTTP_200_OK)

    def test_student_cannot_read_units_in_unpublished_assignments(self):
        unpublished = Asignatura.objects.create(
            title="No publicada",
            owner=self.teacher,
            published=False,
        )
        unpublished.enrolled_students.add(self.student)
        self.client.force_authenticate(self.student)

        published_response = self.client.get(self.list_url)
        unpublished_response = self.client.get(
            reverse("unidad-list", args=(unpublished.pk,)),
        )

        self.assertEqual(published_response.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in published_response.data], [self.unit.pk])
        self.assertEqual(unpublished_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_student_cannot_create_or_edit_units(self):
        self.client.force_authenticate(self.student)

        create_response = self.client.post(
            self.list_url,
            {"name": "No autorizada"},
            format="json",
        )
        update_response = self.client.patch(
            self.detail_url,
            {"name": "Cambio no autorizado"},
            format="json",
        )

        self.assertEqual(create_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(update_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_application_admin_can_manage_units_in_any_assignment(self):
        admin = User.objects.create_user(
            email="admin@example.com",
            password="Clave-segura-123",
            role=User.Role.ADMIN,
        )
        self.client.force_authenticate(admin)

        list_response = self.client.get(self.list_url)
        update_response = self.client.patch(
            self.detail_url,
            {"name": "Unidad editada por administración"},
            format="json",
        )

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)

    def test_professor_cannot_move_unit_to_another_assignment(self):
        other_assignment = Asignatura.objects.create(
            title="Otra asignatura",
            owner=self.other_teacher,
        )
        self.client.force_authenticate(self.teacher)

        response = self.client.patch(
            self.detail_url,
            {"asignatura": other_assignment.pk},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.unit.refresh_from_db()
        self.assertEqual(self.unit.asignatura, self.assignment)


class DemoDataCommandTests(TestCase):
    environment = {
        "DEMO_STUDENT_PASSWORD": "K9!vR4#tQ2@x",
        "DEMO_PROFESSOR_PASSWORD": "M8$zP5!nL3@q",
    }

    def test_command_creates_demo_accounts_and_content_idempotently(self):
        with patch.dict(os.environ, self.environment, clear=False):
            call_command("seed_demo_data")

            student = User.objects.get(email="alumno.demo@example.com")
            professor = User.objects.get(email="profesor.demo@example.com")
            resource = Recurso.objects.get(title="Evaluación inicial del embarazo")

            self.assertEqual(student.role, User.Role.ALUMNO)
            self.assertTrue(student.check_password(self.environment["DEMO_STUDENT_PASSWORD"]))
            self.assertEqual(professor.role, User.Role.PROFESOR)
            self.assertTrue(
                professor.check_password(self.environment["DEMO_PROFESSOR_PASSWORD"]),
            )
            self.assertTrue(resource.unidad.asignatura.published)
            self.assertFalse(resource.is_draft)
            self.assertTrue(
                resource.unidad.asignatura.enrolled_students.filter(pk=student.pk).exists(),
            )
            self.assertTrue(Favorito.objects.filter(usuario=student, recurso=resource).exists())
            self.assertTrue(HistorialEntrada.objects.filter(usuario=student, recurso=resource).exists())
            self.assertTrue(Popup.objects.filter(recurso=resource).exists())

            original_password = student.password
            with patch.dict(os.environ, {}, clear=False):
                os.environ.pop("DEMO_STUDENT_PASSWORD", None)
                os.environ.pop("DEMO_PROFESSOR_PASSWORD", None)
                call_command("seed_demo_data")

            self.assertEqual(User.objects.count(), 2)
            self.assertEqual(Asignatura.objects.count(), 1)
            self.assertEqual(Unidad.objects.count(), 1)
            self.assertEqual(Recurso.objects.count(), 1)
            self.assertEqual(Popup.objects.count(), 1)
            self.assertEqual(Favorito.objects.count(), 1)
            self.assertEqual(HistorialEntrada.objects.count(), 1)
            student.refresh_from_db()
            self.assertEqual(student.password, original_password)

    def test_command_rejects_weak_password_without_creating_partial_data(self):
        environment = {
            **self.environment,
            "DEMO_STUDENT_PASSWORD": "123",
        }

        with patch.dict(os.environ, environment, clear=False):
            with self.assertRaises(CommandError):
                call_command("seed_demo_data")

        self.assertEqual(User.objects.count(), 0)
        self.assertEqual(Asignatura.objects.count(), 0)
        self.assertEqual(Recurso.objects.count(), 0)
