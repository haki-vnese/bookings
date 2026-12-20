// Category API client:
// - Tất cả thao tác dữ liệu Category đi qua backend `/api/categories`.
// - UI module (`category.js`) chỉ gọi các hàm ở file này, không gọi fetch trực tiếp.

import { getCategoryApiBase } from "./api-runtime.js";
import { authenticatedFetch } from "./authenticated-fetch.js";

// Hàm request chung:
// 1) Gửi HTTP request tới backend
// 2) Chuẩn hóa lỗi trả về thành Error(message)
// 3) Parse JSON response cho caller
async function request(path = "", options = {}) {
  const { salonId = "", headers: extraHeaders = {}, ...fetchOptions } = options;
  const response = await authenticatedFetch(`${getCategoryApiBase()}${path}`, {
    ...fetchOptions,
    headers: salonId ? { ...extraHeaders, "x-salon-id": salonId } : extraHeaders
  });

  // Backend trả status != 2xx: cố lấy message chuẩn từ body lỗi.
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const error = new Error(data?.message || data?.error || `Request failed: ${response.status}`);
    if (response.status === 409 && data?.inactiveCategory) {
      error.inactiveCategory = data.inactiveCategory;
    }
    throw error;
  }

  // Trường hợp endpoint trả 204 No Content.
  if (response.status === 204) return null;

  return response.json();
}

// Mapping model backend -> model UI.
// Backend trả camelCase kiểu controller (`isActive`),
// còn UI cần object ổn định để render table/toggle.
function toViewCategory(apiCategory) {
  return {
    id: apiCategory.id,
    name: apiCategory.name,
    color: apiCategory.color || "",
    active: Boolean(apiCategory.isActive),
    online: apiCategory.online ?? true,
    checkin: apiCategory.checkin ?? true,
    description: apiCategory.description || ""
  };
}

// Lấy danh sách categories cho tab Category.
export async function fetchCategories(options = {}) {
  const data = await request("/", { salonId: options.salonId });
  return Array.isArray(data) ? data.map(toViewCategory) : [];
}

// Seed default categories nếu bảng đang trống.
// Gọi endpoint backend để backend tự quyết định seed hay bỏ qua.
export async function seedCategoriesIfEmpty(options = {}) {
  return request("/seed", { method: "POST", salonId: options.salonId });
}

// Tạo category mới từ dữ liệu form UI.
export async function createCategory(input, options = {}) {
  const created = await request("/", {
    salonId: options.salonId,
    method: "POST",
    body: JSON.stringify({
      name: input.name,
      description: input.description || "",
      color: input.color || "",
      online: Boolean(input.online),
      checkin: Boolean(input.checkin)
    })
  });

  return toViewCategory(created);
}

// Update category theo kiểu patch:
// chỉ field nào có trong `patch` thì mới gửi lên backend.
export async function updateCategory(id, patch, options = {}) {
  const payload = {};

  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.description !== undefined) payload.description = patch.description;
  if (patch.color !== undefined) payload.color = patch.color;
  if (patch.active !== undefined) payload.isActive = Boolean(patch.active);
  if (patch.online !== undefined) payload.online = Boolean(patch.online);
  if (patch.checkin !== undefined) payload.checkin = Boolean(patch.checkin);

  const updated = await request(`/${id}`, {
    salonId: options.salonId,
    method: "PUT",
    body: JSON.stringify(payload)
  });

  return toViewCategory(updated);
}

// Deactivate the shared category through the existing delete endpoint.
export async function deleteCategory(id, options = {}) {
  return request(`/${id}`, { method: "DELETE", salonId: options.salonId });
}
