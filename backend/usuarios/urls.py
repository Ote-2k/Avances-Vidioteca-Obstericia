"""Rutas de la API relacionadas con usuarios."""

from django.urls import path

from .views import AdminUserManageView, CurrentUserView, LoginView, LogoutView, RegisterView

app_name = "usuarios"

urlpatterns = [
    path("me/", CurrentUserView.as_view(), name="current-user"),
    path("login/", LoginView.as_view(), name="login"),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("register/", RegisterView.as_view(), name="register"),
    path("manage/", AdminUserManageView.as_view(), name="manage-users"),
    path("manage/<int:user_id>/", AdminUserManageView.as_view(), name="manage-user-detail"),
]
