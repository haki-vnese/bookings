import { getApiRoot } from "./api-runtime.js";
import { authenticatedFetch } from "./authenticated-fetch.js";

// Chuẩn hóa object Address từ API để dùng trong form. Field optional được đổi
// thành chuỗi rỗng để page Companies gán trực tiếp vào input.
function toViewAddress(address) {
  return {
    id: address?.id || "",
    line1: address?.line1 || "",
    line2: address?.line2 || "",
    city: address?.city || "",
    state: address?.state || "",
    postalCode: address?.postalCode || "",
    country: address?.country || ""
  };
}

// Giữ một model frontend ổn định dù API trả về field audit/address nullable.
// Nhờ vậy company.js không phải xử lý null lặp lại nhiều chỗ.
function toViewCompany(company) {
  return {
    id: company.id,
    name: company.name || "",
    email: company.email || "",
    phone: company.phone || "",
    addressId: company.addressId || "",
    address: toViewAddress(company.address),
    createdAt: company.createdAt || "",
    updatedAt: company.updatedAt || "",
    createdBy: company.createdBy || "",
    updatedBy: company.updatedBy || ""
  };
}

// Wrapper request dùng chung cho mọi action Company. Tập trung xử lý JSON
// headers, response 204 và message lỗi trả về từ backend.
async function request(path = "", options = {}) {
  const response = await authenticatedFetch(`${getApiRoot()}${path}`, options);

  if (!response.ok) {
    let message = `Request failed: ${response.status}`;
    try {
      const error = await response.json();
      message = error?.message || error?.error || message;
    } catch (_) {
    }
    throw new Error(message);
  }

  if (response.status === 204) return null;

  return response.json();
}

// Các hàm CRUD cố ý trả về view model, không trả raw API row. UI không cần biết
// backend dùng casing gì hoặc field database nào có thể null.
export async function fetchCompanies() {
  const data = await request("/companies");
  return Array.isArray(data) ? data.map(toViewCompany) : [];
}

export async function createCompany(input) {
  const created = await request("/companies", {
    method: "POST",
    body: JSON.stringify(input)
  });

  return toViewCompany(created);
}

export async function updateCompany(id, patch) {
  const updated = await request(`/companies/${id}`, {
    method: "PUT",
    body: JSON.stringify(patch)
  });

  return toViewCompany(updated);
}

export async function deleteCompany(id) {
  return request(`/companies/${id}`, { method: "DELETE" });
}
