import {
  createCompany,
  deleteCompany,
  fetchCompanies,
  updateCompany
} from "./company-service.js";

// Page render row table bằng HTML string, nên các giá trị động phải được escape
// trước khi insert để không làm hỏng markup hoặc vô tình cho phép HTML.
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Thêm chuỗi search đã tính sẵn cho từng Company. Khi search chỉ cần so sánh
// một field lowercased trên mỗi row nên nhẹ hơn.
function normalizeCompany(company) {
  const address = company.address || {};
  const searchable = [
    company.name,
    company.email,
    company.phone,
    address.line1,
    address.city,
    address.state,
    address.postalCode,
    address.country
  ].join(" ").toLowerCase();

  return {
    ...company,
    searchable
  };
}

// Render object Address normalized thành chuỗi gọn cho table. Field optional
// rỗng được bỏ qua để address chưa đủ thông tin vẫn hiển thị sạch.
function formatAddress(address) {
  const parts = [
    address?.line1,
    address?.line2,
    address?.city,
    address?.state,
    address?.postalCode,
    address?.country
  ].filter(Boolean);

  return parts.join(", ");
}

// Row table được render lại mỗi khi local state đổi. Button chỉ giữ company id;
// object Company đầy đủ được lookup từ state khi click.
function companyRows(companies) {
  return companies.map(function (company) {
    return `
      <tr>
        <td>${escapeHtml(company.name)}</td>
        <td>${escapeHtml(company.email)}</td>
        <td>${escapeHtml(company.phone)}</td>
        <td>${escapeHtml(formatAddress(company.address))}</td>
        <td>${escapeHtml(company.updatedAt ? new Date(company.updatedAt).toLocaleDateString() : "")}</td>
        <td>
          <button class="company-edit-btn admin-action-btn admin-edit-btn" data-id="${escapeHtml(company.id)}" title="Edit company">
            <i class="fa-regular fa-pen-to-square"></i>
          </button>
          <button class="company-delete-btn admin-action-btn admin-delete-btn" data-id="${escapeHtml(company.id)}" title="Delete company">
            <i class="fa-regular fa-trash-can"></i>
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

// Xử lý empty-state dùng chung để khi load lỗi, search không có kết quả hoặc
// delete hết dữ liệu thì table vẫn có thông báo rõ ràng.
function renderTableRows(tableBody, companies) {
  if (!companies.length) {
    tableBody.innerHTML = "<tr class='company-empty-row admin-empty-row'><td colspan='6'>No companies found.</td></tr>";
    return;
  }

  tableBody.innerHTML = companyRows(companies);
}

// Đọc form slide-over thành payload đúng format backend cần. Address được lồng
// trong payload vì Company lưu `address_id`, còn UI cho edit chi tiết address
// trực tiếp.
function companyPayloadFromForm(form) {
  return {
    name: form.querySelector('[name="name"]').value.trim(),
    email: form.querySelector('[name="email"]').value.trim(),
    phone: form.querySelector('[name="phone"]').value.trim(),
    address: {
      line1: form.querySelector('[name="line1"]').value.trim(),
      line2: form.querySelector('[name="line2"]').value.trim(),
      city: form.querySelector('[name="city"]').value.trim(),
      state: form.querySelector('[name="state"]').value.trim(),
      postalCode: form.querySelector('[name="postalCode"]').value.trim(),
      country: form.querySelector('[name="country"]').value.trim()
    }
  };
}

// Validation frontend bám theo các field bắt buộc ở backend để user nhận lỗi
// ngay trước khi gửi request.
function validateCompanyPayload(payload) {
  if (!payload.name) return "Company name is required.";
  if (!payload.email) return "Company email is required.";
  if (!payload.phone) return "Company phone is required.";
  if (!payload.address.line1) return "Address line 1 is required.";
  if (!payload.address.city) return "City is required.";
  if (!payload.address.state) return "State is required.";
  if (!payload.address.postalCode) return "Postal code is required.";
  if (!payload.address.country) return "Country is required.";
  return "";
}

// Điền dữ liệu vào form cho cả create và edit mode. Create mode mặc định
// country là Canada vì deployment salon hiện đang dùng ở Canada.
function setFormValues(form, company) {
  const address = company?.address || {};
  form.querySelector('[name="name"]').value = company?.name || "";
  form.querySelector('[name="email"]').value = company?.email || "";
  form.querySelector('[name="phone"]').value = company?.phone || "";
  form.querySelector('[name="line1"]').value = address.line1 || "";
  form.querySelector('[name="line2"]').value = address.line2 || "";
  form.querySelector('[name="city"]').value = address.city || "";
  form.querySelector('[name="state"]').value = address.state || "";
  form.querySelector('[name="postalCode"]').value = address.postalCode || "";
  form.querySelector('[name="country"]').value = address.country || "Canada";
}

export function renderCompanyPage(contentElement) {
  // State chỉ nằm trong lần render page hiện tại. Khi rời page rồi quay lại,
  // dữ liệu sẽ load lại từ API, giống style module Category hiện có.
  let allCompanies = [];
  let editingCompanyId = null;
  let isSaving = false;
  let isActionPending = false;

  contentElement.innerHTML = `
    <div class="company-page admin-page">
      <div class="company-header admin-page-header">
        <h2>Companies</h2>
        <button class="add-company-btn admin-primary-btn">Add New Company</button>
      </div>
      <div class="company-tools admin-tools">
        <div class="search-box">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input class="company-search-input" type="text" placeholder="Search..." />
        </div>
      </div>
      <p class="company-page-error admin-page-error"></p>
      <div class="company-table-card admin-table-card">
        <table class="company-table admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Address</th>
              <th>Updated</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody class="company-table-body">
            <tr><td colspan="6">Loading companies...</td></tr>
          </tbody>
        </table>
        <div class="table-footer">
          <span class="company-table-summary">0-0 of 0</span>
        </div>
      </div>
    </div>
    <div class="form-overlay" id="company-form-overlay">
      <div class="company-form admin-form">
        <div class="form-header">
          <h3 class="company-form-title">Add Company</h3>
          <button class="close-form" type="button">x</button>
        </div>
        <form class="company-form-fields admin-form-fields">
          <div class="form-body">
            <input class="company-input admin-input" name="name" type="text" placeholder="Company name *">
            <input class="company-input admin-input" name="email" type="email" placeholder="Email *">
            <input class="company-input admin-input" name="phone" type="tel" placeholder="Phone *">
            <input class="company-input admin-input" name="line1" type="text" placeholder="Address line 1 *">
            <input class="company-input admin-input" name="line2" type="text" placeholder="Address line 2">
            <div class="company-form-grid admin-form-grid">
              <input class="company-input admin-input" name="city" type="text" placeholder="City *">
              <input class="company-input admin-input" name="state" type="text" placeholder="State/Province *">
            </div>
            <div class="company-form-grid admin-form-grid">
              <input class="company-input admin-input" name="postalCode" type="text" placeholder="Postal code *">
              <input class="company-input admin-input" name="country" type="text" placeholder="Country *">
            </div>
            <p class="company-form-error admin-form-error"></p>
          </div>
          <button class="save-company-btn admin-primary-btn admin-form-save-btn" type="submit">Save</button>
        </form>
      </div>
    </div>
  `;

  const addButton = contentElement.querySelector(".add-company-btn");
  const searchInput = contentElement.querySelector(".company-search-input");
  const tableBody = contentElement.querySelector(".company-table-body");
  const summary = contentElement.querySelector(".company-table-summary");
  const pageError = contentElement.querySelector(".company-page-error");
  const overlay = contentElement.querySelector("#company-form-overlay");
  const closeButton = contentElement.querySelector(".close-form");
  const form = contentElement.querySelector(".company-form-fields");
  const formTitle = contentElement.querySelector(".company-form-title");
  const formError = contentElement.querySelector(".company-form-error");
  const saveButton = contentElement.querySelector(".save-company-btn");

  // Lỗi cấp page dùng cho list/delete/load. Lỗi cấp form dùng cho validation và
  // create/update.
  function setPageError(message) {
    pageError.textContent = message || "";
    pageError.style.display = message ? "block" : "none";
  }

  function setFormError(message) {
    formError.textContent = message || "";
    formError.style.display = message ? "block" : "none";
  }

  function filteredCompanies() {
    const query = searchInput.value.trim().toLowerCase();
    if (!query) return allCompanies;
    return allCompanies.filter(function (company) {
      return company.searchable.includes(query);
    });
  }

  // Search chỉ re-render từ local state, không gọi API.
  function rerenderTable() {
    const companies = filteredCompanies();
    renderTableRows(tableBody, companies);
    summary.textContent = companies.length ? "1-" + companies.length + " of " + companies.length : "0-0 of 0";
  }

  // Cùng một overlay xử lý cả create và edit. Có Company nghĩa là edit mode;
  // null nghĩa là create mode.
  function openForm(company = null) {
    editingCompanyId = company?.id || null;
    formTitle.textContent = editingCompanyId ? "Edit Company" : "Add Company";
    form.reset();
    setFormValues(form, company);
    setFormError("");
    overlay.classList.add("show");
  }

  function closeForm() {
    overlay.classList.remove("show");
    editingCompanyId = null;
    setFormError("");
  }

  addButton.addEventListener("click", function () {
    openForm();
  });

  closeButton.addEventListener("click", closeForm);

  searchInput.addEventListener("input", rerenderTable);

  tableBody.addEventListener("click", async function (event) {
    // Event delegation cho phép render lại toàn bộ row table mà không cần bind
    // lại listener riêng cho từng nút edit/delete.
    const editButton = event.target.closest(".company-edit-btn");
    if (editButton) {
      const company = allCompanies.find(function (item) {
        return String(item.id) === String(editButton.dataset.id);
      });
      if (company) {
        openForm(company);
      }
      return;
    }

    const deleteButton = event.target.closest(".company-delete-btn");
    if (!deleteButton || isActionPending) {
      return;
    }

    const id = deleteButton.dataset.id;
    const company = allCompanies.find(function (item) {
      return String(item.id) === String(id);
    });
    if (!company || !window.confirm("Delete " + company.name + "?")) {
      return;
    }

    isActionPending = true;
    deleteButton.disabled = true;
    setPageError("");
    try {
      await deleteCompany(id);
      allCompanies = allCompanies.filter(function (item) {
        return String(item.id) !== String(id);
      });
      rerenderTable();
    } catch (error) {
      setPageError(error?.message || "Failed to delete company.");
    } finally {
      isActionPending = false;
      if (deleteButton.isConnected) {
        deleteButton.disabled = false;
      }
    }
  });

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (isSaving) {
      return;
    }

    const payload = companyPayloadFromForm(form);
    const validationError = validateCompanyPayload(payload);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    isSaving = true;
    saveButton.disabled = true;
    saveButton.textContent = "Saving...";
    setFormError("");
    setPageError("");

    try {
      // Đồng bộ local state với response API để address lồng vừa update hiển
      // thị ngay mà không cần refetch toàn bộ danh sách.
      if (editingCompanyId) {
        const updated = normalizeCompany(await updateCompany(editingCompanyId, payload));
        allCompanies = allCompanies.map(function (company) {
          return String(company.id) === String(updated.id) ? updated : company;
        });
      } else {
        const created = normalizeCompany(await createCompany(payload));
        allCompanies = [created].concat(allCompanies);
      }
      closeForm();
      rerenderTable();
    } catch (error) {
      setFormError(error?.message || "Failed to save company.");
    } finally {
      isSaving = false;
      saveButton.disabled = false;
      saveButton.textContent = "Save";
    }
  });

  (async function loadCompanies() {
    // Load dữ liệu ban đầu. Nếu lỗi, page vẫn dùng được và table hiển thị thông
    // báo rõ ràng thay vì throw lỗi ra router.
    try {
      allCompanies = (await fetchCompanies()).map(normalizeCompany);
      rerenderTable();
    } catch (error) {
      tableBody.innerHTML = "<tr class='company-empty-row admin-empty-row'><td colspan='6'>Failed to load companies.</td></tr>";
      setPageError(error?.message || "Failed to load companies.");
    }
  })();
}
