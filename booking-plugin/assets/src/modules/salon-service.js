import { getApiRoot } from "./api-runtime.js";
import { authenticatedFetch } from "./authenticated-fetch.js";


// Định nghĩa header mặc định cho các request đến backend API.
// Chuyển đổi dữ liệu address từ backend API sang định dạng view-friendly.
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


// Chuyển đổi dữ liệu salon từ backend API sang định dạng view-friendly.
function toViewSalon(salon) {
  return {
    id: salon.id,
    companyId: salon.companyId || salon.company_id || "",
    name: salon.name || "",
    email: salon.email || "",
    addressId: salon.addressId || "",
    address: toViewAddress(salon.address),
    createdAt: salon.createdAt || "",
    updatedAt: salon.updatedAt || ""
  };
}


// Hàm gửi request đến backend API. 
// Nếu response không ok, throw error với message rõ ràng hơn.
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

// Lấy danh sách salon của một công ty dựa trên companyId. 
// Nếu không có salon nào, trả về mảng rỗng.
export async function fetchSalonsByCompany(companyId) {
  if (!companyId) return [];
  const data = await request(`/company/${companyId}/salons`);
  return Array.isArray(data) ? data.map(toViewSalon) : [];
}

export async function fetchSalon(id) {
  if (!id) return null;
  const data = await request(`/salons/${id}`);
  return data ? toViewSalon(data) : null;
}

// Tạo mới một salon cho công ty với companyId. 
// Trả về salon vừa tạo.
export async function createSalon(companyId, input) {
  const created = await request(`/company/${companyId}/salons`, {
    method: "POST",
    body: JSON.stringify(input)
  });

  return toViewSalon(created);
}

// Cập nhật thông tin salon với id. 
// Trả về salon vừa cập nhật.
export async function updateSalon(id, patch) {
  const updated = await request(`/salons/${id}`, {
    method: "PUT",
    body: JSON.stringify(patch)
  });

  return toViewSalon(updated);
}


// Xóa salon với id.
export async function deleteSalon(id) {
  return request(`/salons/${id}`, { method: "DELETE" });
}
