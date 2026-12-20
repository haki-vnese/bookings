import {
  createUser,
  deleteUser,
  fetchUser,
  fetchUsers,
  updateUser
} from "./user-service.js";
import { createEditHistory } from "./edit-history.js";

const STATUS_LABELS = {
  active: "Active",
  inactive: "Inactive",
  invited: "Invited"
};

const ROLE_LABELS = {
  super_admin: "Admin",
  company_admin: "Company Admin",
  salon_admin: "Salon Admin",
  user: "User",
  staff: "Staff"
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function normalizeUser(user) {
  return {
    ...user,
    searchable: [
      user.fullName,
      user.email,
      user.phone,
      ROLE_LABELS[user.role] || user.role,
      user.salonName,
      user.companyName,
      STATUS_LABELS[user.status] || user.status
    ].join(" ").toLowerCase()
  };
}

function userRows(users) {
  return users.map(function (user) {
    return `
      <tr>
        <td>${escapeHtml(user.fullName)}</td>
        <td>${escapeHtml(user.email)}</td>
        <td>${escapeHtml(user.phone)}</td>
        <td>${escapeHtml(ROLE_LABELS[user.role] || user.role)}</td>
        <td>${escapeHtml(user.salonName || user.companyName || "All")}</td>
        <td>${escapeHtml(STATUS_LABELS[user.status] || user.status)}</td>
        <td>
          <button class="user-edit-btn admin-action-btn admin-edit-btn" data-id="${escapeHtml(user.id)}" title="Edit user">
            <i class="fa-regular fa-pen-to-square"></i>
          </button>
          <button class="user-delete-btn admin-action-btn admin-delete-btn" data-id="${escapeHtml(user.id)}" title="Delete user">
            <i class="fa-regular fa-trash-can"></i>
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

function renderTableRows(tableBody, users) {
  if (!users.length) {
    tableBody.innerHTML = "<tr class='user-empty-row admin-empty-row'><td colspan='7'>No users found.</td></tr>";
    return;
  }

  tableBody.innerHTML = userRows(users);
}

function userPayloadFromForm(form) {
  return {
    membershipId: form.querySelector('[name="membershipId"]').value,
    fullName: form.querySelector('[name="fullName"]').value.trim(),
    email: form.querySelector('[name="email"]').value.trim(),
    phone: form.querySelector('[name="phone"]').value.trim(),
    status: form.querySelector('[name="status"]').value,
    role: form.querySelector('[name="role"]').value,
    companyId: form.querySelector('[name="companyId"]').value || null,
    salonId: form.querySelector('[name="salonId"]').value || null
  };
}

function validateUserPayload(payload, salonsById) {
  if (!payload.fullName) return "User full name is required.";
  if (!payload.email) return "User email is required.";
  if (!payload.status) return "User status is required.";
  if (payload.role === "company_admin" && !payload.companyId) return "Company is required.";
  if (["salon_admin", "user", "staff"].includes(payload.role) && !payload.salonId) return "Salon is required.";
  const salon = salonsById.get(payload.salonId);
  if (payload.salonId && (!salon || String(salon.companyId || "") !== (payload.companyId || ""))) {
    return "Select a salon that belongs to the chosen company.";
  }
  return "";
}

function setFormValues(form, user) {
  form.querySelector('[name="membershipId"]').value = user?.membershipId || "";
  form.querySelector('[name="fullName"]').value = user?.fullName || "";
  form.querySelector('[name="email"]').value = user?.email || "";
  form.querySelector('[name="phone"]').value = user?.phone || "";
  form.querySelector('[name="status"]').value = user?.status || "invited";
  form.querySelector('[name="role"]').value = user?.role || "user";
}

function renderOptions(items, selectedId, emptyLabel) {
  return [
    `<option value="">${escapeHtml(emptyLabel)}</option>`,
    ...items.map(function (item) {
      return `<option value="${escapeHtml(item.id)}"${String(item.id) === String(selectedId) ? " selected" : ""}>${escapeHtml(item.name)}</option>`;
    })
  ].join("");
}

function renderScopeOptions(items, emptyLabel) {
  return [
    `<option value="">${escapeHtml(emptyLabel)}</option>`,
    ...items.map(function (item) {
      return `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`;
    })
  ].join("");
}

/**
 * Render `<option>` cho role select trong form User.
 *
 * Input:
 * - currentRole: role hiện tại của user đang edit.
 * - effectiveRole: role cao nhất của actor hiện tại.
 *
 * Output:
 * - Chuỗi HTML option đã escape label/value.
 */
function renderRoleOptions(currentRole, effectiveRole) {
  const roles = effectiveRole === "super_admin"
    ? ["super_admin", "company_admin", "salon_admin", "user", "staff"]
    : effectiveRole === "company_admin"
      ? ["salon_admin", "user", "staff"]
      : ["user", "staff"];

  return roles.map(function (role) {
    return `<option value="${escapeHtml(role)}"${role === currentRole ? " selected" : ""}>${escapeHtml(ROLE_LABELS[role] || role)}</option>`;
  }).join("");
}

/**
 * Render bảng lịch sử đổi membership của user.
 *
 * Input:
 * - history: mảng history từ API `membershipHistory`.
 *
 * Output:
 * - Chuỗi HTML `<tr>` cho table body.
 */
function renderMembershipHistory(history) {
  if (!history.length) {
    return "<tr><td colspan='4'>No user history found.</td></tr>";
  }

  return history.map(function (item) {
    const fromScope = item.fromSalonName || item.fromCompanyName || "All";
    const toScope = item.toSalonName || item.toCompanyName || "All";
    return `
      <tr>
        <td>${escapeHtml(ROLE_LABELS[item.fromRole] || item.fromRole || "-")}</td>
        <td>${escapeHtml(fromScope)}</td>
        <td>${escapeHtml(ROLE_LABELS[item.toRole] || item.toRole || "-")}</td>
        <td>${escapeHtml(toScope)}</td>
      </tr>
    `;
  }).join("");
}

/**
 * Render và bind toàn bộ tab Users.
 *
 * Input:
 * - contentElement: DOM element nhận nội dung page.
 * - appContext: object từ `/api/me`, dùng để biết quyền và scope chọn được.
 *
 * Output:
 * - Không return.
 *
 * Side effects:
 * - Gọi API users, bind search/create/update/delete, mở/đóng form overlay.
 */
export function renderUserPage(contentElement, appContext = {}) {
  let allUsers = [];
  let editingUserId = null;
  let isSaving = false;
  let isActionPending = false;
  const isSuperAdmin = appContext.effectiveRole === "super_admin";
  const isCompanyAdmin = appContext.effectiveRole === "company_admin";
  const scopedCompanies = Array.isArray(appContext.scope?.companies) ? appContext.scope.companies : [];
  const scopedSalons = Array.isArray(appContext.scope?.salons) ? appContext.scope.salons : [];
  const salonsById = new Map(scopedSalons.map((salon) => [String(salon.id), salon]));

  contentElement.innerHTML = `
    <div class="user-page admin-page">
      <div class="user-header admin-page-header">
        <h2>Users</h2>
        <button class="add-user-btn admin-primary-btn">Add New User</button>
      </div>
      <div class="user-tools admin-tools">
        <div class="search-box">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input class="user-search-input" type="text" placeholder="Search..." />
        </div>
        ${isSuperAdmin ? `
          <label class="admin-field-label user-scope-filter">
            <span>Company</span>
            <select class="admin-input user-company-filter" aria-label="Filter by company">${renderScopeOptions(scopedCompanies, "All companies")}</select>
          </label>
          <label class="admin-field-label user-scope-filter">
            <span>Salon</span>
            <select class="admin-input user-salon-filter" aria-label="Filter by salon">${renderScopeOptions(scopedSalons, "All salons")}</select>
          </label>
        ` : isCompanyAdmin ? `
          <label class="admin-field-label user-scope-filter">
            <span>Salon</span>
            <select class="admin-input user-salon-filter" aria-label="Filter by salon">${renderScopeOptions(scopedSalons, "All salons")}</select>
          </label>
        ` : ""}
      </div>
      <p class="user-page-error admin-page-error"></p>
      <div class="user-table-card admin-table-card">
        <table class="user-table admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Role</th>
              <th>Scope</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody class="user-table-body">
            <tr><td colspan="7">Loading users...</td></tr>
          </tbody>
        </table>
        <div class="table-footer">
          <span class="user-table-summary">0-0 of 0</span>
        </div>
      </div>
    </div>
    <div class="form-overlay" id="user-form-overlay">
      <div class="user-form admin-form">
        <div class="form-header">
          <h3 class="user-form-title">Add User</h3>
          <button class="close-form" type="button">x</button>
        </div>
        <form class="user-form-fields admin-form-fields">
          <div class="form-body">
            <input class="user-input admin-input" name="fullName" type="text" placeholder="Full name *">
            <input class="user-input admin-input" name="email" type="email" placeholder="Email *">
            <input class="user-input admin-input" name="phone" type="tel" placeholder="Phone">
            <input name="membershipId" type="hidden">
            <select class="user-input admin-input" name="role" aria-label="Role"></select>
            <select class="user-input admin-input" name="companyId" aria-label="Company"></select>
            <select class="user-input admin-input" name="salonId" aria-label="Salon"></select>
            <select class="user-input admin-input" name="status">
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="invited">Invited</option>
            </select>
            <div class="staff-salon-history user-membership-history">
              <h4>User history</h4>
              <table class="staff-history-table">
                <thead>
                  <tr>
                    <th>From role</th>
                    <th>From scope</th>
                    <th>To role</th>
                    <th>To scope</th>
                  </tr>
                </thead>
                <tbody class="user-history-body">
                  <tr><td colspan="4">No user history found.</td></tr>
                </tbody>
              </table>
            </div>
            <p class="user-form-error admin-form-error"></p>
          </div>
          <button class="save-user-btn admin-primary-btn admin-form-save-btn" type="submit">Save</button>
        </form>
      </div>
    </div>
  `;

  const addButton = contentElement.querySelector(".add-user-btn");
  const searchInput = contentElement.querySelector(".user-search-input");
  const companyFilter = contentElement.querySelector(".user-company-filter");
  const scopeSalonFilter = contentElement.querySelector(".user-salon-filter");
  const tableBody = contentElement.querySelector(".user-table-body");
  const summary = contentElement.querySelector(".user-table-summary");
  const pageError = contentElement.querySelector(".user-page-error");
  const overlay = contentElement.querySelector("#user-form-overlay");
  const closeButton = contentElement.querySelector(".close-form");
  const form = contentElement.querySelector(".user-form-fields");
  const formTitle = contentElement.querySelector(".user-form-title");
  const formError = contentElement.querySelector(".user-form-error");
  const saveButton = contentElement.querySelector(".save-user-btn");
  const roleSelect = form.querySelector('[name="role"]');
  const companySelect = form.querySelector('[name="companyId"]');
  const salonSelect = form.querySelector('[name="salonId"]');
  const historySection = form.querySelector(".user-membership-history");
  const history = createEditHistory(form.querySelector(".user-history-body"), {
    columns: 4,
    fetchHistory: async (user, signal) => (await fetchUser(user.id, { signal })).membershipHistory,
    renderRows: renderMembershipHistory
  });
  const canMoveSalon = Boolean(appContext.permissions?.canMoveSalon);

  function setPageError(message) {
    pageError.textContent = message || "";
    pageError.style.display = message ? "block" : "none";
  }

  function setFormError(message) {
    formError.textContent = message || "";
    formError.style.display = message ? "block" : "none";
  }

  function filteredUsers() {
    const query = searchInput.value.trim().toLowerCase();
    const selectedCompanyId = companyFilter?.value || "";
    const selectedSalonId = scopeSalonFilter?.value || "";
    return allUsers.filter(function (user) {
      const memberships = Array.isArray(user.memberships) && user.memberships.length
        ? user.memberships
        : [user];
      const matchesScope = memberships.some(function (membership) {
        const salonId = membership.salonId || "";
        const companyId = membership.companyId || salonsById.get(String(salonId))?.companyId || "";
        return (!selectedCompanyId || String(companyId) === String(selectedCompanyId)) &&
          (!selectedSalonId || String(salonId) === String(selectedSalonId));
      });
      return matchesScope && (!query || user.searchable.includes(query));
    });
  }

  function rerenderTable() {
    const users = filteredUsers();
    renderTableRows(tableBody, users);
    summary.textContent = users.length ? "1-" + users.length + " of " + users.length : "0-0 of 0";
  }

  function updateScopeSalonOptions() {
    if (!scopeSalonFilter) return;
    const selectedSalonId = scopeSalonFilter.value;
    const availableSalons = isSuperAdmin && companyFilter?.value
      ? scopedSalons.filter((salon) => String(salon.companyId) === String(companyFilter.value))
      : scopedSalons;
    scopeSalonFilter.innerHTML = renderScopeOptions(availableSalons, "All salons");
    if (availableSalons.some((salon) => String(salon.id) === String(selectedSalonId))) {
      scopeSalonFilter.value = selectedSalonId;
    }
  }

  function updateFormSalonOptions(selectedSalonId = "") {
    const companyId = companySelect.value;
    const availableSalons = scopedSalons.filter((salon) => String(salon.companyId || "") === companyId);
    const emptyLabel = availableSalons.length ? "Select salon" : companyId ? "No salons available" : "Select company first";
    salonSelect.innerHTML = renderOptions(availableSalons, selectedSalonId, emptyLabel);
    salonSelect.disabled = !canMoveSalon || !availableSalons.length;
  }

  /**
   * Mở form thêm/sửa user và set quyền edit scope.
   *
   * Input:
   * - user: user object khi edit, hoặc null khi create.
   *
   * Output:
   * - Không return; cập nhật form DOM và hiển thị overlay.
   */
  function openForm(user = null) {
    history.cancel();
    editingUserId = user?.id || null;
    formTitle.textContent = editingUserId ? "Edit User" : "Add User";
    form.reset();
    roleSelect.innerHTML = renderRoleOptions(user?.role || "user", appContext.effectiveRole);
    roleSelect.disabled = false;
    setFormValues(form, user);
    const defaultSalon = !user && !canMoveSalon && scopedSalons.length === 1 ? scopedSalons[0] : null;
    const salon = salonsById.get(String(user?.salonId || "")) || defaultSalon;
    const companyId = salon ? salon.companyId || "" : user?.companyId || (scopedCompanies.length === 1 ? scopedCompanies[0].id : "");
    const companies = salon?.companyId && !scopedCompanies.some((company) => String(company.id) === String(salon.companyId))
      ? [{ id: salon.companyId, name: salon.companyName || user?.companyName || salon.companyId }, ...scopedCompanies]
      : scopedCompanies;
    companySelect.innerHTML = renderOptions(companies, companyId, "Select company");
    companySelect.disabled = !canMoveSalon || (isCompanyAdmin && companies.length <= 1);
    updateFormSalonOptions(salon?.id);
    historySection.style.display = editingUserId ? "block" : "none";
    setFormError("");
    overlay.classList.add("show");
    if (user) history.load(user);
  }

  function closeForm() {
    history.cancel();
    overlay.classList.remove("show");
    editingUserId = null;
    setFormError("");
  }

  addButton.addEventListener("click", function () {
    openForm();
  });

  closeButton.addEventListener("click", closeForm);
  companySelect.addEventListener("change", function () {
    updateFormSalonOptions(salonSelect.value);
    setFormError("");
  });
  searchInput.addEventListener("input", rerenderTable);
  companyFilter?.addEventListener("change", function () {
    scopeSalonFilter.value = "";
    updateScopeSalonOptions();
    rerenderTable();
  });
  scopeSalonFilter?.addEventListener("change", rerenderTable);

  tableBody.addEventListener("click", async function (event) {
    const editButton = event.target.closest(".user-edit-btn");
    if (editButton) {
      const user = allUsers.find(function (item) {
        return String(item.id) === String(editButton.dataset.id);
      });
      if (user) {
        openForm(user);
      }
      return;
    }

    const deleteButton = event.target.closest(".user-delete-btn");
    if (!deleteButton || isActionPending) {
      return;
    }

    const id = deleteButton.dataset.id;
    const user = allUsers.find(function (item) {
      return String(item.id) === String(id);
    });
    if (!user || !window.confirm("Delete " + user.fullName + "?")) {
      return;
    }

    isActionPending = true;
    deleteButton.disabled = true;
    setPageError("");
    try {
      await deleteUser(id);
      allUsers = allUsers.filter(function (item) {
        return String(item.id) !== String(id);
      });
      rerenderTable();
    } catch (error) {
      setPageError(error?.message || "Failed to delete user.");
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

    const payload = userPayloadFromForm(form);
    const validationError = validateUserPayload(payload, salonsById);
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
      if (editingUserId) {
        const updated = normalizeUser(await updateUser(editingUserId, payload));
        allUsers = allUsers.map(function (user) {
          return String(user.id) === String(updated.id) ? updated : user;
        });
      } else {
        const created = normalizeUser(await createUser(payload));
        allUsers = [created].concat(allUsers);
      }
      closeForm();
      rerenderTable();
    } catch (error) {
      setFormError(error?.message || "Failed to save user.");
    } finally {
      isSaving = false;
      saveButton.disabled = false;
      saveButton.textContent = "Save";
    }
  });

  (async function loadInitialData() {
    try {
      allUsers = (await fetchUsers({ includeHistory: false })).map(normalizeUser);
      rerenderTable();
    } catch (error) {
      tableBody.innerHTML = "<tr class='user-empty-row admin-empty-row'><td colspan='7'>Failed to load users.</td></tr>";
      setPageError(error?.message || "Failed to load users.");
    }
  })();
}
