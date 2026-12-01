"""Vistas de la API relacionadas con la cuenta autenticada."""

import json

from django.contrib.auth import authenticate, login, logout
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST
from rest_framework.mixins import ListModelMixin
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import GenericViewSet

from .models import User
from .pagination import UserPagination
from .permissions import IsApplicationAdmin
from .serializers import UserListSerializer, UserProfileSerializer


@require_GET
@ensure_csrf_cookie
def csrf_token(request):
    """Entrega un token CSRF para solicitudes del frontend."""
    return JsonResponse({"csrfToken": get_token(request)})


@require_POST
@csrf_protect
def session_login(request):
    """Inicia una sesión a partir de credenciales JSON."""
    try:
        credentials = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "El cuerpo debe ser JSON válido."}, status=400)

    if not isinstance(credentials, dict):
        return JsonResponse({"detail": "Se esperaba un objeto JSON."}, status=400)

    email = credentials.get("email")
    password = credentials.get("password")
    if (
        not isinstance(email, str)
        or not email.strip()
        or not isinstance(password, str)
        or not password
    ):
        return JsonResponse(
            {"detail": "Correo electrónico y contraseña son obligatorios."},
            status=400,
        )

    user = authenticate(request, email=email.strip(), password=password)
    if user is None:
        return JsonResponse(
            {"detail": "Correo electrónico o contraseña incorrectos."},
            status=401,
        )

    login(request, user)
    return JsonResponse(dict(UserProfileSerializer(user).data))


@require_POST
@csrf_protect
def session_logout(request):
    """Cierra la sesión actual."""
    logout(request)
    return JsonResponse({"detail": "Sesión cerrada."})


class CurrentUserView(APIView):
    """Devuelve el perfil básico de quien inició sesión."""

    permission_classes = (IsAuthenticated,)

    def get(self, request):
        serializer = UserProfileSerializer(request.user)
        return Response(serializer.data)


class UserListViewSet(ListModelMixin, GenericViewSet):
    """Lista cuentas en modo de solo lectura para el rol admin de la API."""

    queryset = User.objects.all().order_by("id")
    serializer_class = UserListSerializer
    permission_classes = (IsApplicationAdmin,)
    pagination_class = UserPagination
