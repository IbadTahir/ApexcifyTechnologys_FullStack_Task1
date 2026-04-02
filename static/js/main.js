const toastEl = document.getElementById("toast");
const sessionUserEl = document.getElementById("session-user");
let currentUser = null;

function showToast(message, isError = false) {
    if (!toastEl) {
        return;
    }
    toastEl.textContent = message;
    toastEl.classList.add("show");
    toastEl.classList.toggle("error", isError);
    window.setTimeout(() => {
        toastEl.classList.remove("show");
    }, 2600);
}

function escapeHtml(value) {
    const text = String(value ?? "");
    return text
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function currency(value) {
    const amount = Number(value ?? 0);
    return `$${amount.toFixed(2)}`;
}

function safeImageUrl(value) {
    const url = String(value ?? "").trim();
    if (!url) {
        return "";
    }
    if (/^https?:\/\//i.test(url)) {
        return url;
    }
    return "";
}

function fallbackProductImage(name, size = "800x600") {
    const label = encodeURIComponent(String(name || "Product").slice(0, 24));
    return `https://placehold.co/${size}/1d2430/f5f5f5?text=${label}`;
}

function stars(value) {
    const clamped = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
    return "★".repeat(clamped) + "☆".repeat(5 - clamped);
}

async function api(path, options = {}) {
    const payload = { ...options };
    payload.credentials = "same-origin";
    payload.headers = {
        "Content-Type": "application/json",
        ...(options.headers || {}),
    };

    if (payload.body && typeof payload.body !== "string") {
        payload.body = JSON.stringify(payload.body);
    }

    const response = await fetch(path, payload);
    const text = await response.text();
    const data = text ? JSON.parse(text) : {};

    if (!response.ok) {
        throw new Error(data.error || "Request failed");
    }

    return data;
}

async function loadSession() {
    try {
        const data = await api("/api/auth/me/");
        currentUser = data.authenticated ? data.user : null;
    } catch {
        currentUser = null;
    }
    updateNav();
}

function updateNav() {
    const navAuth = document.getElementById("nav-auth");
    const logoutBtn = document.getElementById("logout-btn");
    const navVendor = document.getElementById("nav-vendor");
    const navAdmin = document.getElementById("nav-admin");
    const navCart = document.getElementById("nav-cart");
    const navOrders = document.getElementById("nav-orders");
    const navUserChip = document.getElementById("nav-user-chip");

    const isLoggedIn = Boolean(currentUser);
    if (navAuth) {
        navAuth.style.display = isLoggedIn ? "none" : "inline-flex";
    }
    if (logoutBtn) {
        logoutBtn.style.display = isLoggedIn ? "inline-flex" : "none";
    }
    if (navVendor) {
        const canVendor = isLoggedIn && ["vendor", "admin"].includes(currentUser.role);
        navVendor.style.display = canVendor ? "inline-flex" : "none";
    }
    if (navAdmin) {
        const canAdmin = isLoggedIn && currentUser.role === "admin";
        navAdmin.style.display = canAdmin ? "inline-flex" : "none";
    }
    if (navCart) {
        const canCart = isLoggedIn && currentUser.role === "customer";
        navCart.style.display = canCart ? "inline-flex" : "none";
    }
    if (navOrders) {
        navOrders.style.display = isLoggedIn ? "inline-flex" : "none";
    }

    if (sessionUserEl) {
        sessionUserEl.textContent = isLoggedIn
            ? `Signed in as ${currentUser.username} (${currentUser.role})`
            : "Browsing as guest";
    }

    if (navUserChip) {
        navUserChip.textContent = isLoggedIn ? `${currentUser.username} • ${currentUser.role}` : "Guest";
    }

    const navLinks = document.querySelectorAll(".top-nav a.nav-pill");
    let path = window.location.pathname;
    if (path.startsWith("/products/")) {
        path = "/";
    }

    navLinks.forEach((link) => {
        const href = new URL(link.href, window.location.origin).pathname;
        const isActive = href === "/" ? path === "/" : path.startsWith(href);
        link.classList.toggle("is-active", isActive);
    });
}

function guardRole(allowedRoles) {
    if (!currentUser) {
        showToast("Please login first", true);
        window.location.href = "/auth/";
        return false;
    }
    if (!allowedRoles.includes(currentUser.role)) {
        showToast("You do not have access to this page", true);
        window.location.href = "/";
        return false;
    }
    return true;
}

async function loadHomePage() {
    const searchForm = document.getElementById("product-search-form");
    const searchInput = document.getElementById("product-search");
    const grid = document.getElementById("product-grid");
    const categoryPills = document.getElementById("category-pills");
    const resultCount = document.getElementById("home-result-count");
    const statProductsLive = document.getElementById("stat-products-live");
    const statVendorsLive = document.getElementById("stat-vendors-live");
    const statRatingLive = document.getElementById("stat-rating-live");

    let allProducts = [];
    let activeCategory = "All";

    function updateHeroStats() {
        if (!allProducts.length) {
            if (statProductsLive) {
                statProductsLive.textContent = "0";
            }
            if (statVendorsLive) {
                statVendorsLive.textContent = "0";
            }
            if (statRatingLive) {
                statRatingLive.textContent = "0.0";
            }
            return;
        }

        const vendors = new Set(allProducts.map((item) => item.vendor.id));
        const avg = allProducts.reduce((sum, item) => sum + Number(item.average_rating || 0), 0) / allProducts.length;

        if (statProductsLive) {
            statProductsLive.textContent = String(allProducts.length);
        }
        if (statVendorsLive) {
            statVendorsLive.textContent = String(vendors.size);
        }
        if (statRatingLive) {
            statRatingLive.textContent = avg.toFixed(1);
        }
    }

    function renderCategoryPills() {
        if (!categoryPills) {
            return;
        }

        const categories = [
            "All",
            ...new Set(allProducts.map((item) => (item.category || "General").trim()).filter(Boolean)),
        ];

        categoryPills.innerHTML = categories
            .map(
                (category) => `
                    <button
                        type="button"
                        class="category-pill ${activeCategory === category ? "active" : ""}"
                        data-category-pill="${escapeHtml(category)}"
                    >
                        ${escapeHtml(category)}
                    </button>
                `
            )
            .join("");
    }

    function getFilteredProducts() {
        const query = (searchInput?.value || "").trim().toLowerCase();
        return allProducts.filter((product) => {
            const inCategory = activeCategory === "All" || (product.category || "General") === activeCategory;
            if (!inCategory) {
                return false;
            }

            if (!query) {
                return true;
            }

            const haystack = `${product.name} ${product.description} ${product.category} ${product.vendor.business_name || product.vendor.username}`.toLowerCase();
            return haystack.includes(query);
        });
    }

    function renderProducts() {
        const filtered = getFilteredProducts();
        if (resultCount) {
            resultCount.textContent = `${filtered.length} product${filtered.length === 1 ? "" : "s"} found`;
        }

        if (!filtered.length) {
            grid.innerHTML = "<article class='card'>No products found.</article>";
            return;
        }

        grid.innerHTML = filtered
            .map(
                (product) => `
                <article class="product-card">
                    <img class="product-cover" src="${escapeHtml(safeImageUrl(product.image_url) || fallbackProductImage(product.name, "640x480"))}" alt="${escapeHtml(product.name)}" loading="lazy" />
                    <div class="product-title-row">
                        <h3>${escapeHtml(product.name)}</h3>
                        <span class="price-chip">${currency(product.price)}</span>
                    </div>
                    <p>${escapeHtml(product.description.slice(0, 120))}</p>
                    <div class="meta">
                        <span class="star-row">${stars(product.average_rating)}</span>
                        <span>${product.average_rating}/5</span>
                    </div>
                    <div class="meta">
                        <span>Vendor: ${escapeHtml(product.vendor.business_name || product.vendor.username)}</span>
                        <span class="stock-inline ${product.stock_quantity < 5 ? "low" : ""}">
                            ${product.stock_quantity < 1 ? "Out of stock" : `${product.stock_quantity} left`}
                        </span>
                    </div>
                    <div class="actions">
                        <a class="inline-link" href="/products/${product.id}/">View Details</a>
                        <button data-add-cart="${product.id}" type="button" ${product.stock_quantity < 1 ? "disabled" : ""}>Add to Cart</button>
                    </div>
                </article>
            `
            )
            .join("");
    }

    searchForm?.addEventListener("submit", (event) => {
        event.preventDefault();
        renderProducts();
    });

    searchInput?.addEventListener("input", () => {
        renderProducts();
    });

    categoryPills?.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-category-pill]");
        if (!button) {
            return;
        }
        activeCategory = button.dataset.categoryPill || "All";
        renderCategoryPills();
        renderProducts();
    });

    grid?.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-add-cart]");
        if (!button) {
            return;
        }
        if (!guardRole(["customer"])) {
            return;
        }

        try {
            await api("/api/cart/", {
                method: "POST",
                body: {
                    product_id: Number(button.dataset.addCart),
                    quantity: 1,
                },
            });
            showToast("Added to cart");
        } catch (error) {
            showToast(error.message, true);
        }
    });

    const data = await api("/api/products/");
    allProducts = data.products || [];
    updateHeroStats();
    renderCategoryPills();
    renderProducts();
}

async function loadAuthPage() {
    if (currentUser) {
        showToast("You are already logged in");
    }

    const loginForm = document.getElementById("login-form");
    const registerForm = document.getElementById("register-form");

    loginForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const formData = new FormData(loginForm);
        try {
            await api("/api/auth/login/", {
                method: "POST",
                body: {
                    username: formData.get("username"),
                    password: formData.get("password"),
                },
            });
            showToast("Logged in");
            window.location.href = "/";
        } catch (error) {
            showToast(error.message, true);
        }
    });

    registerForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const formData = new FormData(registerForm);
        try {
            await api("/api/auth/register/", {
                method: "POST",
                body: {
                    username: formData.get("username"),
                    email: formData.get("email"),
                    password: formData.get("password"),
                    role: formData.get("role"),
                    business_name: formData.get("business_name"),
                },
            });
            showToast("Account created");
            window.location.href = "/";
        } catch (error) {
            showToast(error.message, true);
        }
    });
}

async function loadProductPage() {
    const pageRoot = document.getElementById("product-page");
    if (!pageRoot) {
        return;
    }

    const productId = Number(pageRoot?.dataset.productId);
    const detail = document.getElementById("product-detail");
    const reviewsList = document.getElementById("reviews-list");
    const reviewSummary = document.getElementById("review-summary");
    const reviewForm = document.getElementById("review-form");
    const relatedProducts = document.getElementById("related-products");

    function buildReviewSummary(reviews = []) {
        if (!reviews.length) {
            return `
                <article class="review-item">
                    <strong>No ratings yet</strong>
                    <p>Be the first buyer to share a review.</p>
                </article>
            `;
        }

        const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
        reviews.forEach((review) => {
            const key = Number(review.rating);
            if (counts[key] !== undefined) {
                counts[key] += 1;
            }
        });

        return [5, 4, 3, 2, 1]
            .map((rating) => {
                const value = counts[rating];
                const width = Math.round((value / reviews.length) * 100);
                return `
                    <div class="rating-row">
                        <span>${rating} star</span>
                        <span class="rating-bar"><span style="width:${width}%"></span></span>
                        <span>${value}</span>
                    </div>
                `;
            })
            .join("");
    }

    async function renderRelatedProducts(product) {
        if (!relatedProducts) {
            return;
        }

        let related = [];
        const searchToken = product.category || product.name.split(" ")[0] || "";
        try {
            const relatedData = await api(`/api/products/?search=${encodeURIComponent(searchToken)}`);
            related = relatedData.products.filter((item) => item.id !== product.id).slice(0, 4);
            if (!related.length) {
                const fallback = await api("/api/products/");
                related = fallback.products.filter((item) => item.id !== product.id).slice(0, 4);
            }
        } catch {
            related = [];
        }

        if (!related.length) {
            relatedProducts.innerHTML = "<p>No related products found right now.</p>";
            return;
        }

            relatedProducts.innerHTML = related
            .map((item) => {
                const image = safeImageUrl(item.image_url) || fallbackProductImage(item.name, "680x420");
                return `
                    <article class="related-card">
                        <img class="related-image" src="${escapeHtml(image)}" alt="${escapeHtml(item.name)}" loading="lazy" />
                        <h4>${escapeHtml(item.name)}</h4>
                        <div class="related-meta">
                            <span>${currency(item.price)}</span>
                            <span class="star-row">${stars(item.average_rating)}</span>
                        </div>
                        <div class="actions">
                            <a class="inline-link" href="/products/${item.id}/">View</a>
                            <button data-add-related="${item.id}" type="button">Add</button>
                        </div>
                    </article>
                `;
            })
            .join("");
    }

    relatedProducts?.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-add-related]");
        if (!button) {
            return;
        }
        if (!guardRole(["customer"])) {
            return;
        }

        try {
            await api("/api/cart/", {
                method: "POST",
                body: {
                    product_id: Number(button.dataset.addRelated),
                    quantity: 1,
                },
            });
            showToast("Related item added to cart");
        } catch (error) {
            showToast(error.message, true);
        }
    });

    async function render() {
        const data = await api(`/api/products/${productId}/`);
        const product = data.product;
        const productImage = safeImageUrl(product.image_url) || fallbackProductImage(product.name, "1200x1200");
        const thumbImages = [
            productImage,
            productImage,
            productImage,
            productImage,
        ];
        const stockClass = product.stock_quantity > 0 ? "" : "out";
        const stockLabel = product.stock_quantity > 0 ? `${product.stock_quantity} in stock` : "Out of stock";

        detail.innerHTML = `
            <div class="pdp-gallery">
                <div class="pdp-main-image-wrap">
                    <img class="pdp-main-image" src="${escapeHtml(productImage)}" alt="${escapeHtml(product.name)}" />
                    <span class="pdp-tag">Top Pick</span>
                </div>
                <div class="pdp-thumbs">
                    ${thumbImages
                        .map(
                            (image, index) => `
                        <div class="pdp-thumb">
                            <img src="${escapeHtml(image)}" alt="${escapeHtml(product.name)} view ${index + 1}" loading="lazy" />
                        </div>
                    `
                        )
                        .join("")}
                </div>
            </div>

            <div>
                <p class="eyebrow">${escapeHtml(product.category || "General")}</p>
                <div class="pdp-title-row">
                    <h2>${escapeHtml(product.name)}</h2>
                    <span class="pdp-rating-chip">
                        <span class="star-row">${stars(product.average_rating)}</span>
                        <span>${product.average_rating}/5</span>
                    </span>
                </div>
            </div>

            <div class="pdp-price-strip">
                <span class="pdp-price">${currency(product.price)}</span>
                <span class="stock-pill ${stockClass}">${stockLabel}</span>
            </div>

            <p class="pdp-description">${escapeHtml(product.description)}</p>

            <div class="pdp-shop-meta">
                <p>Sold by <strong>${escapeHtml(product.vendor.business_name || product.vendor.username)}</strong></p>
                <p class="subtle">Free shipping on qualifying orders. Easy 14-day returns.</p>
            </div>

            <div class="pdp-action-row">
                <div class="qty-stepper">
                    <button id="qty-minus" type="button">-</button>
                    <input id="detail-qty" type="number" min="1" max="${Math.max(product.stock_quantity, 1)}" value="1" />
                    <button id="qty-plus" type="button">+</button>
                </div>
                <button id="add-cart-detail" type="button" ${product.stock_quantity < 1 ? "disabled" : ""}>Add to Cart</button>
                <button id="buy-now-detail" class="secondary-btn" type="button" ${product.stock_quantity < 1 ? "disabled" : ""}>Buy Now</button>
            </div>

            <div class="pdp-trust-grid">
                <article class="trust-item">Secure checkout</article>
                <article class="trust-item">Fast dispatch</article>
                <article class="trust-item">Buyer protection</article>
            </div>
        `;

        if (reviewSummary) {
            reviewSummary.innerHTML = buildReviewSummary(product.reviews);
        }

        reviewsList.innerHTML = product.reviews.length
            ? product.reviews
                  .map(
                      (review) => `
                <article class="review-item">
                    <strong>${escapeHtml(review.customer)}</strong>
                    <p class="star-row">${stars(review.rating)} (${review.rating}/5)</p>
                    <p>${escapeHtml(review.comment || "No comment")}</p>
                    <p class="subtle">${new Date(review.created_at).toLocaleDateString()}</p>
                </article>
            `
                  )
                  .join("")
            : "<p>No reviews yet.</p>";

        await renderRelatedProducts(product);

        const qtyInput = document.getElementById("detail-qty");
        const minusButton = document.getElementById("qty-minus");
        const plusButton = document.getElementById("qty-plus");

        function selectedQty() {
            const max = Math.max(1, product.stock_quantity);
            const current = Math.max(1, Math.min(max, Number(qtyInput?.value) || 1));
            if (qtyInput) {
                qtyInput.value = String(current);
            }
            return current;
        }

        minusButton?.addEventListener("click", () => {
            if (!qtyInput) {
                return;
            }
            qtyInput.value = String(Math.max(1, selectedQty() - 1));
        });

        plusButton?.addEventListener("click", () => {
            if (!qtyInput) {
                return;
            }
            qtyInput.value = String(Math.min(Math.max(1, product.stock_quantity), selectedQty() + 1));
        });

        qtyInput?.addEventListener("change", () => {
            selectedQty();
        });

        const addButton = document.getElementById("add-cart-detail");
        addButton?.addEventListener("click", async () => {
            if (!guardRole(["customer"])) {
                return;
            }
            try {
                await api("/api/cart/", {
                    method: "POST",
                    body: { product_id: productId, quantity: selectedQty() },
                });
                showToast("Added to cart");
            } catch (error) {
                showToast(error.message, true);
            }
        });

        const buyNowButton = document.getElementById("buy-now-detail");
        buyNowButton?.addEventListener("click", async () => {
            if (!guardRole(["customer"])) {
                return;
            }
            try {
                await api("/api/cart/", {
                    method: "POST",
                    body: { product_id: productId, quantity: selectedQty() },
                });
                window.location.href = "/cart/";
            } catch (error) {
                showToast(error.message, true);
            }
        });
    }

    reviewForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!guardRole(["customer"])) {
            return;
        }
        const formData = new FormData(reviewForm);
        try {
            await api(`/api/products/${productId}/reviews/`, {
                method: "POST",
                body: {
                    rating: Number(formData.get("rating")),
                    comment: formData.get("comment"),
                },
            });
            showToast("Review submitted");
            reviewForm.reset();
            await render();
        } catch (error) {
            showToast(error.message, true);
        }
    });

    await render();
}

async function loadCartPage() {
    if (!guardRole(["customer"])) {
        return;
    }

    const cartItemsEl = document.getElementById("cart-items");
    const cartItemCountEl = document.getElementById("cart-item-count");
    const cartSubtotalEl = document.getElementById("cart-subtotal");
    const cartShippingEl = document.getElementById("cart-shipping");
    const cartSavingsEl = document.getElementById("cart-savings");
    const cartTotalEl = document.getElementById("cart-total");
    const cartSuggestions = document.getElementById("cart-suggestions");
    const checkoutForm = document.getElementById("checkout-form");

    async function renderSuggestions(excludedProductIds = []) {
        if (!cartSuggestions) {
            return;
        }

        const data = await api("/api/products/");
        const suggestions = data.products.filter((product) => !excludedProductIds.includes(product.id)).slice(0, 4);
        if (!suggestions.length) {
            cartSuggestions.innerHTML = "<p>No suggestions available right now.</p>";
            return;
        }

        cartSuggestions.innerHTML = suggestions
            .map(
                (product) => `
                    <article class="related-card">
                        <img class="related-image" src="${escapeHtml(safeImageUrl(product.image_url) || fallbackProductImage(product.name, "680x420"))}" alt="${escapeHtml(product.name)}" loading="lazy" />
                        <h4>${escapeHtml(product.name)}</h4>
                        <div class="related-meta">
                            <span>${currency(product.price)}</span>
                            <span class="star-row">${stars(product.average_rating)}</span>
                        </div>
                        <div class="actions">
                            <a class="inline-link" href="/products/${product.id}/">View</a>
                            <button data-add-suggestion="${product.id}" type="button">Add</button>
                        </div>
                    </article>
                `
            )
            .join("");
    }

    async function updateItemQuantity(itemId, quantity) {
        await api(`/api/cart/${itemId}/`, {
            method: "PUT",
            body: { quantity: Number(quantity) },
        });
    }

    async function renderCart() {
        const data = await api("/api/cart/");
        const subtotal = Number(data.total || 0);
        const shippingFee = subtotal > 120 || subtotal === 0 ? 0 : 7.99;
        const shippingSavings = subtotal > 120 ? 7.99 : 0;
        const grandTotal = subtotal + shippingFee;

        if (cartItemCountEl) {
            const units = data.items.reduce((sum, item) => sum + Number(item.quantity), 0);
            cartItemCountEl.textContent = `${units} item${units === 1 ? "" : "s"}`;
        }
        if (cartSubtotalEl) {
            cartSubtotalEl.textContent = currency(subtotal);
        }
        if (cartShippingEl) {
            cartShippingEl.textContent = shippingFee === 0 ? "Free" : currency(shippingFee);
        }
        if (cartSavingsEl) {
            cartSavingsEl.textContent = shippingSavings > 0 ? `-${currency(shippingSavings)}` : currency(0);
        }
        cartTotalEl.textContent = currency(grandTotal);

        await renderSuggestions(data.items.map((item) => item.product_id));

        if (!data.items.length) {
            cartItemsEl.innerHTML = "<p>Your cart is empty. Add something amazing from the marketplace.</p>";
            return;
        }

        cartItemsEl.innerHTML = data.items
            .map(
                (item) => `
                <article class="cart-row cart-item-modern">
                    <div class="cart-item-head">
                        <img class="cart-item-image" src="${escapeHtml(safeImageUrl(item.image_url) || fallbackProductImage(item.name, "300x300"))}" alt="${escapeHtml(item.name)}" />
                        <div>
                            <div class="cart-item-title">
                                <strong>${escapeHtml(item.name)}</strong>
                                <span class="cart-line-price">${currency(item.subtotal)}</span>
                            </div>
                            <p class="cart-item-meta">${currency(item.price)} each • Sold by ${escapeHtml(item.vendor)}</p>
                            <p class="cart-item-meta">Stock available: ${item.stock_quantity}</p>
                        </div>
                    </div>
                    <div class="cart-item-controls">
                        <button class="ghost-small" data-dec-item="${item.id}" type="button">-</button>
                        <input data-qty-input="${item.id}" type="number" min="1" max="${item.stock_quantity}" value="${item.quantity}" />
                        <button class="ghost-small" data-inc-item="${item.id}" type="button">+</button>
                        <button data-update-item="${item.id}" type="button">Update</button>
                        <button class="secondary-btn" data-remove-item="${item.id}" type="button">Remove</button>
                    </div>
                </article>
            `
            )
            .join("");
    }

    cartItemsEl?.addEventListener("click", async (event) => {
        const removeButton = event.target.closest("button[data-remove-item]");
        const updateButton = event.target.closest("button[data-update-item]");
        const incButton = event.target.closest("button[data-inc-item]");
        const decButton = event.target.closest("button[data-dec-item]");

        try {
            if (removeButton) {
                await api(`/api/cart/${removeButton.dataset.removeItem}/`, { method: "DELETE" });
                showToast("Item removed");
                await renderCart();
            }

            if (incButton || decButton) {
                const id = Number((incButton || decButton).dataset.incItem || (incButton || decButton).dataset.decItem);
                const qtyInput = cartItemsEl.querySelector(`input[data-qty-input='${id}']`);
                const current = Number(qtyInput?.value || 1);
                const next = incButton ? current + 1 : Math.max(1, current - 1);
                await updateItemQuantity(id, next);
                showToast("Cart updated");
                await renderCart();
            }

            if (updateButton) {
                const id = updateButton.dataset.updateItem;
                const qtyInput = cartItemsEl.querySelector(`input[data-qty-input='${id}']`);
                await updateItemQuantity(id, Number(qtyInput.value));
                showToast("Cart updated");
                await renderCart();
            }
        } catch (error) {
            showToast(error.message, true);
        }
    });

    cartSuggestions?.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-add-suggestion]");
        if (!button) {
            return;
        }

        try {
            await api("/api/cart/", {
                method: "POST",
                body: {
                    product_id: Number(button.dataset.addSuggestion),
                    quantity: 1,
                },
            });
            showToast("Added to cart");
            await renderCart();
        } catch (error) {
            showToast(error.message, true);
        }
    });

    checkoutForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const formData = new FormData(checkoutForm);
        try {
            const response = await api("/api/checkout/", {
                method: "POST",
                body: { shipping_address: formData.get("shipping_address") },
            });
            showToast(`Order #${response.order.id} placed`);
            checkoutForm.reset();
            await renderCart();
        } catch (error) {
            showToast(error.message, true);
        }
    });

    await renderCart();
}

function renderOrderCard(order, canUpdateStatus) {
    const itemHtml = order.items
        .map(
            (item) => `
            <li>${escapeHtml(item.product_name)} x ${item.quantity} (${currency(item.line_total)})</li>
        `
        )
        .join("");

    const statusOptions = ["pending", "processing", "shipped", "delivered", "cancelled"]
        .map((status) => `<option value="${status}" ${order.status === status ? "selected" : ""}>${status}</option>`)
        .join("");

    return `
        <article class="order-card">
            <div class="meta">
                <strong>Order #${order.id}</strong>
                <span class="order-status">${escapeHtml(order.status)}</span>
            </div>
            <p>Tracking: ${escapeHtml(order.tracking_code)}</p>
            <p>Total: ${currency(order.total_amount)}</p>
            <p>Address: ${escapeHtml(order.shipping_address)}</p>
            <ul>${itemHtml}</ul>
            ${
                canUpdateStatus
                    ? `<div class="actions">
                        <select data-status-select="${order.id}">${statusOptions}</select>
                        <input data-note-input="${order.id}" placeholder="Status note" value="${escapeHtml(order.status_note || "")}" />
                        <button data-status-btn="${order.id}" type="button">Update Status</button>
                    </div>`
                    : ""
            }
        </article>
    `;
}

async function loadOrdersPage() {
    if (!guardRole(["customer", "vendor", "admin"])) {
        return;
    }

    const list = document.getElementById("orders-list");
    const canUpdateStatus = ["vendor", "admin"].includes(currentUser.role);

    async function renderOrders() {
        const data = await api("/api/orders/");
        if (!data.orders.length) {
            list.innerHTML = "<p>No orders found.</p>";
            return;
        }
        list.innerHTML = data.orders.map((order) => renderOrderCard(order, canUpdateStatus)).join("");
    }

    list?.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-status-btn]");
        if (!button) {
            return;
        }

        const orderId = button.dataset.statusBtn;
        const status = list.querySelector(`select[data-status-select='${orderId}']`).value;
        const statusNote = list.querySelector(`input[data-note-input='${orderId}']`).value;

        try {
            await api(`/api/orders/${orderId}/status/`, {
                method: "PATCH",
                body: {
                    status,
                    status_note: statusNote,
                },
            });
            showToast("Status updated");
            await renderOrders();
        } catch (error) {
            showToast(error.message, true);
        }
    });

    await renderOrders();
}

async function loadVendorPage() {
    if (!guardRole(["vendor", "admin"])) {
        return;
    }

    const form = document.getElementById("vendor-product-form");
    const productsEl = document.getElementById("vendor-products");
    const ordersEl = document.getElementById("vendor-orders");

    async function renderVendorData() {
        const productsData = await api("/api/vendor/products/");
        const ordersData = await api("/api/vendor/orders/");

        productsEl.innerHTML = productsData.products.length
            ? `<div class="mini-table">${productsData.products
                  .map(
                      (product) => `
                    <article class="table-row">
                        <div><strong>${escapeHtml(product.name)}</strong></div>
                        <div>${currency(product.price)}</div>
                        <div>Stock: ${product.stock_quantity}</div>
                        <div>Rating: ${product.average_rating}</div>
                    </article>
                `
                  )
                  .join("")}</div>`
            : "<p>No products listed yet.</p>";

        ordersEl.innerHTML = ordersData.orders.length
            ? `<div class="mini-table">${ordersData.orders
                  .map(
                      (item) => `
                    <article class="table-row">
                        <div><strong>Order #${item.order_id}</strong></div>
                        <div>${escapeHtml(item.product)}</div>
                        <div>${item.quantity} pcs</div>
                        <div>${currency(item.line_total)} (${escapeHtml(item.order_status)})</div>
                    </article>
                `
                  )
                  .join("")}</div>`
            : "<p>No vendor orders yet.</p>";
    }

    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const formData = new FormData(form);
        try {
            await api("/api/products/", {
                method: "POST",
                body: {
                    name: formData.get("name"),
                    description: formData.get("description"),
                    category: formData.get("category"),
                    price: Number(formData.get("price")),
                    stock_quantity: Number(formData.get("stock_quantity")),
                    image_url: formData.get("image_url"),
                },
            });
            showToast("Product published");
            form.reset();
            await renderVendorData();
        } catch (error) {
            showToast(error.message, true);
        }
    });

    await renderVendorData();
}

async function loadAdminPage() {
    if (!guardRole(["admin"])) {
        return;
    }

    const usersEl = document.getElementById("admin-users");
    const productsEl = document.getElementById("admin-products");
    const ordersEl = document.getElementById("admin-orders");

    async function renderAdminData() {
        const [statsData, usersData, productsData, ordersData] = await Promise.all([
            api("/api/admin/dashboard/"),
            api("/api/admin/users/"),
            api("/api/admin/products/"),
            api("/api/admin/orders/"),
        ]);

        const stats = statsData.stats;
        document.getElementById("stat-users").textContent = stats.users;
        document.getElementById("stat-vendors").textContent = stats.vendors;
        document.getElementById("stat-customers").textContent = stats.customers;
        document.getElementById("stat-products").textContent = stats.products;
        document.getElementById("stat-orders").textContent = stats.orders;
        document.getElementById("stat-revenue").textContent = currency(stats.revenue);

        usersEl.innerHTML = `<div class="mini-table">${usersData.users
            .map(
                (user) => `
            <article class="table-row">
                <div>${escapeHtml(user.username)}</div>
                <div>${escapeHtml(user.email)}</div>
                <div>
                    <select data-user-role="${user.id}">
                        <option value="customer" ${user.role === "customer" ? "selected" : ""}>customer</option>
                        <option value="vendor" ${user.role === "vendor" ? "selected" : ""}>vendor</option>
                        <option value="admin" ${user.role === "admin" ? "selected" : ""}>admin</option>
                    </select>
                </div>
                <div><button data-user-save="${user.id}" type="button">Save</button></div>
            </article>
        `
            )
            .join("")}</div>`;

        productsEl.innerHTML = `<div class="mini-table">${productsData.products
            .map(
                (product) => `
            <article class="table-row">
                <div>#${product.id} ${escapeHtml(product.name)}</div>
                <div>${escapeHtml(product.vendor.username)}</div>
                <div>
                    <select data-product-active="${product.id}">
                        <option value="true" ${product.is_active ? "selected" : ""}>active</option>
                        <option value="false" ${!product.is_active ? "selected" : ""}>inactive</option>
                    </select>
                </div>
                <div><button data-product-save="${product.id}" type="button">Save</button></div>
            </article>
        `
            )
            .join("")}</div>`;

        ordersEl.innerHTML = `<div class="mini-table">${ordersData.orders
            .map(
                (order) => `
            <article class="table-row">
                <div>Order #${order.id}</div>
                <div>${escapeHtml(order.customer.username)}</div>
                <div>
                    <select data-order-status="${order.id}">
                        <option value="pending" ${order.status === "pending" ? "selected" : ""}>pending</option>
                        <option value="processing" ${order.status === "processing" ? "selected" : ""}>processing</option>
                        <option value="shipped" ${order.status === "shipped" ? "selected" : ""}>shipped</option>
                        <option value="delivered" ${order.status === "delivered" ? "selected" : ""}>delivered</option>
                        <option value="cancelled" ${order.status === "cancelled" ? "selected" : ""}>cancelled</option>
                    </select>
                </div>
                <div><button data-order-save="${order.id}" type="button">Save</button></div>
            </article>
        `
            )
            .join("")}</div>`;
    }

    usersEl?.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-user-save]");
        if (!button) {
            return;
        }
        const userId = button.dataset.userSave;
        const role = usersEl.querySelector(`select[data-user-role='${userId}']`).value;
        try {
            await api("/api/admin/users/", {
                method: "PATCH",
                body: { user_id: Number(userId), role },
            });
            showToast("User role updated");
            await renderAdminData();
        } catch (error) {
            showToast(error.message, true);
        }
    });

    productsEl?.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-product-save]");
        if (!button) {
            return;
        }
        const productId = button.dataset.productSave;
        const value = productsEl.querySelector(`select[data-product-active='${productId}']`).value;
        try {
            await api("/api/admin/products/", {
                method: "PATCH",
                body: { product_id: Number(productId), is_active: value === "true" },
            });
            showToast("Product status updated");
            await renderAdminData();
        } catch (error) {
            showToast(error.message, true);
        }
    });

    ordersEl?.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-order-save]");
        if (!button) {
            return;
        }
        const orderId = button.dataset.orderSave;
        const status = ordersEl.querySelector(`select[data-order-status='${orderId}']`).value;
        try {
            await api("/api/admin/orders/", {
                method: "PATCH",
                body: { order_id: Number(orderId), status },
            });
            showToast("Order updated");
            await renderAdminData();
        } catch (error) {
            showToast(error.message, true);
        }
    });

    await renderAdminData();
}

document.getElementById("logout-btn")?.addEventListener("click", async () => {
    try {
        await api("/api/auth/logout/", { method: "POST", body: {} });
        showToast("Logged out");
        window.location.href = "/";
    } catch (error) {
        showToast(error.message, true);
    }
});

window.addEventListener("DOMContentLoaded", async () => {
    await loadSession();

    const page = document.body.dataset.page;
    const routes = {
        home: loadHomePage,
        auth: loadAuthPage,
        product: loadProductPage,
        cart: loadCartPage,
        orders: loadOrdersPage,
        vendor: loadVendorPage,
        admin: loadAdminPage,
    };

    if (routes[page]) {
        try {
            await routes[page]();
        } catch (error) {
            showToast(error.message, true);
        }
    }
});
