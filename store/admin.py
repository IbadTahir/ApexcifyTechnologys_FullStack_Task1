from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import CartItem, Order, OrderItem, Product, Review, User


@admin.register(User)
class CustomUserAdmin(UserAdmin):
	fieldsets = UserAdmin.fieldsets + (("Commerce", {"fields": ("role", "business_name", "phone_number")}),)
	list_display = ("username", "email", "role", "is_staff", "is_active")
	list_filter = ("role", "is_active", "is_staff")


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
	list_display = ("name", "vendor", "price", "stock_quantity", "is_active")
	list_filter = ("is_active", "category")
	search_fields = ("name", "description", "vendor__username")


@admin.register(CartItem)
class CartItemAdmin(admin.ModelAdmin):
	list_display = ("customer", "product", "quantity", "updated_at")


class OrderItemInline(admin.TabularInline):
	model = OrderItem
	extra = 0


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
	list_display = ("id", "customer", "status", "tracking_code", "total_amount", "created_at")
	list_filter = ("status",)
	inlines = [OrderItemInline]


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
	list_display = ("product", "customer", "rating", "created_at")
