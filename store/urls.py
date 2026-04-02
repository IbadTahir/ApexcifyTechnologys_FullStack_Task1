from django.urls import path

from . import views

urlpatterns = [
    path("", views.index_page, name="home"),
    path("auth/", views.auth_page, name="auth_page"),
    path("products/<int:product_id>/", views.product_page, name="product_page"),
    path("cart/", views.cart_page, name="cart_page"),
    path("orders/", views.orders_page, name="orders_page"),
    path("vendor/", views.vendor_dashboard_page, name="vendor_dashboard_page"),
    path("admin/", views.admin_dashboard_page, name="admin_dashboard_page"),
    path("api/auth/register/", views.api_register, name="api_register"),
    path("api/auth/login/", views.api_login, name="api_login"),
    path("api/auth/logout/", views.api_logout, name="api_logout"),
    path("api/auth/me/", views.api_me, name="api_me"),
    path("api/products/", views.api_products, name="api_products"),
    path("api/products/<int:product_id>/", views.api_product_detail, name="api_product_detail"),
    path("api/products/<int:product_id>/reviews/", views.api_product_reviews, name="api_product_reviews"),
    path("api/cart/", views.api_cart, name="api_cart"),
    path("api/cart/<int:item_id>/", views.api_cart_item, name="api_cart_item"),
    path("api/checkout/", views.api_checkout, name="api_checkout"),
    path("api/orders/", views.api_orders, name="api_orders"),
    path("api/orders/<int:order_id>/", views.api_order_detail, name="api_order_detail"),
    path("api/orders/<int:order_id>/status/", views.api_order_status, name="api_order_status"),
    path("api/vendor/products/", views.api_vendor_products, name="api_vendor_products"),
    path("api/vendor/orders/", views.api_vendor_orders, name="api_vendor_orders"),
    path("api/admin/dashboard/", views.api_admin_dashboard, name="api_admin_dashboard"),
    path("api/admin/users/", views.api_admin_users, name="api_admin_users"),
    path("api/admin/products/", views.api_admin_products, name="api_admin_products"),
    path("api/admin/orders/", views.api_admin_orders, name="api_admin_orders"),
]
