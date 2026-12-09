"""Vistas de la API relacionadas con la cuenta autenticada."""

from django.contrib.auth import authenticate, login, logout
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.mixins import ListModelMixin
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import GenericViewSet

from .models import User
from .pagination import UserPagination
from .permissions import IsApplicationAdmin
from .serializers import UserListSerializer, UserProfileSerializer


class CsrfExemptSessionAuthentication(SessionAuthentication):
    """Permite peticiones con cookie de sesión desde el frontend en Vercel."""

    def enforce_csrf(self, request):
        return


@method_decorator(csrf_exempt, name="dispatch")
class LoginView(APIView):
    """Inicia sesión con correo y contraseña y devuelve el perfil."""

    permission_classes = (AllowAny,)
    authentication_classes = ()

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        password = request.data.get("password") or ""

        user = authenticate(request, username=email, password=password)
        if user is None:
            return Response(
                {"detail": "Correo o contraseña incorrectos."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        login(request, user)
        return Response(UserProfileSerializer(user).data)


@method_decorator(csrf_exempt, name="dispatch")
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


@method_decorator(csrf_exempt, name="dispatch")
class LogoutView(APIView):
    """Cierra la sesión activa en Django."""

    permission_classes = (AllowAny,)
    authentication_classes = (CsrfExemptSessionAuthentication,)

    def post(self, request):
        logout(request)
        return Response({"detail": "Sesión cerrada."})


class CurrentUserView(APIView):
    """Devuelve el perfil básico de quien inició sesión."""

    authentication_classes = (CsrfExemptSessionAuthentication,)
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        serializer = UserProfileSerializer(request.user)
        return Response(serializer.data)


class UserListViewSet(ListModelMixin, GenericViewSet):
    """Lista cuentas en modo de solo lectura para el rol admin de la API."""

    authentication_classes = (CsrfExemptSessionAuthentication,)
    queryset = User.objects.all().order_by("id")
    serializer_class = UserListSerializer
    permission_classes = (IsApplicationAdmin,)
    pagination_class = UserPagination