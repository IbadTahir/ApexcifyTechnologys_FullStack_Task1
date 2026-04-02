import json
import uuid
from decimal import Decimal

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Q, Sum
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from .models import CartItem, Order, OrderItem, Product, Review

User = get_user_model()


def _json_body(request):
	if not request.body:
		return {}
	try:
		return json.loads(request.body.decode("utf-8"))
	except json.JSONDecodeError:
		return {}


def _auth_user_payload(user):
	return {
		"id": user.id,
		"username": user.username,
		"email": user.email,
		"role": user.role,
		"business_name": user.business_name,
	}


def _api_unauthorized(message="Authentication required"):
	return JsonResponse({"error": message}, status=401)


def _require_auth(request):
	if not request.user.is_authenticated:
		return _api_unauthorized()
	return None


def _require_roles(request, *roles):
	auth_error = _require_auth(request)
	if auth_error:
		return auth_error
	if request.user.role not in roles:
		return JsonResponse({"error": "Forbidden"}, status=403)
	return None


def _serialize_product(product, include_reviews=False):
	payload = {
		"id": product.id,
		"name": product.name,
		"description": product.description,
		"category": product.category,
		"price": product.price,
		"stock_quantity": product.stock_quantity,
		"image_url": product.image_url,
		"is_active": product.is_active,
		"vendor": {
			"id": product.vendor_id,
			"username": product.vendor.username,
			"business_name": product.vendor.business_name,
		},
		"average_rating": product.average_rating,
		"review_count": product.reviews.count(),
		"created_at": product.created_at.isoformat(),
	}
	if include_reviews:
		payload["reviews"] = [
			{
				"id": review.id,
				"rating": review.rating,
				"comment": review.comment,
				"customer": review.customer.username,
				"created_at": review.created_at.isoformat(),
			}
			for review in product.reviews.select_related("customer").all()
		]
	return payload


def _serialize_order(order, vendor_id=None):
	items = order.items.select_related("product", "vendor")
	if vendor_id:
		items = items.filter(vendor_id=vendor_id)

	return {
		"id": order.id,
		"status": order.status,
		"status_note": order.status_note,
		"tracking_code": order.tracking_code,
		"shipping_address": order.shipping_address,
		"total_amount": order.total_amount,
		"created_at": order.created_at.isoformat(),
		"updated_at": order.updated_at.isoformat(),
		"customer": {
			"id": order.customer_id,
			"username": order.customer.username,
			"email": order.customer.email,
		},
		"items": [
			{
				"id": item.id,
				"product_id": item.product_id,
				"product_name": item.product.name if item.product else "Removed product",
				"vendor_id": item.vendor_id,
				"vendor_name": item.vendor.business_name or item.vendor.username,
				"quantity": item.quantity,
				"unit_price": item.unit_price,
				"line_total": item.line_total,
			}
			for item in items
		],
	}


def _notify_email(subject, message, recipient):
	if not recipient:
		return
	send_mail(subject, message, None, [recipient], fail_silently=True)


def index_page(request):
	return render(request, "index.html")


def auth_page(request):
	return render(request, "auth.html")


def product_page(request, product_id):
	return render(request, "product_detail.html", {"product_id": product_id})


def cart_page(request):
	return render(request, "cart.html")


def orders_page(request):
	return render(request, "orders.html")


def vendor_dashboard_page(request):
	return render(request, "vendor_dashboard.html")


def admin_dashboard_page(request):
	return render(request, "admin_dashboard.html")


@csrf_exempt
@require_http_methods(["POST"])
def api_register(request):
	data = _json_body(request)
	username = (data.get("username") or "").strip()
	email = (data.get("email") or "").strip()
	password = data.get("password") or ""
	role = data.get("role") or User.ROLE_CUSTOMER
	business_name = (data.get("business_name") or "").strip()

	if not username or not email or not password:
		return JsonResponse({"error": "username, email and password are required"}, status=400)
	if role not in {User.ROLE_CUSTOMER, User.ROLE_VENDOR}:
		return JsonResponse({"error": "Only customer and vendor self-registration is allowed"}, status=400)
	if User.objects.filter(username=username).exists():
		return JsonResponse({"error": "Username already exists"}, status=400)
	if User.objects.filter(email=email).exists():
		return JsonResponse({"error": "Email already exists"}, status=400)

	user = User.objects.create_user(
		username=username,
		email=email,
		password=password,
		role=role,
		business_name=business_name,
	)
	login(request, user)
	return JsonResponse({"message": "Registration successful", "user": _auth_user_payload(user)}, status=201)


@csrf_exempt
@require_http_methods(["POST"])
def api_login(request):
	data = _json_body(request)
	username = data.get("username") or ""
	password = data.get("password") or ""
	user = authenticate(request, username=username, password=password)

	if not user:
		return JsonResponse({"error": "Invalid credentials"}, status=400)
	if not user.is_active:
		return JsonResponse({"error": "Account is inactive"}, status=400)

	login(request, user)
	return JsonResponse({"message": "Login successful", "user": _auth_user_payload(user)})


@csrf_exempt
@require_http_methods(["POST"])
def api_logout(request):
	if request.user.is_authenticated:
		logout(request)
	return JsonResponse({"message": "Logged out"})


@require_http_methods(["GET"])
def api_me(request):
	if not request.user.is_authenticated:
		return JsonResponse({"authenticated": False})
	return JsonResponse({"authenticated": True, "user": _auth_user_payload(request.user)})


@csrf_exempt
@require_http_methods(["GET", "POST"])
def api_products(request):
	if request.method == "GET":
		search = (request.GET.get("search") or "").strip()
		vendor_id = request.GET.get("vendor_id")

		products = Product.objects.select_related("vendor").prefetch_related("reviews").filter(is_active=True)
		if vendor_id:
			products = products.filter(vendor_id=vendor_id)
		if search:
			products = products.filter(Q(name__icontains=search) | Q(description__icontains=search) | Q(category__icontains=search))

		return JsonResponse({"products": [_serialize_product(product) for product in products.order_by("-created_at")]})

	role_error = _require_roles(request, User.ROLE_VENDOR, User.ROLE_ADMIN)
	if role_error:
		return role_error

	data = _json_body(request)
	try:
		price = Decimal(str(data.get("price", "0")))
	except Exception:
		return JsonResponse({"error": "Invalid price"}, status=400)

	stock_quantity = int(data.get("stock_quantity", 0))
	if stock_quantity < 0:
		return JsonResponse({"error": "Stock cannot be negative"}, status=400)

	vendor = request.user
	if request.user.role == User.ROLE_ADMIN and data.get("vendor_id"):
		vendor = get_object_or_404(User, id=data["vendor_id"])

	product = Product.objects.create(
		vendor=vendor,
		name=(data.get("name") or "").strip(),
		description=(data.get("description") or "").strip(),
		category=(data.get("category") or "").strip(),
		price=price,
		stock_quantity=stock_quantity,
		image_url=(data.get("image_url") or "").strip(),
	)
	if not product.name or not product.description:
		product.delete()
		return JsonResponse({"error": "name and description are required"}, status=400)

	product = Product.objects.select_related("vendor").get(id=product.id)
	return JsonResponse({"message": "Product created", "product": _serialize_product(product)}, status=201)


@csrf_exempt
@require_http_methods(["GET", "PUT", "DELETE"])
def api_product_detail(request, product_id):
	product = get_object_or_404(Product.objects.select_related("vendor"), id=product_id)

	if request.method == "GET":
		return JsonResponse({"product": _serialize_product(product, include_reviews=True)})

	role_error = _require_roles(request, User.ROLE_VENDOR, User.ROLE_ADMIN)
	if role_error:
		return role_error
	if request.user.role == User.ROLE_VENDOR and product.vendor_id != request.user.id:
		return JsonResponse({"error": "You can only modify your own products"}, status=403)

	if request.method == "DELETE":
		product.is_active = False
		product.save(update_fields=["is_active"])
		return JsonResponse({"message": "Product archived"})

	data = _json_body(request)
	for field in ["name", "description", "category", "image_url"]:
		if field in data:
			setattr(product, field, (data.get(field) or "").strip())
	if "price" in data:
		try:
			product.price = Decimal(str(data.get("price")))
		except Exception:
			return JsonResponse({"error": "Invalid price"}, status=400)
	if "stock_quantity" in data:
		stock_quantity = int(data.get("stock_quantity"))
		if stock_quantity < 0:
			return JsonResponse({"error": "Stock cannot be negative"}, status=400)
		product.stock_quantity = stock_quantity
	if "is_active" in data:
		product.is_active = bool(data.get("is_active"))

	product.save()
	return JsonResponse({"message": "Product updated", "product": _serialize_product(product)})


@csrf_exempt
@require_http_methods(["GET", "POST"])
def api_product_reviews(request, product_id):
	product = get_object_or_404(Product.objects.select_related("vendor"), id=product_id)

	if request.method == "GET":
		reviews = product.reviews.select_related("customer").all()
		return JsonResponse(
			{
				"reviews": [
					{
						"id": review.id,
						"rating": review.rating,
						"comment": review.comment,
						"customer": review.customer.username,
						"created_at": review.created_at.isoformat(),
					}
					for review in reviews
				]
			}
		)

	role_error = _require_roles(request, User.ROLE_CUSTOMER)
	if role_error:
		return role_error

	has_purchase = OrderItem.objects.filter(
		order__customer=request.user,
		order__status=Order.STATUS_DELIVERED,
		product_id=product_id,
	).exists()
	if not has_purchase:
		return JsonResponse({"error": "Only delivered purchases can be reviewed"}, status=400)

	data = _json_body(request)
	rating = int(data.get("rating", 0))
	if rating < 1 or rating > 5:
		return JsonResponse({"error": "rating must be between 1 and 5"}, status=400)

	review, _ = Review.objects.update_or_create(
		product=product,
		customer=request.user,
		defaults={"rating": rating, "comment": (data.get("comment") or "").strip()},
	)
	return JsonResponse(
		{
			"message": "Review saved",
			"review": {
				"id": review.id,
				"rating": review.rating,
				"comment": review.comment,
				"customer": request.user.username,
				"created_at": review.created_at.isoformat(),
			},
		},
		status=201,
	)


@csrf_exempt
@require_http_methods(["GET", "POST"])
def api_cart(request):
	role_error = _require_roles(request, User.ROLE_CUSTOMER)
	if role_error:
		return role_error

	if request.method == "GET":
		items = CartItem.objects.select_related("product", "product__vendor").filter(customer=request.user)
		total = Decimal("0.00")
		payload_items = []
		for item in items:
			subtotal = item.subtotal
			total += subtotal
			payload_items.append(
				{
					"id": item.id,
					"product_id": item.product_id,
					"name": item.product.name,
					"image_url": item.product.image_url,
					"price": item.product.price,
					"quantity": item.quantity,
					"stock_quantity": item.product.stock_quantity,
					"subtotal": subtotal,
					"vendor": item.product.vendor.business_name or item.product.vendor.username,
				}
			)
		return JsonResponse({"items": payload_items, "total": total})

	data = _json_body(request)
	product = get_object_or_404(Product.objects.select_related("vendor"), id=data.get("product_id"), is_active=True)
	quantity = int(data.get("quantity", 1))
	if quantity < 1:
		return JsonResponse({"error": "quantity must be at least 1"}, status=400)

	cart_item, created = CartItem.objects.get_or_create(
		customer=request.user,
		product=product,
		defaults={"quantity": quantity},
	)
	if not created:
		cart_item.quantity += quantity

	if cart_item.quantity > product.stock_quantity:
		return JsonResponse({"error": "Requested quantity exceeds available stock"}, status=400)

	cart_item.save()
	return JsonResponse({"message": "Added to cart", "item_id": cart_item.id}, status=201)


@csrf_exempt
@require_http_methods(["PUT", "DELETE"])
def api_cart_item(request, item_id):
	role_error = _require_roles(request, User.ROLE_CUSTOMER)
	if role_error:
		return role_error

	item = get_object_or_404(CartItem.objects.select_related("product"), id=item_id, customer=request.user)
	if request.method == "DELETE":
		item.delete()
		return JsonResponse({"message": "Item removed"})

	data = _json_body(request)
	quantity = int(data.get("quantity", 1))
	if quantity < 1:
		item.delete()
		return JsonResponse({"message": "Item removed"})
	if quantity > item.product.stock_quantity:
		return JsonResponse({"error": "Requested quantity exceeds available stock"}, status=400)
	item.quantity = quantity
	item.save(update_fields=["quantity", "updated_at"])
	return JsonResponse({"message": "Cart item updated"})


@csrf_exempt
@require_http_methods(["POST"])
def api_checkout(request):
	role_error = _require_roles(request, User.ROLE_CUSTOMER)
	if role_error:
		return role_error

	data = _json_body(request)
	shipping_address = (data.get("shipping_address") or "").strip()
	if not shipping_address:
		return JsonResponse({"error": "shipping_address is required"}, status=400)

	cart_items = list(CartItem.objects.select_related("product", "product__vendor").filter(customer=request.user))
	if not cart_items:
		return JsonResponse({"error": "Your cart is empty"}, status=400)

	with transaction.atomic():
		order = Order.objects.create(
			customer=request.user,
			shipping_address=shipping_address,
			tracking_code=uuid.uuid4().hex[:12].upper(),
			status=Order.STATUS_PENDING,
		)

		total = Decimal("0.00")
		vendor_ids = set()

		for cart_item in cart_items:
			product = cart_item.product
			if cart_item.quantity > product.stock_quantity:
				return JsonResponse({"error": f"Not enough stock for {product.name}"}, status=400)

			product.stock_quantity -= cart_item.quantity
			product.save(update_fields=["stock_quantity", "updated_at"])

			order_item = OrderItem.objects.create(
				order=order,
				product=product,
				vendor=product.vendor,
				quantity=cart_item.quantity,
				unit_price=product.price,
			)
			total += order_item.line_total
			vendor_ids.add(product.vendor_id)

		order.total_amount = total
		order.updated_at = timezone.now()
		order.save(update_fields=["total_amount", "updated_at"])
		CartItem.objects.filter(id__in=[item.id for item in cart_items]).delete()

	_notify_email(
		"Order confirmed",
		f"Your order #{order.id} is confirmed. Tracking code: {order.tracking_code}",
		request.user.email,
	)
	for vendor in User.objects.filter(id__in=vendor_ids).exclude(email=""):
		_notify_email(
			"New order received",
			f"Order #{order.id} includes products from your store.",
			vendor.email,
		)

	return JsonResponse({"message": "Order placed", "order": _serialize_order(order)}, status=201)


@require_http_methods(["GET"])
def api_orders(request):
	auth_error = _require_auth(request)
	if auth_error:
		return auth_error

	orders = Order.objects.select_related("customer").prefetch_related("items__product", "items__vendor")
	if request.user.role == User.ROLE_CUSTOMER:
		orders = orders.filter(customer=request.user)
		payload = [_serialize_order(order) for order in orders]
	elif request.user.role == User.ROLE_VENDOR:
		orders = orders.filter(items__vendor=request.user).distinct()
		payload = [_serialize_order(order, vendor_id=request.user.id) for order in orders]
	else:
		payload = [_serialize_order(order) for order in orders]

	return JsonResponse({"orders": payload})


@require_http_methods(["GET"])
def api_order_detail(request, order_id):
	auth_error = _require_auth(request)
	if auth_error:
		return auth_error

	order = get_object_or_404(
		Order.objects.select_related("customer").prefetch_related("items__product", "items__vendor"),
		id=order_id,
	)

	if request.user.role == User.ROLE_CUSTOMER and order.customer_id != request.user.id:
		return JsonResponse({"error": "Forbidden"}, status=403)
	if request.user.role == User.ROLE_VENDOR and not order.items.filter(vendor=request.user).exists():
		return JsonResponse({"error": "Forbidden"}, status=403)

	vendor_id = request.user.id if request.user.role == User.ROLE_VENDOR else None
	return JsonResponse({"order": _serialize_order(order, vendor_id=vendor_id)})


@csrf_exempt
@require_http_methods(["PATCH"])
def api_order_status(request, order_id):
	role_error = _require_roles(request, User.ROLE_VENDOR, User.ROLE_ADMIN)
	if role_error:
		return role_error

	order = get_object_or_404(Order.objects.prefetch_related("items"), id=order_id)
	if request.user.role == User.ROLE_VENDOR and not order.items.filter(vendor=request.user).exists():
		return JsonResponse({"error": "You cannot update this order"}, status=403)

	data = _json_body(request)
	new_status = data.get("status")
	note = (data.get("status_note") or "").strip()
	valid_statuses = {choice[0] for choice in Order.STATUS_CHOICES}
	if new_status not in valid_statuses:
		return JsonResponse({"error": f"status must be one of: {', '.join(valid_statuses)}"}, status=400)

	order.status = new_status
	order.status_note = note
	order.updated_at = timezone.now()
	order.save(update_fields=["status", "status_note", "updated_at"])

	_notify_email(
		"Order status updated",
		f"Your order #{order.id} is now '{order.status}'. Tracking code: {order.tracking_code}",
		order.customer.email,
	)

	return JsonResponse({"message": "Order status updated", "order": _serialize_order(order)})


@require_http_methods(["GET"])
def api_vendor_products(request):
	role_error = _require_roles(request, User.ROLE_VENDOR, User.ROLE_ADMIN)
	if role_error:
		return role_error

	products = Product.objects.select_related("vendor").prefetch_related("reviews")
	if request.user.role == User.ROLE_VENDOR:
		products = products.filter(vendor=request.user)
	elif request.GET.get("vendor_id"):
		products = products.filter(vendor_id=request.GET.get("vendor_id"))

	return JsonResponse({"products": [_serialize_product(product) for product in products.order_by("-created_at")]})


@require_http_methods(["GET"])
def api_vendor_orders(request):
	role_error = _require_roles(request, User.ROLE_VENDOR, User.ROLE_ADMIN)
	if role_error:
		return role_error

	items = OrderItem.objects.select_related("order", "order__customer", "product", "vendor")
	if request.user.role == User.ROLE_VENDOR:
		items = items.filter(vendor=request.user)
	elif request.GET.get("vendor_id"):
		items = items.filter(vendor_id=request.GET.get("vendor_id"))

	payload = [
		{
			"order_id": item.order_id,
			"order_status": item.order.status,
			"order_tracking": item.order.tracking_code,
			"customer": item.order.customer.username,
			"product": item.product.name if item.product else "Removed product",
			"quantity": item.quantity,
			"unit_price": item.unit_price,
			"line_total": item.line_total,
			"created_at": item.order.created_at.isoformat(),
		}
		for item in items.order_by("-order__created_at")
	]
	return JsonResponse({"orders": payload})


@require_http_methods(["GET"])
def api_admin_dashboard(request):
	role_error = _require_roles(request, User.ROLE_ADMIN)
	if role_error:
		return role_error

	revenue = Order.objects.filter(status=Order.STATUS_DELIVERED).aggregate(total=Sum("total_amount"))["total"] or Decimal("0.00")
	return JsonResponse(
		{
			"stats": {
				"users": User.objects.count(),
				"vendors": User.objects.filter(role=User.ROLE_VENDOR).count(),
				"customers": User.objects.filter(role=User.ROLE_CUSTOMER).count(),
				"products": Product.objects.count(),
				"orders": Order.objects.count(),
				"revenue": revenue,
			}
		}
	)


@csrf_exempt
@require_http_methods(["GET", "PATCH"])
def api_admin_users(request):
	role_error = _require_roles(request, User.ROLE_ADMIN)
	if role_error:
		return role_error

	if request.method == "GET":
		users = User.objects.order_by("username")
		return JsonResponse({"users": [_auth_user_payload(user) | {"is_active": user.is_active} for user in users]})

	data = _json_body(request)
	user = get_object_or_404(User, id=data.get("user_id"))
	if "role" in data:
		role = data.get("role")
		if role not in {User.ROLE_CUSTOMER, User.ROLE_VENDOR, User.ROLE_ADMIN}:
			return JsonResponse({"error": "Invalid role"}, status=400)
		user.role = role
		user.is_staff = role == User.ROLE_ADMIN
	if "is_active" in data:
		user.is_active = bool(data.get("is_active"))
	user.save()
	return JsonResponse({"message": "User updated", "user": _auth_user_payload(user) | {"is_active": user.is_active}})


@csrf_exempt
@require_http_methods(["GET", "PATCH"])
def api_admin_products(request):
	role_error = _require_roles(request, User.ROLE_ADMIN)
	if role_error:
		return role_error

	if request.method == "GET":
		products = Product.objects.select_related("vendor").prefetch_related("reviews").order_by("-created_at")
		return JsonResponse({"products": [_serialize_product(product) for product in products]})

	data = _json_body(request)
	product = get_object_or_404(Product, id=data.get("product_id"))
	for field in ["name", "description", "category", "image_url"]:
		if field in data:
			setattr(product, field, (data.get(field) or "").strip())
	if "is_active" in data:
		product.is_active = bool(data.get("is_active"))
	if "price" in data:
		product.price = Decimal(str(data.get("price")))
	if "stock_quantity" in data:
		product.stock_quantity = max(0, int(data.get("stock_quantity")))
	product.save()
	return JsonResponse({"message": "Product updated", "product": _serialize_product(product)})


@csrf_exempt
@require_http_methods(["GET", "PATCH"])
def api_admin_orders(request):
	role_error = _require_roles(request, User.ROLE_ADMIN)
	if role_error:
		return role_error

	if request.method == "GET":
		orders = Order.objects.select_related("customer").prefetch_related("items__product", "items__vendor")
		return JsonResponse({"orders": [_serialize_order(order) for order in orders]})

	data = _json_body(request)
	order = get_object_or_404(Order, id=data.get("order_id"))
	status = data.get("status")
	if status not in {choice[0] for choice in Order.STATUS_CHOICES}:
		return JsonResponse({"error": "Invalid status"}, status=400)
	order.status = status
	order.status_note = (data.get("status_note") or "").strip()
	order.updated_at = timezone.now()
	order.save(update_fields=["status", "status_note", "updated_at"])
	_notify_email(
		"Order status updated",
		f"Your order #{order.id} is now '{order.status}'. Tracking code: {order.tracking_code}",
		order.customer.email,
	)
	return JsonResponse({"message": "Order updated", "order": _serialize_order(order)})
