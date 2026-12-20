import {
  createStaff,
  deleteStaff,
  fetchStaff,
  fetchStaffMember,
  updateStaff
} from "./staff-service.js";
import { getSalonId } from "./api-runtime.js";
import { createEditHistory } from "./edit-history.js";
import { bindLinkedUserPicker } from "./linked-user-picker.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function normalizeStaff(staff, salonsById = new Map(), companiesById = new Map()) {
  const isDeleted = isStaffDeletedFromSalon(staff);
  const salon = salonsById.get(String(staff.salonId));
  const company = companiesById.get(String(salon?.companyId || ""));
  return {
    ...staff,
    salonName: staff.salonName || salon?.name || "",
    companyName: company?.name || "",
    companyId: salon?.companyId || "",
    searchable: [
      staff.displayName,
      staff.email,
      staff.phone,
      staff.title,
      salon?.name,
      company?.name,
      staff.user?.fullName,
      staff.user?.email,
      isDeleted ? "deleted inactive removed" : ""
    ].join(" ").toLowerCase()
  };
}

function isStaffDeletedFromSalon(staff) {
  return Boolean(staff?.deletedAt || staff?.toDate || staff?.assignmentActive === false);
}

function toggleSwitch(isOn, id, field, disabled = false) {
  return `
    <label class="switch">
      <input
        type="checkbox"
        class="staff-toggle"
        data-id="${escapeHtml(id)}"
        data-field="${escapeHtml(field)}"
        ${isOn ? "checked" : ""}
        ${disabled ? "disabled" : ""}
      >
      <span class="slider"></span>
    </label>
  `;
}

/**
 * Render `<option>` cho salon select trong form Staff.
 *
 * Input:
 * - salons: danh sách salon từ `/api/me`, đã được backend lọc theo scope actor.
 * - selectedSalonId: salon đang được chọn.
 *
 * Output:
 * - Chuỗi HTML option đã escape.
 */
function renderSalonOptions(salons, selectedSalonId) {
  return [
    '<option value="">Select salon</option>',
    ...salons.map(function (salon) {
      return `<option value="${escapeHtml(salon.id)}"${String(salon.id) === String(selectedSalonId) ? " selected" : ""}>${escapeHtml(salon.name)}</option>`;
    })
  ].join("");
}

function staffRows(staffMembers, scopeColumn) {
  return staffMembers.map(function (staff) {
    const isDeleted = isStaffDeletedFromSalon(staff);
    return `
      <tr class="${isDeleted ? "staff-deleted-row" : ""}">
        <td>
          <span class="staff-name-text">${escapeHtml(staff.displayName)}</span>
          ${isDeleted ? '<span class="staff-deleted-badge">Deleted</span>' : ""}
        </td>
        <td>${escapeHtml(staff.title)}</td>
        <td>${escapeHtml(scopeColumn === "Company" ? staff.companyName : (staff.salonName || staff.salonId))}</td>
        <td>${escapeHtml(staff.email)}</td>
        <td>${escapeHtml(staff.phone)}</td>
        <td>${escapeHtml(staff.user?.fullName || "")}</td>
        <td>${toggleSwitch(staff.bookable, staff.id, "bookable", isDeleted)}</td>
        <td>${toggleSwitch(staff.active, staff.id, "active", isDeleted)}</td>
        <td>
          <button class="staff-edit-btn admin-action-btn admin-edit-btn" data-id="${escapeHtml(staff.id)}" title="Edit staff">
            <i class="fa-regular fa-pen-to-square"></i>
          </button>
          <button class="staff-delete-btn admin-action-btn admin-delete-btn" data-id="${escapeHtml(staff.id)}" title="Delete staff">
            <i class="fa-regular fa-trash-can"></i>
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

function renderTableRows(tableBody, staffMembers, scopeColumn) {
  if (!staffMembers.length) {
    tableBody.innerHTML = "<tr class='staff-empty-row admin-empty-row'><td colspan='9'>No staff found.</td></tr>";
    return;
  }

  tableBody.innerHTML = staffRows(staffMembers, scopeColumn);
}

function renderScopeOptions(items, emptyLabel) {
  return [
    `<option value="">${escapeHtml(emptyLabel)}</option>`,
    ...items.map(function (item) {
      return `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`;
    })
  ].join("");
}

function staffPayloadFromForm(form) {
  return {
    salonId: form.querySelector('[name="salonId"]').value,
    displayName: form.querySelector('[name="displayName"]').value.trim(),
    email: form.querySelector('[name="email"]').value.trim(),
    phone: form.querySelector('[name="phone"]').value.trim(),
    title: form.querySelector('[name="title"]').value.trim(),
    color: form.querySelector('[name="color"]').value,
    sortOrder: form.querySelector('[name="sortOrder"]').value,
    userId: form.querySelector('[name="userId"]').value || null,
    assignmentActive: form.querySelector('[name="assignmentActive"]').checked,
    fromDate: form.querySelector('[name="fromDate"]').value,
    toDate: form.querySelector('[name="toDate"]').value || null,
    isActive: form.querySelector('[name="isActive"]').checked,
    bookable: form.querySelector('[name="bookable"]').checked
  };
}

function renderAssignmentHistory(assignments) {
  if (!assignments.length) {
    return "<tr><td colspan='3'>No salon history found.</td></tr>";
  }

  return assignments.map(function (assignment) {
    return `
      <tr>
        <td>${escapeHtml(assignment.salonName || "Unknown salon")}</td>
        <td>${escapeHtml(assignment.fromDate || "-")}</td>
        <td>${escapeHtml(assignment.toDate || "-")}</td>
      </tr>
    `;
  }).join("");
}

function validateStaffPayload(payload) {
  if (!payload.salonId) return "Salon is required.";
  if (!payload.displayName) return "Staff display name is required.";
  if (!payload.email) return "Staff email is required.";
  if (!payload.phone) return "Staff phone is required.";
  if (payload.toDate && payload.fromDate && payload.toDate < payload.fromDate) {
    return "To date cannot be before from date.";
  }
  return "";
}

function setFormValues(form, staff, currentSalonId) {
  form.querySelector('[name="salonId"]').value = staff?.salonId || currentSalonId || "";
  form.querySelector('[name="displayName"]').value = staff?.displayName || "";
  form.querySelector('[name="email"]').value = staff?.email || "";
  form.querySelector('[name="phone"]').value = staff?.phone || "";
  form.querySelector('[name="title"]').value = staff?.title || "";
  form.querySelector('[name="color"]').value = staff?.color || "#76b2f2";
  form.querySelector('[name="sortOrder"]').value = staff?.sortOrder || 0;
  form.querySelector('[name="assignmentActive"]').checked = staff ? staff.assignmentActive : true;
  form.querySelector('[name="fromDate"]').value = staff?.fromDate || new Date().toISOString().slice(0, 10);
  form.querySelector('[name="toDate"]').value = staff?.toDate || "";
  form.querySelector('[name="isActive"]').checked = staff ? staff.active : true;
  form.querySelector('[name="bookable"]').checked = staff ? staff.bookable : true;
}

/**
 * Render và bind toàn bộ tab Staff.
 *
 * Input:
 * - contentElement: DOM element nhận nội dung page.
 * - appContext: object từ `/api/me`, gồm permissions và salon scope.
 *
 * Output:
 * - Không return.
 *
 * Side effects:
 * - Gọi API staff/users/salon, bind search/toggle/create/update/delete.
 */
export function renderStaffPage(contentElement, appContext = {}) {
  let allStaff = [];
  let listRequest;
  let editingStaffId = null;
  let showDeletedStaff = false;
  let isSaving = false;
  let isActionPending = false;
  const effectiveRole = appContext.effectiveRole || "";
  const isSuperAdmin = effectiveRole === "super_admin";
  const isCompanyAdmin = effectiveRole === "company_admin";
  const scopeColumn = isSuperAdmin ? "Company" : "Salon";
  const scopedCompanies = Array.isArray(appContext.scope?.companies) ? appContext.scope.companies : [];
  const scopedSalons = Array.isArray(appContext.scope?.salons) ? appContext.scope.salons : [];
  const salonsById = new Map(scopedSalons.map((salon) => [String(salon.id), salon]));
  const companiesById = new Map(scopedCompanies.map((company) => [String(company.id), company]));
  const configuredSalonId = getSalonId();
  const configuredSalonAllowed = configuredSalonId && scopedSalons.some(function (salon) {
    return String(salon.id) === String(configuredSalonId);
  });
  const salonId = configuredSalonAllowed
    ? configuredSalonId
    : (scopedSalons.length === 1 ? scopedSalons[0].id : "");
  const isSingleSalonView = Boolean(salonId);
  const canMoveSalon = Boolean(appContext.permissions?.canMoveSalon);

  contentElement.innerHTML = `
    <div class="staff-page admin-page">
      <div class="staff-header admin-page-header">
        <h2>Staff</h2>
        <button class="add-staff-btn admin-primary-btn">Add New Staff</button>
      </div>
      <div class="staff-tools admin-tools">
        <div class="search-box">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input class="staff-search-input" type="text" placeholder="Search..." />
        </div>
        ${isSuperAdmin ? `
          <label class="admin-field-label staff-scope-filter">
            <span>Company</span>
            <select class="admin-input staff-company-filter" aria-label="Filter by company">${renderScopeOptions(scopedCompanies, "All companies")}</select>
          </label>
          <label class="admin-field-label staff-scope-filter">
            <span>Salon</span>
            <select class="admin-input staff-salon-filter" aria-label="Filter by salon">${renderScopeOptions(scopedSalons, "All salons")}</select>
          </label>
        ` : isCompanyAdmin ? `
          <label class="admin-field-label staff-scope-filter">
            <span>Salon</span>
            <select class="admin-input staff-salon-filter" aria-label="Filter by salon">${renderScopeOptions(scopedSalons, "All salons")}</select>
          </label>
        ` : ""}
        <label class="admin-checkbox-row staff-show-deleted">
          <input class="staff-show-deleted-input" type="checkbox">
          <span>Show deleted staff</span>
        </label>
      </div>
      <p class="staff-page-error admin-page-error"></p>
      <div class="staff-table-card admin-table-card">
        <table class="staff-table admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Title</th>
              <th>${scopeColumn}</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Linked User</th>
              <th>Bookable</th>
              <th>Active</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody class="staff-table-body">
            <tr><td colspan="9">Loading staff...</td></tr>
          </tbody>
        </table>
        <div class="table-footer">
          <span class="staff-table-summary">0-0 of 0</span>
        </div>
      </div>
    </div>
    <div class="form-overlay" id="staff-form-overlay">
      <div class="staff-form admin-form">
        <div class="form-header">
          <h3 class="staff-form-title">Add Staff</h3>
          <button class="close-form" type="button">x</button>
        </div>
        <form class="staff-form-fields admin-form-fields">
          <div class="form-body">
            <label class="admin-field-label">
              <span>Current salon</span>
              <select class="staff-input admin-input" name="salonId" aria-label="Salon"></select>
            </label>
            <input class="staff-input admin-input" name="displayName" type="text" placeholder="Display name *">
            <input class="staff-input admin-input" name="title" type="text" placeholder="Title">
            <input class="staff-input admin-input" name="email" type="email" placeholder="Email">
            <input class="staff-input admin-input" name="phone" type="tel" placeholder="Phone">
            <label class="admin-field-label">
              <span>Find a linked user</span>
              <input class="staff-input admin-input staff-user-search" type="search" maxlength="100" placeholder="Search by name or email" aria-describedby="staff-user-search-status">
              <span id="staff-user-search-status" role="status"></span>
            </label>
            <select class="staff-input admin-input" name="userId" aria-label="Linked user"></select>
            <div class="staff-form-grid admin-form-grid">
              <label class="admin-field-label">
                <span>Calendar color</span>
                <input class="staff-input admin-input" name="color" type="color" aria-label="Calendar color">
              </label>
              <label class="admin-field-label">
                <span>Sort order</span>
                <input class="staff-input admin-input" name="sortOrder" type="number" min="0" step="1" placeholder="0">
              </label>
            </div>
            <div class="staff-form-grid admin-form-grid">
              <label class="admin-field-label">
                <span>From date</span>
                <input class="staff-input admin-input" name="fromDate" type="date">
              </label>
              <label class="admin-field-label">
                <span>To date</span>
                <input class="staff-input admin-input" name="toDate" type="date">
              </label>
            </div>
            <label class="admin-checkbox-row">
              <input name="assignmentActive" type="checkbox">
              <span>Active at assigned salon</span>
            </label>
            <label class="admin-checkbox-row">
              <input name="bookable" type="checkbox">
              <span>Bookable</span>
            </label>
            <label class="admin-checkbox-row">
              <input name="isActive" type="checkbox">
              <span>Active</span>
            </label>
            <div class="staff-salon-history">
              <h4>Salon history</h4>
              <table class="staff-history-table">
                <thead>
                  <tr>
                    <th>Salon name</th>
                    <th>From date</th>
                    <th>To date</th>
                  </tr>
                </thead>
                <tbody class="staff-history-body">
                  <tr><td colspan="3">No salon history found.</td></tr>
                </tbody>
              </table>
            </div>
            <p class="staff-form-error admin-form-error"></p>
          </div>
          <button class="save-staff-btn admin-primary-btn admin-form-save-btn" type="submit">Save</button>
        </form>
      </div>
    </div>
  `;

  const addButton = contentElement.querySelector(".add-staff-btn");
  const searchInput = contentElement.querySelector(".staff-search-input");
  const companyFilter = contentElement.querySelector(".staff-company-filter");
  const scopeSalonFilter = contentElement.querySelector(".staff-salon-filter");
  const showDeletedInput = contentElement.querySelector(".staff-show-deleted-input");
  const tableBody = contentElement.querySelector(".staff-table-body");
  const summary = contentElement.querySelector(".staff-table-summary");
  const pageError = contentElement.querySelector(".staff-page-error");
  const overlay = contentElement.querySelector("#staff-form-overlay");
  const closeButton = contentElement.querySelector(".close-form");
  const form = contentElement.querySelector(".staff-form-fields");
  const formTitle = contentElement.querySelector(".staff-form-title");
  const formError = contentElement.querySelector(".staff-form-error");
  const saveButton = contentElement.querySelector(".save-staff-btn");
  const salonSelect = form.querySelector('[name="salonId"]');
  const historySection = form.querySelector(".staff-salon-history");
  const history = createEditHistory(form.querySelector(".staff-history-body"), {
    columns: 3,
    fetchHistory: async (staff, signal) => (await fetchStaffMember(staff.id, { salonId: staff.salonId, signal })).assignmentHistory,
    renderRows: renderAssignmentHistory
  });
  const userPicker = bindLinkedUserPicker(
    form.querySelector(".staff-user-search"),
    form.querySelector('[name="userId"]'),
    form.querySelector("#staff-user-search-status")
  );

  function setPageError(message) {
    pageError.textContent = message || "";
    pageError.style.display = message ? "block" : "none";
  }

  function setFormError(message) {
    formError.textContent = message || "";
    formError.style.display = message ? "block" : "none";
  }

  function filteredStaff() {
    const query = searchInput.value.trim().toLowerCase();
    const selectedCompanyId = companyFilter?.value || "";
    const selectedSalonId = scopeSalonFilter?.value || "";
    const visibleStaff = allStaff.filter(function (staff) {
      if (!showDeletedStaff && isStaffDeletedFromSalon(staff)) return false;
      if (selectedCompanyId && String(staff.companyId) !== String(selectedCompanyId)) return false;
      if (selectedSalonId && String(staff.salonId) !== String(selectedSalonId)) return false;
      return true;
    });
    if (!query) return visibleStaff;
    return visibleStaff.filter(function (staff) {
      return staff.searchable.includes(query);
    });
  }

  function rerenderTable() {
    const staffMembers = filteredStaff();
    renderTableRows(tableBody, staffMembers, scopeColumn);
    summary.textContent = staffMembers.length ? "1-" + staffMembers.length + " of " + staffMembers.length : "0-0 of 0";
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

  /**
   * Mở form thêm/sửa staff và set quyền chọn salon.
   *
   * Input:
   * - staff: staff object khi edit, hoặc null khi create.
   *
   * Output:
   * - Không return; cập nhật form DOM và hiển thị overlay.
   */
  function openForm(staff = null) {
    history.cancel();
    editingStaffId = staff?.id || null;
    formTitle.textContent = editingStaffId ? "Edit Staff" : "Add Staff";
    form.reset();
    userPicker.reset(staff?.userId ? { ...staff.user, id: staff.userId } : null);
    salonSelect.innerHTML = renderSalonOptions(scopedSalons, staff?.salonId || salonId);
    salonSelect.disabled = !canMoveSalon;
    setFormValues(form, staff, salonId);
    historySection.style.display = editingStaffId ? "block" : "none";
    setFormError("");
    overlay.classList.add("show");
    if (staff) history.load(staff);
  }

  function closeForm() {
    history.cancel();
    userPicker.cancel();
    overlay.classList.remove("show");
    editingStaffId = null;
    setFormError("");
  }

  addButton.addEventListener("click", function () {
    openForm();
  });

  closeButton.addEventListener("click", closeForm);
  searchInput.addEventListener("input", rerenderTable);
  companyFilter?.addEventListener("change", function () {
    scopeSalonFilter.value = "";
    updateScopeSalonOptions();
    rerenderTable();
  });
  scopeSalonFilter?.addEventListener("change", rerenderTable);
  showDeletedInput.addEventListener("change", async function () {
    showDeletedStaff = showDeletedInput.checked;
    await loadInitialData();
  });

  tableBody.addEventListener("change", async function (event) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.classList.contains("staff-toggle")) {
      return;
    }

    const id = input.dataset.id;
    const field = input.dataset.field;
    if (!id || !field) {
      return;
    }

    const previousValue = !input.checked;
    input.disabled = true;
    setPageError("");

    try {
      const patch = field === "active"
        ? { isActive: input.checked }
        : { bookable: input.checked };
      const updated = normalizeStaff(await updateStaff(id, patch), salonsById, companiesById);
      allStaff = allStaff.map(function (staff) {
        return String(staff.id) === String(updated.id) ? updated : staff;
      });
      rerenderTable();
    } catch (error) {
      input.checked = previousValue;
      setPageError(error?.message || "Failed to update staff.");
    } finally {
      input.disabled = false;
    }
  });

  tableBody.addEventListener("click", async function (event) {
    const editButton = event.target.closest(".staff-edit-btn");
    if (editButton) {
      const staff = allStaff.find(function (item) {
        return String(item.id) === String(editButton.dataset.id);
      });
      if (staff) {
        openForm(staff);
      }
      return;
    }

    const deleteButton = event.target.closest(".staff-delete-btn");
    if (!deleteButton || isActionPending) {
      return;
    }

    const id = deleteButton.dataset.id;
    const staff = allStaff.find(function (item) {
      return String(item.id) === String(id);
    });
    if (!staff) {
      return;
    }

    let deleteLinkedUser = false;
    if (staff.userId) {
      deleteLinkedUser = window.confirm(
        staff.displayName + " is linked to user " + (staff.user?.fullName || staff.user?.email || staff.userId) + ".\n\nDelete the linked user too?"
      );
    }

    if (!window.confirm("Delete " + staff.displayName + "? Staff with schedules will be marked deleted and hidden from the normal list.")) {
      return;
    }

    isActionPending = true;
    deleteButton.disabled = true;
    setPageError("");
    try {
      const result = await deleteStaff(id, { deleteLinkedUser });
      if (result?.staff) {
        const updated = normalizeStaff(result.staff, salonsById, companiesById);
        allStaff = allStaff.map(function (item) {
          return String(item.id) === String(updated.id) ? updated : item;
        });
      } else {
        allStaff = allStaff.filter(function (item) {
          return String(item.id) !== String(id);
        });
      }
      rerenderTable();
    } catch (error) {
      setPageError(error?.message || "Failed to delete staff.");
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

    const payload = staffPayloadFromForm(form);
    const validationError = validateStaffPayload(payload);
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
      if (editingStaffId) {
        const updated = normalizeStaff(await updateStaff(editingStaffId, payload), salonsById, companiesById);
        if (!isSingleSalonView || String(updated.salonId) === String(salonId)) {
          const existingStaff = allStaff.some(function (staff) {
            return String(staff.id) === String(updated.id);
          });
          allStaff = existingStaff
            ? allStaff.map(function (staff) {
              return String(staff.id) === String(updated.id) ? updated : staff;
            })
            : [updated].concat(allStaff);
        } else {
          allStaff = allStaff.filter(function (staff) {
            return String(staff.id) !== String(updated.id);
          });
        }
      } else {
        const created = normalizeStaff(await createStaff(payload), salonsById, companiesById);
        if (!isSingleSalonView || String(created.salonId) === String(salonId)) {
          allStaff = [created].concat(allStaff);
        }
      }
      closeForm();
      rerenderTable();
    } catch (error) {
      setFormError(error?.message || "Failed to save staff.");
    } finally {
      isSaving = false;
      saveButton.disabled = false;
      saveButton.textContent = "Save";
    }
  });

  async function loadInitialData() {
    listRequest?.abort();
    const controller = new AbortController();
    listRequest = controller;
    try {
      const staff = await fetchStaff({
        includeDeleted: showDeletedStaff,
        includeInactiveAssignments: showDeletedStaff,
        includeHistory: false,
        signal: controller.signal
      });
      if (controller.signal.aborted || !tableBody.isConnected) return;
      allStaff = staff.map((item) => normalizeStaff(item, salonsById, companiesById));
      setPageError("");
      rerenderTable();
    } catch (error) {
      if (controller.signal.aborted || !tableBody.isConnected) return;
      tableBody.innerHTML = "<tr class='staff-empty-row admin-empty-row'><td colspan='9'>Failed to load staff.</td></tr>";
      setPageError(error?.message || "Failed to load staff.");
    } finally {
      if (listRequest === controller) listRequest = null;
    }
  }

  loadInitialData();
}
