"""Admin for the custom user and doctor profile, using Unfold."""
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from unfold.admin import ModelAdmin, StackedInline
from unfold.forms import AdminPasswordChangeForm, UserChangeForm, UserCreationForm

from .models import DoctorProfile, User


class DoctorProfileInline(StackedInline):
    model = DoctorProfile
    can_delete = False
    extra = 0


@admin.register(User)
class UserAdmin(BaseUserAdmin, ModelAdmin):
    """Admin configuration for User."""

    form = UserChangeForm
    add_form = UserCreationForm
    change_password_form = AdminPasswordChangeForm
    list_display = ("username", "first_name", "last_name", "email", "role", "is_active")
    list_filter = ("role", "is_active", "is_staff")
    search_fields = ("username", "first_name", "last_name", "email", "phone")
    inlines = [DoctorProfileInline]
    fieldsets = BaseUserAdmin.fieldsets + (
        ("CaseFlow", {"fields": ("role", "phone", "must_change_password")}),
    )
    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        ("CaseFlow", {"fields": ("role", "phone", "must_change_password")}),
    )


@admin.register(DoctorProfile)
class DoctorProfileAdmin(ModelAdmin):
    list_display = ("__str__", "qualification", "specialization", "registration_number")
    search_fields = ("user__first_name", "user__last_name", "registration_number")
    list_filter = ("specialization",)
    autocomplete_fields = ("user",)
