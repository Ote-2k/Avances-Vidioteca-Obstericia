from tempfile import TemporaryDirectory

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from contenido.models import Asignatura, Unidad
from recursos.models import (
    Comentario,
    Documento,
    Favorito,
    HistorialEntrada,
    Popup,
    Recurso,
)
from recursos.file_validation import validate_video_upload
from recursos.file_validation import validate_document_upload
from usuarios.models import User


WEBM_HEADER = (
    b"\x1a\x45\xdf\xa3\x87"
    b"\x42\x82\x84webm"
    b"\x18\x53\x80\x67"
)


class RecursoModelTests(TestCase):
    def setUp(self):
        self.professor = User.objects.create_user(
            email="profesora@example.com",
            password="Clave-segura-123",
            role=User.Role.PROFESOR,
        )
        self.assignment = Asignatura.objects.create(
            title="Obstetricia",
            owner=self.professor,
        )
        self.unit = Unidad.objects.create(
            asignatura=self.assignment,
            name="Atención prenatal",
        )

    def test_resource_is_related_to_unit_and_custom_user(self):
        resource = Recurso.objects.create(
            unidad=self.unit,
            title="Control prenatal",
            creador=self.professor,
            video_url="https://example.com/lesson",
        )

        self.assertEqual(resource.unidad, self.unit)
        self.assertEqual(resource.creador, self.professor)
        self.assertEqual(resource.video_url, "https://example.com/lesson")
        self.assertEqual(self.unit.recursos.get(), resource)

    def test_resource_preserves_video_trim_and_visibility_fields(self):
        resource = Recurso.objects.create(
            unidad=self.unit,
            title="Trabajo de parto",
            creador=self.professor,
            trim_start=3.5,
            trim_end=75.0,
            is_hidden=True,
            is_draft=False,
        )

        self.assertEqual(resource.trim_start, 3.5)
        self.assertEqual(resource.trim_end, 75.0)
        self.assertTrue(resource.is_hidden)
        self.assertFalse(resource.is_draft)

    def test_document_can_be_uploaded_to_local_media_storage(self):
        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                document = Documento.objects.create(
                    recurso=Recurso.objects.create(
                        unidad=self.unit,
                        title="Clase",
                        creador=self.professor,
                    ),
                    title="Apuntes",
                    archivo=SimpleUploadedFile(
                        "apuntes.txt",
                        b"Contenido de prueba",
                        content_type="text/plain",
                    ),
                )

                self.assertTrue(document.archivo.name.startswith("documentos/"))
                with document.archivo.open("rb") as uploaded_file:
                    self.assertEqual(uploaded_file.read(), b"Contenido de prueba")

    def test_video_can_be_uploaded_to_local_media_storage(self):
        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                resource = Recurso.objects.create(
                    unidad=self.unit,
                    title="Video de clase",
                    creador=self.professor,
                    video_file=SimpleUploadedFile(
                        "clase.mp4",
                        b"Video de prueba",
                        content_type="video/mp4",
                    ),
                )

                self.assertTrue(resource.video_file.name.startswith("videos/"))
                with resource.video_file.open("rb") as uploaded_file:
                    self.assertEqual(uploaded_file.read(), b"Video de prueba")

    def test_comment_can_be_a_reply_to_another_comment(self):
        resource = Recurso.objects.create(
            unidad=self.unit,
            title="Clase",
            creador=self.professor,
        )
        original = Comentario.objects.create(
            recurso=resource,
            autor=self.professor,
            text="Comentario original",
        )
        reply = Comentario.objects.create(
            recurso=resource,
            autor=self.professor,
            text="Respuesta",
            respuesta_a=original,
        )

        self.assertEqual(reply.respuesta_a, original)
        self.assertEqual(original.respuestas.get(), reply)


class RecursoApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.professor = User.objects.create_user(
            email="profesora-api@example.com",
            password="test-password",
            role=User.Role.PROFESOR,
        )
        self.other_professor = User.objects.create_user(
            email="otro-profesor-api@example.com",
            password="test-password",
            role=User.Role.PROFESOR,
        )
        self.admin = User.objects.create_user(
            email="admin-api@example.com",
            password="test-password",
            role=User.Role.ADMIN,
        )
        self.student = User.objects.create_user(
            email="alumna-api@example.com",
            password="test-password",
            first_name="Ana",
            last_name="Ejemplo",
            role=User.Role.ALUMNO,
        )
        self.assignment = Asignatura.objects.create(
            title="Obstetricia",
            owner=self.professor,
        )
        self.unit = Unidad.objects.create(
            asignatura=self.assignment,
            name="Atención prenatal",
        )
        self.other_assignment = Asignatura.objects.create(
            title="Asignatura ajena",
            owner=self.other_professor,
        )
        self.other_unit = Unidad.objects.create(
            asignatura=self.other_assignment,
            name="Unidad ajena",
        )
        self.assignment.enrolled_students.add(self.student)
        self.resource = Recurso.objects.create(
            unidad=self.unit,
            title="Clase publicada",
            creador=self.professor,
            is_draft=False,
        )
        self.hidden_resource = Recurso.objects.create(
            unidad=self.unit,
            title="Clase oculta",
            creador=self.professor,
            is_hidden=True,
            is_draft=False,
        )
        self.draft_resource = Recurso.objects.create(
            unidad=self.unit,
            title="Borrador",
            creador=self.professor,
        )
        self.foreign_resource = Recurso.objects.create(
            unidad=self.other_unit,
            title="Clase de otra asignatura",
            creador=self.other_professor,
            is_draft=False,
        )

    def test_api_root_lists_resources_documents_and_comments(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get(reverse("api-root"))

        self.assertEqual(response.status_code, 200)
        self.assertIn("recursos", response.data)
        self.assertIn("documentos", response.data)
        self.assertIn("comentarios", response.data)
        self.assertIn("favoritos", response.data)
        self.assertIn("historial", response.data)

    def test_student_lists_visible_resources_from_all_published_assignments(self):
        self.client.force_authenticate(self.student)

        response = self.client.get(reverse("recurso-list"))

        self.assertEqual(response.status_code, 200)
        self.assertCountEqual(
            [item["id"] for item in response.data],
            [self.resource.pk, self.foreign_resource.pk],
        )

    def test_assigned_professor_can_list_and_edit_assignment_resources(self):
        self.assignment.assigned_professors.add(self.other_professor)
        self.client.force_authenticate(self.other_professor)

        list_response = self.client.get(
            reverse("recurso-list"),
            {"asignatura": self.assignment.pk},
        )
        update_response = self.client.patch(
            reverse("recurso-detail", args=(self.resource.pk,)),
            {"title": "Editada por profesor asignado"},
            format="json",
        )

        self.assertEqual(list_response.status_code, 200)
        self.assertIn(self.resource.pk, {item["id"] for item in list_response.data})
        self.assertEqual(update_response.status_code, 200)
        self.resource.refresh_from_db()
        self.assertEqual(self.resource.title, "Editada por profesor asignado")

    def test_student_can_filter_resources_by_assignment(self):
        self.client.force_authenticate(self.student)

        response = self.client.get(
            reverse("recurso-list"),
            {"asignatura": self.assignment.pk},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [self.resource.pk])

    def test_student_can_filter_resources_by_unit_without_hidden_or_drafts(self):
        self.client.force_authenticate(self.student)

        response = self.client.get(
            reverse("recurso-list"),
            {"unidad": self.unit.pk},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [self.resource.pk])

    def test_professor_filter_cannot_expose_another_professors_resources(self):
        self.client.force_authenticate(self.professor)

        response = self.client.get(
            reverse("recurso-list"),
            {"asignatura": self.other_assignment.pk},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, [])

    def test_resource_filter_rejects_non_numeric_ids(self):
        self.client.force_authenticate(self.student)

        response = self.client.get(
            reverse("recurso-list"),
            {"asignatura": "no-es-un-id"},
        )

        self.assertEqual(response.status_code, 400)

    def test_student_can_favorite_assignment_unit_and_resource(self):
        self.client.force_authenticate(self.student)
        favorite_url = reverse("favorito-list")
        targets = (
            ("asignatura", self.assignment.pk, self.assignment.title),
            ("unidad", self.unit.pk, self.unit.name),
            ("recurso", self.resource.pk, self.resource.title),
        )

        for target_type, target_id, title in targets:
            with self.subTest(target_type=target_type):
                response = self.client.post(
                    favorite_url,
                    {"type": target_type, "target_id": target_id},
                    format="json",
                )

                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.data["type"], target_type)
                self.assertEqual(response.data["target_id"], target_id)
                self.assertEqual(response.data["assignment_id"], self.assignment.pk)
                self.assertEqual(response.data["assignment_title"], self.assignment.title)
                self.assertEqual(response.data["title"], title)
                self.assertTrue(response.data["href"].startswith("/profesor/asignaturas/"))
                self.assertTrue(response.data["saved_at"])

    def test_favorite_creation_is_idempotent_for_the_same_user_and_target(self):
        self.client.force_authenticate(self.student)
        favorite_url = reverse("favorito-list")
        payload = {"type": "asignatura", "target_id": self.assignment.pk}

        first_response = self.client.post(favorite_url, payload, format="json")
        second_response = self.client.post(favorite_url, payload, format="json")

        self.assertEqual(first_response.status_code, 201)
        self.assertEqual(second_response.status_code, 201)
        self.assertEqual(first_response.data["id"], second_response.data["id"])
        self.assertEqual(Favorito.objects.filter(usuario=self.student).count(), 1)

    def test_favorite_list_is_scoped_to_the_authenticated_user(self):
        other_student = User.objects.create_user(
            email="otra.alumna@example.com",
            password="test-password",
            role=User.Role.ALUMNO,
        )
        student_favorite = Favorito.objects.create(
            usuario=self.student,
            asignatura=self.assignment,
        )
        Favorito.objects.create(
            usuario=other_student,
            asignatura=self.assignment,
        )
        self.client.force_authenticate(self.student)

        response = self.client.get(reverse("favorito-list"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [student_favorite.pk])

    def test_student_cannot_favorite_unpublished_or_hidden_content(self):
        unpublished = Asignatura.objects.create(
            title="No publicada",
            owner=self.professor,
            published=False,
        )
        self.client.force_authenticate(self.student)
        favorite_url = reverse("favorito-list")

        unpublished_response = self.client.post(
            favorite_url,
            {"type": "asignatura", "target_id": unpublished.pk},
            format="json",
        )
        hidden_response = self.client.post(
            favorite_url,
            {"type": "recurso", "target_id": self.hidden_resource.pk},
            format="json",
        )
        draft_response = self.client.post(
            favorite_url,
            {"type": "recurso", "target_id": self.draft_resource.pk},
            format="json",
        )

        self.assertEqual(unpublished_response.status_code, 400)
        self.assertEqual(hidden_response.status_code, 400)
        self.assertEqual(draft_response.status_code, 400)

    def test_student_favorite_list_hides_content_that_became_unavailable(self):
        unpublished = Asignatura.objects.create(
            title="No publicada",
            owner=self.professor,
            published=False,
        )
        Favorito.objects.create(usuario=self.student, asignatura=unpublished)
        Favorito.objects.create(usuario=self.student, recurso=self.hidden_resource)
        Favorito.objects.create(usuario=self.student, recurso=self.draft_resource)
        self.client.force_authenticate(self.student)

        response = self.client.get(reverse("favorito-list"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, [])

    def test_professor_cannot_favorite_another_professors_content(self):
        self.client.force_authenticate(self.professor)

        response = self.client.post(
            reverse("favorito-list"),
            {"type": "recurso", "target_id": self.foreign_resource.pk},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_only_favorite_owner_can_delete_it(self):
        favorite = Favorito.objects.create(
            usuario=self.student,
            asignatura=self.assignment,
        )
        other_student = User.objects.create_user(
            email="otra.alumna@example.com",
            password="test-password",
            role=User.Role.ALUMNO,
        )
        favorite_url = reverse("favorito-detail", args=(favorite.pk,))
        self.client.force_authenticate(other_student)

        forbidden_response = self.client.delete(favorite_url)
        self.assertEqual(forbidden_response.status_code, 404)
        self.assertTrue(Favorito.objects.filter(pk=favorite.pk).exists())

        self.client.force_authenticate(self.student)
        delete_response = self.client.delete(favorite_url)
        self.assertEqual(delete_response.status_code, 204)
        self.assertFalse(Favorito.objects.filter(pk=favorite.pk).exists())

    def test_anonymous_user_cannot_access_favorites(self):
        response = self.client.get(reverse("favorito-list"))

        self.assertEqual(response.status_code, 403)

    def test_student_can_record_and_list_navigation_history(self):
        self.client.force_authenticate(self.student)
        history_url = reverse("historial-list")
        targets = (
            ("asignatura", self.assignment.pk, self.assignment.title),
            ("unidad", self.unit.pk, self.unit.name),
            ("recurso", self.resource.pk, self.resource.title),
        )
        recorded_ids = []

        for target_type, target_id, title in targets:
            with self.subTest(target_type=target_type):
                response = self.client.post(
                    history_url,
                    {"type": target_type, "target_id": target_id},
                    format="json",
                )

                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.data["type"], target_type)
                self.assertEqual(response.data["target_id"], target_id)
                self.assertEqual(response.data["assignment_id"], self.assignment.pk)
                self.assertEqual(response.data["assignment_title"], self.assignment.title)
                self.assertEqual(response.data["title"], title)
                self.assertTrue(response.data["key"])
                self.assertTrue(response.data["href"])
                self.assertTrue(response.data["visited_at"])
                recorded_ids.append(response.data["id"])

        list_response = self.client.get(history_url)

        self.assertEqual(list_response.status_code, 200)
        self.assertCountEqual(
            [item["id"] for item in list_response.data],
            recorded_ids,
        )

    def test_history_keeps_only_the_ten_most_recent_visits(self):
        self.client.force_authenticate(self.student)
        history_url = reverse("historial-list")
        resources = [self.resource]
        resources.extend(
            Recurso.objects.create(
                unidad=self.unit,
                title=f"Recurso {index}",
                creador=self.professor,
                is_draft=False,
            )
            for index in range(11)
        )
        recorded_ids = []

        for resource in resources:
            response = self.client.post(
                history_url,
                {"type": "recurso", "target_id": resource.pk},
                format="json",
            )
            self.assertEqual(response.status_code, 201)
            recorded_ids.append(response.data["id"])

        list_response = self.client.get(history_url)
        ids = [item["id"] for item in list_response.data]

        self.assertEqual(len(ids), 10)
        self.assertEqual(set(ids), set(recorded_ids[-10:]))
        self.assertEqual(
            HistorialEntrada.objects.filter(usuario=self.student).count(),
            10,
        )

    def test_history_updates_existing_target_instead_of_duplicating(self):
        self.client.force_authenticate(self.student)
        history_url = reverse("historial-list")
        payload = {"type": "recurso", "target_id": self.resource.pk}

        first_response = self.client.post(history_url, payload, format="json")
        second_response = self.client.post(history_url, payload, format="json")

        self.assertEqual(first_response.status_code, 201)
        self.assertEqual(second_response.status_code, 201)
        self.assertEqual(first_response.data["id"], second_response.data["id"])
        self.assertEqual(
            HistorialEntrada.objects.filter(usuario=self.student).count(),
            1,
        )

    def test_history_is_private_and_hides_content_that_is_no_longer_available(self):
        unpublished = Asignatura.objects.create(
            title="No publicada",
            owner=self.professor,
            published=False,
        )
        other_student = User.objects.create_user(
            email="otra.alumna@example.com",
            password="test-password",
            role=User.Role.ALUMNO,
        )
        visible_entry = HistorialEntrada.objects.create(
            usuario=self.student,
            recurso=self.resource,
        )
        HistorialEntrada.objects.create(
            usuario=self.student,
            recurso=self.hidden_resource,
        )
        HistorialEntrada.objects.create(
            usuario=self.student,
            recurso=self.draft_resource,
        )
        HistorialEntrada.objects.create(
            usuario=self.student,
            asignatura=unpublished,
        )
        HistorialEntrada.objects.create(
            usuario=other_student,
            asignatura=self.assignment,
        )
        self.client.force_authenticate(self.student)

        response = self.client.get(reverse("historial-list"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [visible_entry.pk])

    def test_history_rejects_unavailable_content_and_anonymous_access(self):
        unpublished = Asignatura.objects.create(
            title="No publicada",
            owner=self.professor,
            published=False,
        )
        history_url = reverse("historial-list")
        self.client.force_authenticate(self.student)
        invalid_targets = (
            ("asignatura", unpublished.pk),
            ("recurso", self.hidden_resource.pk),
            ("recurso", self.draft_resource.pk),
        )

        for target_type, target_id in invalid_targets:
            with self.subTest(target_type=target_type, target_id=target_id):
                response = self.client.post(
                    history_url,
                    {"type": target_type, "target_id": target_id},
                    format="json",
                )
                self.assertEqual(response.status_code, 400)

        self.client.force_authenticate(self.professor)
        foreign_response = self.client.post(
            history_url,
            {"type": "recurso", "target_id": self.foreign_resource.pk},
            format="json",
        )
        self.assertEqual(foreign_response.status_code, 400)

        self.client.force_authenticate(user=None)
        get_response = self.client.get(history_url)
        post_response = self.client.post(
            history_url,
            {"type": "asignatura", "target_id": self.assignment.pk},
            format="json",
        )

        self.assertEqual(get_response.status_code, 403)
        self.assertEqual(post_response.status_code, 403)

    def test_professor_can_create_popup_with_interruptive_or_passive_behavior(self):
        self.client.force_authenticate(self.professor)
        popup_url = reverse("popup-list")

        passive_response = self.client.post(
            popup_url,
            {
                "recurso": self.resource.pk,
                "title": "Aviso",
                "message": "Revisa este material",
                "timestamp": 10,
                "pause_video": False,
                "dismiss_after": 5,
            },
            format="multipart",
        )
        interruptive_response = self.client.post(
            popup_url,
            {
                "recurso": self.resource.pk,
                "title": "Pregunta",
                "message": "Pausa para revisar",
                "timestamp": 20,
                "pause_video": True,
                "dismiss_after": "",
            },
            format="multipart",
        )

        self.assertEqual(passive_response.status_code, 201)
        self.assertEqual(passive_response.data["dismiss_after"], 5)
        self.assertEqual(interruptive_response.status_code, 201)
        self.assertIsNone(interruptive_response.data["dismiss_after"])

    def test_professor_can_attach_and_remove_a_popup_image(self):
        self.client.force_authenticate(self.professor)
        popup_url = reverse("popup-list")
        image_content = b"\x89PNG\r\n\x1a\n" + b"test-image"

        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                response = self.client.post(
                    popup_url,
                    {
                        "recurso": self.resource.pk,
                        "title": "Aviso con foto",
                        "message": "Revisa la imagen",
                        "timestamp": 10,
                        "pause_video": False,
                        "dismiss_after": 5,
                        "x": 100,
                        "y": 50,
                        "image": SimpleUploadedFile(
                            "aviso.png",
                            image_content,
                            content_type="image/png",
                        ),
                    },
                    format="multipart",
                )

                self.assertEqual(response.status_code, 201, response.data)
                self.assertIn("/media/popups/", response.data["image"])
                popup = Popup.objects.get(pk=response.data["id"])
                self.assertEqual((popup.x, popup.y), (100, 50))

                clear_response = self.client.patch(
                    reverse("popup-detail", kwargs={"pk": popup.pk}),
                    {"clear_image": "true"},
                    format="multipart",
                )

                self.assertEqual(clear_response.status_code, 200, clear_response.data)
                popup.refresh_from_db()
                self.assertFalse(popup.image)
                self.assertIsNone(clear_response.data["image"])

    def test_popup_rejects_an_invalid_image_upload(self):
        self.client.force_authenticate(self.professor)

        response = self.client.post(
            reverse("popup-list"),
            {
                "recurso": self.resource.pk,
                "title": "Aviso",
                "message": "Foto inválida",
                "timestamp": 10,
                "pause_video": False,
                "dismiss_after": 5,
                "image": SimpleUploadedFile(
                    "aviso.png",
                    b"not a png",
                    content_type="image/png",
                ),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("image", response.data)

    def test_student_lists_only_popups_for_visible_resources(self):
        visible_popup = Popup.objects.create(
            recurso=self.resource,
            title="Visible",
            message="Aviso visible",
            timestamp=10,
        )
        for resource in (self.hidden_resource, self.draft_resource):
            Popup.objects.create(
                recurso=resource,
                title=f"Pop-up {resource.title}",
                message="Aviso",
                timestamp=10,
            )
        self.client.force_authenticate(self.student)

        response = self.client.get(reverse("popup-list"))

        self.assertEqual(response.status_code, 200)
        self.assertCountEqual(
            [item["id"] for item in response.data],
            [visible_popup.pk],
        )

    def test_student_cannot_create_popup(self):
        self.client.force_authenticate(self.student)

        response = self.client.post(
            reverse("popup-list"),
            {
                "recurso": self.resource.pk,
                "title": "No autorizado",
                "message": "No autorizado",
                "timestamp": 10,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 403)

    def test_professor_cannot_create_popup_for_another_professors_resource(self):
        self.client.force_authenticate(self.professor)

        response = self.client.post(
            reverse("popup-list"),
            {
                "recurso": self.foreign_resource.pk,
                "title": "No autorizado",
                "message": "No autorizado",
                "timestamp": 10,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_popup_rejects_invalid_dismiss_duration_and_coordinates(self):
        self.client.force_authenticate(self.professor)
        popup_url = reverse("popup-list")
        payload = {
            "recurso": self.resource.pk,
            "title": "Aviso",
            "message": "Revisa este material",
            "timestamp": 10,
            "pause_video": False,
            "dismiss_after": 61,
        }

        duration_response = self.client.post(popup_url, payload, format="json")
        payload["dismiss_after"] = 5
        payload["x"] = 101
        position_response = self.client.post(popup_url, payload, format="json")

        self.assertEqual(duration_response.status_code, 400)
        self.assertEqual(position_response.status_code, 400)

    def test_popup_rejects_overlapping_times_and_allows_self_update(self):
        popup = Popup.objects.create(
            recurso=self.resource,
            title="Existente",
            message="Aviso actual",
            timestamp=10,
            dismiss_after=5,
        )
        self.client.force_authenticate(self.professor)
        popup_url = reverse("popup-list")

        overlap_response = self.client.post(
            popup_url,
            {
                "recurso": self.resource.pk,
                "title": "Solapado",
                "message": "Pausa dentro del aviso",
                "timestamp": 12,
                "pause_video": True,
            },
            format="json",
        )
        update_response = self.client.patch(
            reverse("popup-detail", args=(popup.pk,)),
            {"title": "Actualizado"},
            format="json",
        )

        self.assertEqual(overlap_response.status_code, 400)
        self.assertEqual(update_response.status_code, 200)
        popup.refresh_from_db()
        self.assertEqual(popup.title, "Actualizado")

    def test_popup_crud_persists_and_returns_server_ids(self):
        self.client.force_authenticate(self.professor)
        popup_url = reverse("popup-list")
        payload = {
            "recurso": self.resource.pk,
            "title": "Aviso persistente",
            "message": "Contenido guardado",
            "timestamp": 10,
            "pause_video": False,
            "dismiss_after": 5,
            "x": 40,
            "y": 60,
            "material": None,
        }

        create_response = self.client.post(popup_url, payload, format="json")

        self.assertEqual(create_response.status_code, 201)
        popup_id = create_response.data["id"]
        self.assertTrue(Popup.objects.filter(pk=popup_id, recurso=self.resource).exists())
        self.assertEqual(create_response.data["recurso"], self.resource.pk)

        list_response = self.client.get(popup_url, {"recurso": self.resource.pk})
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual([item["id"] for item in list_response.data], [popup_id])

        update_response = self.client.patch(
            reverse("popup-detail", args=(popup_id,)),
            {"title": "Aviso actualizado"},
            format="json",
        )
        self.assertEqual(update_response.status_code, 200)
        self.assertEqual(update_response.data["title"], "Aviso actualizado")

        delete_response = self.client.delete(
            reverse("popup-detail", args=(popup_id,)),
        )
        self.assertEqual(delete_response.status_code, 204)
        self.assertFalse(Popup.objects.filter(pk=popup_id).exists())

    def test_popup_material_must_belong_to_same_resource(self):
        other_unit = Unidad.objects.create(
            asignatura=self.assignment,
            name="Otra unidad de la misma asignatura",
        )
        other_resource = Recurso.objects.create(
            unidad=other_unit,
            title="Otra clase",
            creador=self.professor,
            is_draft=False,
        )
        document = Documento.objects.create(
            recurso=other_resource,
            title="Documento de otra clase",
        )
        self.client.force_authenticate(self.professor)

        response = self.client.post(
            reverse("popup-list"),
            {
                "recurso": self.resource.pk,
                "material": document.pk,
                "title": "Aviso",
                "message": "Revisa este material",
                "timestamp": 10,
                "pause_video": False,
                "dismiss_after": 5,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_teacher_cannot_manage_another_teachers_resources(self):
        self.client.force_authenticate(self.professor)

        response = self.client.get(reverse("recurso-list"))
        create_response = self.client.post(
            reverse("recurso-list"),
            {
                "unidad": self.other_unit.pk,
                "title": "No autorizado",
                "is_draft": False,
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertNotIn(
            self.foreign_resource.pk,
            [item["id"] for item in response.data],
        )
        self.assertEqual(create_response.status_code, 400)

    def test_student_cannot_create_resource(self):
        self.client.force_authenticate(self.student)

        response = self.client.post(
            reverse("recurso-list"),
            {"unidad": self.unit.pk, "title": "No autorizado"},
        )

        self.assertEqual(response.status_code, 403)

    def test_student_can_comment_but_cannot_edit_another_users_comment(self):
        existing_comment = Comentario.objects.create(
            recurso=self.resource,
            autor=self.professor,
            text="Comentario del profesor",
        )
        self.client.force_authenticate(self.student)

        create_response = self.client.post(
            reverse("comentario-list"),
            {"recurso": self.resource.pk, "text": "Pregunta de la alumna"},
        )
        edit_response = self.client.patch(
            reverse("comentario-detail", args=(existing_comment.pk,)),
            {"text": "Edición no permitida"},
        )

        self.assertEqual(create_response.status_code, 201)
        self.assertEqual(create_response.data["autor"], self.student.pk)
        self.assertEqual(create_response.data["autor_nombre"], "Ana Ejemplo")
        self.assertEqual(edit_response.status_code, 403)

    def test_student_can_reply_to_persisted_resource_comment(self):
        self.client.force_authenticate(self.student)
        comment_url = reverse("comentario-list")

        comment_response = self.client.post(
            comment_url,
            {"recurso": self.resource.pk, "text": "Pregunta"},
            format="json",
        )
        reply_response = self.client.post(
            comment_url,
            {
                "recurso": self.resource.pk,
                "text": "Respuesta",
                "respuesta_a": comment_response.data["id"],
            },
            format="json",
        )
        list_response = self.client.get(comment_url)

        self.assertEqual(comment_response.status_code, 201)
        self.assertEqual(reply_response.status_code, 201)
        self.assertEqual(
            reply_response.data["respuesta_a"],
            comment_response.data["id"],
        )
        self.assertEqual(len(list_response.data), 2)

    def test_student_can_list_comments_for_accessible_resources(self):
        comment = Comentario.objects.create(
            recurso=self.resource,
            autor=self.professor,
            text="Comentario visible",
        )
        self.client.force_authenticate(self.student)

        response = self.client.get(reverse("comentario-list"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [comment.pk])

    def test_student_can_list_documents_for_accessible_resources(self):
        document = Documento.objects.create(
            recurso=self.resource,
            title="Apuntes",
            url="https://example.com/apuntes",
        )
        self.client.force_authenticate(self.student)

        response = self.client.get(reverse("documento-list"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [document.pk])

    def test_comment_reply_must_belong_to_same_resource(self):
        original = Comentario.objects.create(
            recurso=self.resource,
            autor=self.professor,
            text="Comentario",
        )
        self.client.force_authenticate(self.professor)

        response = self.client.post(
            reverse("comentario-list"),
            {
                "recurso": self.foreign_resource.pk,
                "text": "Respuesta de otro recurso",
                "respuesta_a": original.pk,
            },
        )

        self.assertEqual(response.status_code, 400)

    def test_teacher_can_upload_a_document_to_an_owned_resource(self):
        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                self.client.force_authenticate(self.professor)

                response = self.client.post(
                    reverse("documento-list"),
                    {
                        "recurso": self.resource.pk,
                        "title": "Apuntes",
                        "archivo": SimpleUploadedFile(
                            "apuntes.txt",
                            b"Contenido de prueba",
                            content_type="text/plain",
                        ),
                    },
                    format="multipart",
                )

                self.assertEqual(response.status_code, 201)
                self.assertIn("documentos/", response.data["archivo"])
                clear_response = self.client.patch(
                    reverse("documento-detail", args=(response.data["id"],)),
                    {
                        "clear_archivo": True,
                        "url": "https://example.com/apuntes",
                    },
                    format="json",
                )

                self.assertEqual(clear_response.status_code, 200)
                self.assertFalse(clear_response.data["archivo"])
                self.assertEqual(clear_response.data["url"], "https://example.com/apuntes")

    def test_teacher_can_upload_video_and_replace_it_with_external_url(self):
        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                self.client.force_authenticate(self.professor)
                upload_response = self.client.patch(
                    reverse("recurso-detail", args=(self.resource.pk,)),
                    {
                        "video_file": SimpleUploadedFile(
                            "clase.webm",
                            WEBM_HEADER,
                            content_type="video/webm",
                        ),
                        "video_url": "",
                        "trim_end": "null",
                    },
                    format="multipart",
                )
                url_response = self.client.patch(
                    reverse("recurso-detail", args=(self.resource.pk,)),
                    {
                        "clear_video_file": "true",
                        "video_url": "https://example.com/clase",
                    },
                    format="json",
                )

        self.assertEqual(upload_response.status_code, 200)
        self.assertIn("videos/", upload_response.data["video_file"])
        self.assertIsNone(upload_response.data["trim_end"])
        self.assertEqual(url_response.status_code, 200)
        self.assertFalse(url_response.data["video_file"])
        self.assertEqual(url_response.data["video_url"], "https://example.com/clase")

    def test_video_api_rejects_non_webm_content(self):
        self.client.force_authenticate(self.professor)
        response = self.client.patch(
            reverse("recurso-detail", args=(self.resource.pk,)),
            {
                "video_file": SimpleUploadedFile(
                    "clase.webm",
                    b"esto no es un WebM",
                    content_type="video/webm",
                ),
                "video_url": "",
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("video_file", response.data)

    def test_video_api_rejects_mismatched_extension_and_mime(self):
        self.client.force_authenticate(self.professor)
        response = self.client.patch(
            reverse("recurso-detail", args=(self.resource.pk,)),
            {
                "video_file": SimpleUploadedFile(
                    "clase.mp4",
                    WEBM_HEADER,
                    content_type="video/webm",
                ),
                "video_url": "",
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("video_file", response.data)

    def test_document_api_rejects_content_that_does_not_match_extension(self):
        self.client.force_authenticate(self.professor)
        response = self.client.post(
            reverse("documento-list"),
            {
                "recurso": self.resource.pk,
                "title": "Archivo falso",
                "archivo": SimpleUploadedFile(
                    "apuntes.pdf",
                    b"esto no es un PDF",
                    content_type="application/pdf",
                ),
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("archivo", response.data)

    def test_video_validation_enforces_converted_upload_limit(self):
        class OversizedUpload:
            name = "clase.webm"
            content_type = "video/webm"
            size = 300 * 1024 * 1024 + 1

        with self.assertRaisesMessage(ValueError, "límite de 300 MB"):
            validate_video_upload(OversizedUpload())

    def test_document_validation_enforces_upload_limit(self):
        class OversizedUpload:
            name = "apuntes.txt"
            content_type = "text/plain"
            size = 25 * 1024 * 1024 + 1

        with self.assertRaisesMessage(ValueError, "límite de 25 MB"):
            validate_document_upload(OversizedUpload())


class RecursoAdminTests(TestCase):
    def setUp(self):
        self.admin_user = User.objects.create_superuser(
            email="superadmin@example.com",
            password="test-password",
        )
        self.client.force_login(self.admin_user)

    def test_resource_models_are_available_in_django_admin(self):
        for model_name in ("recurso", "documento", "comentario"):
            with self.subTest(model=model_name):
                response = self.client.get(
                    reverse(f"admin:recursos_{model_name}_changelist")
                )
                self.assertEqual(response.status_code, 200)
