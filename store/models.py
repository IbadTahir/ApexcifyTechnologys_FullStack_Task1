from decimal import Decimal

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models import Avg


class User(AbstractUser):
	ROLE_CUSTOMER = "customer"
	ROLE_VENDOR = "vendor"
	ROLE_ADMIN = "admin"

	ROLE_CHOICES = [
		(ROLE_CUSTOMER, "Customer"),
		(ROLE_VENDOR, "Vendor"),
		(ROLE_ADMIN, "Admin"),
	]

	role = models.CharField(max_length=20, choices=ROLE_CHOICES, default=ROLE_CUSTOMER)
	business_name = models.CharField(max_length=120, blank=True)
	phone_number = models.CharField(max_length=30, blank=True)

	def save(self, *args, **kwargs):
		super().save(*args, **kwargs)
		if self.role == self.ROLE_ADMIN and not self.is_staff:
			self.is_staff = True
			self.save(update_fields=["is_staff"])


class Product(models.Model):
	vendor = models.ForeignKey(User, on_delete=models.CASCADE, related_name="products")
	name = models.CharField(max_length=150)
	description = models.TextField()
	category = models.CharField(max_length=80, blank=True)
	price = models.DecimalField(max_digits=12, decimal_places=2)
	stock_quantity = models.PositiveIntegerField(default=0)
	image_url = models.URLField(blank=True)
	is_active = models.BooleanField(default=True)
	created_at = models.DateTimeField(auto_now_add=True)
	updated_at = models.DateTimeField(auto_now=True)

	@property
	def average_rating(self):
		value = self.reviews.aggregate(avg=Avg("rating"))["avg"]
		return round(value or 0, 1)

	def __str__(self):
		return f"{self.name} ({self.vendor.username})"


class CartItem(models.Model):
	customer = models.ForeignKey(User, on_delete=models.CASCADE, related_name="cart_items")
	product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="cart_items")
	quantity = models.PositiveIntegerField(default=1)
	created_at = models.DateTimeField(auto_now_add=True)
	updated_at = models.DateTimeField(auto_now=True)

	class Meta:
		unique_together = ("customer", "product")

	@property
	def subtotal(self):
		return Decimal(self.quantity) * self.product.price


class Order(models.Model):
	STATUS_PENDING = "pending"
	STATUS_PROCESSING = "processing"
	STATUS_SHIPPED = "shipped"
	STATUS_DELIVERED = "delivered"
	STATUS_CANCELLED = "cancelled"

	STATUS_CHOICES = [
		(STATUS_PENDING, "Pending"),
		(STATUS_PROCESSING, "Processing"),
		(STATUS_SHIPPED, "Shipped"),
		(STATUS_DELIVERED, "Delivered"),
		(STATUS_CANCELLED, "Cancelled"),
	]

	customer = models.ForeignKey(User, on_delete=models.CASCADE, related_name="orders")
	status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_PENDING)
	status_note = models.CharField(max_length=200, blank=True)
	tracking_code = models.CharField(max_length=30)
	shipping_address = models.TextField()
	total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
	created_at = models.DateTimeField(auto_now_add=True)
	updated_at = models.DateTimeField(auto_now=True)

	class Meta:
		ordering = ["-created_at"]


class OrderItem(models.Model):
	order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
	product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, related_name="order_items")
	vendor = models.ForeignKey(User, on_delete=models.CASCADE, related_name="order_items")
	quantity = models.PositiveIntegerField(default=1)
	unit_price = models.DecimalField(max_digits=12, decimal_places=2)
	line_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))

	def save(self, *args, **kwargs):
		self.line_total = self.unit_price * Decimal(self.quantity)
		super().save(*args, **kwargs)


class Review(models.Model):
	product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="reviews")
	customer = models.ForeignKey(User, on_delete=models.CASCADE, related_name="reviews")
	rating = models.PositiveIntegerField()
	comment = models.TextField(blank=True)
	created_at = models.DateTimeField(auto_now_add=True)
	updated_at = models.DateTimeField(auto_now=True)

	class Meta:
		unique_together = ("product", "customer")
		ordering = ["-created_at"]

	def __str__(self):
		return f"{self.product.name} ({self.rating}/5)"
