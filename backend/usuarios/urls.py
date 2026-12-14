"""Rutas de la API relacionadas con usuarios."""

from django.urls import path

from .views import (
    AdminUserManageView,
    CurrentUserView,
    LoginView,
    LogoutView,
    ProfessorDirectoryView,
    RegisterView,
    csrf_token,
)

app_name = "usuarios"

urlpatterns = [
    path("csrf/", csrf_token, name="csrf"),
    path("me/", CurrentUserView.as_view(), name="current-user"),
    path("login/", LoginView.as_view(), name="login"),
    path("session-login/", LoginView.as_view(), name="session-login"),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("session-logout/", LogoutView.as_view(), name="session-logout"),
    path("register/", RegisterView.as_view(), name="register"),
    path(
        "profesores/",
        ProfessorDirectoryView.as_view(),
        name="professor-directory",
    ),
    path("manage/", AdminUserManageView.as_view(), name="manage-users"),
    path(
        "manage/<int:user_id>/",
        AdminUserManageView.as_view(),
        name="manage-user-detail",
    ),
]
