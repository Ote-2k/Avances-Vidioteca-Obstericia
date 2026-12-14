"""Vistas de la API relacionadas con la cuenta autenticada."""

from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from django.views.decorators.http import require_GET
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.generics import ListAPIView
from rest_framework.mixins import ListModelMixin
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import GenericViewSet

from contenido.models import Asignatura

from .models import User
from .pagination import UserPagination
from .permissions import CanViewProfessorDirectory, IsApplicationAdmin
from .serializers import (
    AdminUserUpdateSerializer,
    UserListSerializer,
    UserProfileSerializer,
)


@require_GET
@ensure_csrf_cookie
def csrf_token(request):
    """Entrega un token CSRF para las solicitudes del frontend."""
    return JsonResponse({"csrfToken": get_token(request)})


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    """Inicia sesión con correo y contraseña y devuelve el perfil."""

    permission_classes = (AllowAny,)
    authentication_classes = ()

    def post(self, request):
        email = request.data.get("email")
        password = request.data.get("password")
        if (
            not isinstance(email, str)
            or not email.strip()
            or not isinstance(password, str)
            or not password
        ):
            return Response(
                {"detail": "Correo electrónico y contraseña son obligatorios."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        email = email.strip().lower()
        user = authenticate(request, username=email, password=password)
        if user is None:
            return Response(
                {"detail": "Correo o contraseña incorrectos."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        login(request, user)
        return Response(UserProfileSerializer(user).data)


@method_decorator(csrf_protect, name="dispatch")
class RegisterView(APIView):
    """Registra un nuevo estudiante y abre su sesión automáticamente."""

    permission_classes = (AllowAny,)
    authentication_classes = ()

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        password = request.data.get("password") or ""
        full_name = (request.data.get("name") or "").strip()

        if not email or not password:
            return Response(
                {"detail": "El correo y la contraseña son obligatorios."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if User.objects.filter(email=email).exists():
            return Response(
                {"detail": "Ya existe una cuenta registrada con este correo."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        parts = full_name.split(" ", 1)
        first_name = parts[0] if parts else ""
        last_name = parts[1] if len(parts) > 1 else ""

        user = User.objects.create_user(
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
            role=User.Role.ALUMNO,
        )
        login(request, user)
        return Response(
            UserProfileSerializer(user).data,
            status=status.HTTP_201_CREATED,
        )


@method_decorator(csrf_protect, name="dispatch")
class LogoutView(APIView):
    """Cierra la sesión activa en Django."""

    permission_classes = (AllowAny,)
    authentication_classes = (SessionAuthentication,)

    def post(self, request):
        logout(request)
        return Response({"detail": "Sesión cerrada."})


class CurrentUserView(APIView):
    """Devuelve el perfil básico de quien inició sesión."""

    authentication_classes = (SessionAuthentication,)
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        serializer = UserProfileSerializer(request.user)
        return Response(serializer.data)


class UserListViewSet(ListModelMixin, GenericViewSet):
    """Lista cuentas en modo de solo lectura para el rol admin de la API."""

    authentication_classes = (SessionAuthentication,)
    queryset = User.objects.all().order_by("id")
    serializer_class = UserListSerializer
    permission_classes = (IsApplicationAdmin,)
    pagination_class = UserPagination


class ProfessorDirectoryView(ListAPIView):
    """Lista docentes que pueden asignarse a una asignatura."""

    authentication_classes = (SessionAuthentication,)
    permission_classes = (CanViewProfessorDirectory,)
    serializer_class = UserListSerializer
    pagination_class = UserPagination
    queryset = User.objects.filter(
        role__in=(User.Role.PROFESOR, User.Role.PROFESOR_AREA),
    ).order_by("first_name", "last_name", "id")


class AdminUserManageView(APIView):
    """Permite al administrador crear profesores, cambiar roles o eliminar cuentas."""

    authentication_classes = (SessionAuthentication,)
    permission_classes = (IsApplicationAdmin,)

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        password = request.data.get("password") or ""
        full_name = (request.data.get("name") or "").strip()
        role = request.data.get("role") or User.Role.PROFESOR

        if not email or not password:
            return Response(
                {"detail": "Correo y contraseña obligatorios."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not isinstance(role, str) or role not in User.Role.values:
            return Response(
                {"role": "Rol no válido."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if User.objects.filter(email=email).exists():
            return Response(
                {"detail": "Ya existe un usuario con ese correo."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if "first_name" in request.data or "last_name" in request.data:
            first_name = (request.data.get("first_name") or "").strip()
            last_name = (request.data.get("last_name") or "").strip()
        else:
            parts = full_name.split(" ", 1)
            first_name = parts[0] if parts else ""
            last_name = parts[1] if len(parts) > 1 else ""
        user = User.objects.create_user(
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
            role=role,
        )
        return Response(UserListSerializer(user).data, status=status.HTTP_201_CREATED)

    def patch(self, request, user_id):
        user = User.objects.filter(pk=user_id).first()
        if not user:
            return Response({"detail": "Usuario no encontrado."}, status=status.HTTP_404_NOT_FOUND)
        role = request.data.get("role")
        if role is not None and role not in dict(User.Role.choices):
            return Response(
                {"role": "Rol no válido."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = AdminUserUpdateSerializer(
            user,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        updated_user = serializer.save()
        if request.data.get("password") and request.user.pk == user.pk:
            update_session_auth_hash(request, updated_user)
        if role is not None:
            updated_user.role = role
            updated_user.save(update_fields=["role"])
        return Response(UserListSerializer(updated_user).data)

    def delete(self, request, user_id):
        if request.user.pk == user_id:
            return Response(
                {"detail": "No puedes eliminar tu propio perfil activo."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = User.objects.filter(pk=user_id).first()
        if not user:
            return Response({"detail": "Usuario no encontrado."}, status=status.HTTP_404_NOT_FOUND)
        assignment_titles = list(
            Asignatura.objects.filter(assigned_professors=user)
            .order_by("title")
            .values_list("title", flat=True)
        )
        if assignment_titles:
            assignments = ", ".join(assignment_titles)
            return Response(
                {
                    "detail": (
                        "No se puede eliminar este profesor porque está asignado "
                        f"a las siguientes asignaturas: {assignments}."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)