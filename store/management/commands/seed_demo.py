from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from store.models import Product


class Command(BaseCommand):
    help = "Seed demo users and products for Sapphire"

    def handle(self, *args, **options):
        User = get_user_model()

        admin, _ = User.objects.get_or_create(
            username="admin",
            defaults={
                "email": "admin@sapphire.local",
                "role": User.ROLE_ADMIN,
                "is_staff": True,
                "is_superuser": True,
            },
        )
        admin.set_password("admin123")
        admin.role = User.ROLE_ADMIN
        admin.is_staff = True
        admin.is_superuser = True
        admin.save()

        vendor, _ = User.objects.get_or_create(
            username="vendor1",
            defaults={
                "email": "vendor1@sapphire.local",
                "role": User.ROLE_VENDOR,
                "business_name": "Urban Craft Co",
            },
        )
        vendor.set_password("vendor123")
        vendor.role = User.ROLE_VENDOR
        vendor.business_name = vendor.business_name or "Urban Craft Co"
        vendor.save()

        customer, _ = User.objects.get_or_create(
            username="customer1",
            defaults={
                "email": "customer1@sapphire.local",
                "role": User.ROLE_CUSTOMER,
            },
        )
        customer.set_password("customer123")
        customer.role = User.ROLE_CUSTOMER
        customer.save()

        sample_products = [
            {
                "name": "Artisan Backpack",
                "description": "Durable canvas backpack with premium leather straps.",
                "category": "Accessories",
                "price": Decimal("79.99"),
                "stock_quantity": 18,
                "image_url": "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1200&q=80",
            },
            {
                "name": "Ceramic Coffee Set",
                "description": "Handmade ceramic cup set for modern kitchens.",
                "category": "Home",
                "price": Decimal("42.50"),
                "stock_quantity": 30,
                "image_url": "https://images.unsplash.com/photo-1494314671902-399b18174975?auto=format&fit=crop&w=1200&q=80",
            },
            {
                "name": "Wireless Desk Lamp",
                "description": "Rechargeable LED lamp with adjustable brightness.",
                "category": "Electronics",
                "price": Decimal("34.25"),
                "stock_quantity": 25,
                "image_url": "https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=1200&q=80",
            },
            {
                "name": "Minimalist Smart Watch",
                "description": "Slim smartwatch with fitness tracking and 7-day battery life.",
                "category": "Electronics",
                "price": Decimal("129.00"),
                "stock_quantity": 22,
                "image_url": "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1200&q=80",
            },
            {
                "name": "Linen Summer Shirt",
                "description": "Breathable premium linen shirt designed for warm-weather comfort.",
                "category": "Fashion",
                "price": Decimal("39.90"),
                "stock_quantity": 45,
                "image_url": "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=1200&q=80",
            },
            {
                "name": "Portable Blender Bottle",
                "description": "USB-rechargeable travel blender for shakes and smoothies.",
                "category": "Kitchen",
                "price": Decimal("28.75"),
                "stock_quantity": 36,
                "image_url": "https://images.unsplash.com/photo-1577805947697-89e18249d767?auto=format&fit=crop&w=1200&q=80",
            },
            {
                "name": "Noise Isolating Earbuds",
                "description": "Compact earbuds with deep bass and passive noise isolation.",
                "category": "Audio",
                "price": Decimal("54.40"),
                "stock_quantity": 31,
                "image_url": "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=1200&q=80",
            },
            {
                "name": "Ergonomic Office Chair",
                "description": "Lumbar-support office chair built for long work sessions.",
                "category": "Furniture",
                "price": Decimal("189.50"),
                "stock_quantity": 14,
                "image_url": "https://images.unsplash.com/photo-1592078615290-033ee584e267?auto=format&fit=crop&w=1200&q=80",
            },
        ]

        for item in sample_products:
            Product.objects.update_or_create(vendor=vendor, name=item["name"], defaults=item)

        self.stdout.write(self.style.SUCCESS("Demo data seeded successfully."))
        self.stdout.write("Admin: admin / admin123")
        self.stdout.write("Vendor: vendor1 / vendor123")
        self.stdout.write("Customer: customer1 / customer123")
