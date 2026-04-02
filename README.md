# Sapphire (Django)

A basic eCommerce platform with:

- Vendor and customer roles
- Product listing and product detail page
- Shopping cart and checkout flow
- Order processing and order tracking
- Admin dashboard for products, users, and orders
- Customer reviews and ratings
- Email notifications (console backend)
- Responsive mobile-first frontend (HTML, CSS, JavaScript)
- SQLite database

## Tech Stack

- Backend: Django
- Frontend: Django templates + Vanilla JavaScript + CSS
- Database: SQLite (`db.sqlite3`)

## Setup

1. Install dependencies (already done if using the included `.venv`):

```powershell
& "c:/Users/ibado/Downloads/FullStack/Task 1/.venv/Scripts/python.exe" -m pip install django
```

2. Run migrations:

```powershell
& "c:/Users/ibado/Downloads/FullStack/Task 1/.venv/Scripts/python.exe" manage.py makemigrations
& "c:/Users/ibado/Downloads/FullStack/Task 1/.venv/Scripts/python.exe" manage.py migrate
```

3. Seed demo users and products:

```powershell
& "c:/Users/ibado/Downloads/FullStack/Task 1/.venv/Scripts/python.exe" manage.py seed_demo
```

4. Start the development server:

```powershell
& "c:/Users/ibado/Downloads/FullStack/Task 1/.venv/Scripts/python.exe" manage.py runserver
```

5. Open in browser:

- App: `http://127.0.0.1:8000/`
- Django admin site: `http://127.0.0.1:8000/site-admin/`

## Demo Credentials

- Admin: `admin / admin123`
- Vendor: `vendor1 / vendor123`
- Customer: `customer1 / customer123`

## API Highlights

- `POST /api/auth/register/`
- `POST /api/auth/login/`
- `POST /api/auth/logout/`
- `GET /api/auth/me/`
- `GET|POST /api/products/`
- `GET|PUT|DELETE /api/products/<id>/`
- `GET|POST /api/products/<id>/reviews/`
- `GET|POST /api/cart/`
- `PUT|DELETE /api/cart/<id>/`
- `POST /api/checkout/`
- `GET /api/orders/`
- `GET /api/orders/<id>/`
- `PATCH /api/orders/<id>/status/`
- `GET /api/vendor/products/`
- `GET /api/vendor/orders/`
- `GET /api/admin/dashboard/`
- `GET|PATCH /api/admin/users/`
- `GET|PATCH /api/admin/products/`
- `GET|PATCH /api/admin/orders/`
