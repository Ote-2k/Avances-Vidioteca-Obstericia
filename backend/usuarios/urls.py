"""Rutas de la API relacionadas con usuarios."""

from django.urls import path

from .views import CurrentUserView, csrf_token, session_login, session_logout

app_name = "usuarios"

urlpatterns = [
    path("csrf/", csrf_token, name="csrf"),
    path("login/", session_login, name="session-login"),
    path("logout/", session_logout, name="session-logout"),
    path("me/", CurrentUserView.as_view(), name="current-user"),
]
