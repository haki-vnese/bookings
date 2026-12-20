import { fetchCompanies } from "./company-service.js";
import {
  createSalon,
  deleteSalon,
  fetchSalonsByCompany,
  updateSalon
} from "./salon-service.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatAddress(address) {
  return [
    address?.line1,
    address?.line2,
    address?.city,
    address?.state,
    address?.postalCode,
    address?.country
  ].filter(Boolean).join(", ");
}

function normalizeSalon(salon) {
  const address = salon.address || {};
  return {
    ...salon,
    searchable: [
      salon.name,
      salon.email,
      address.line1,
      address.city,
      address.state,
      address.postalCode,
      address.country
    ].join(" ").toLowerCase()
  };
}

function salonRows(salons) {
  return salons.map(function (salon) {
    return `
      <tr>
        <td>${escapeHtml(salon.name)}</td>
        <td>${escapeHtml(salon.email)}</td>
        <td>${escapeHtml(formatAddress(salon.address))}</td>
        <td>${escapeHtml(salon.updatedAt ? new Date(salon.updatedAt).toLocaleDateString() : "")}</td>
        <td>
          <button class="salon-edit-btn admin-action-btn admin-edit-btn" data-id="${escapeHtml(salon.id)}" title="Edit salon">
            <i class="fa-regular fa-pen-to-square"></i>
          </button>
          <button class="salon-delete-btn admin-action-btn admin-delete-btn" data-id="${escapeHtml(salon.id)}" title="Delete salon">
            <i class="fa-regular fa-trash-can"></i>
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

function renderTableRows(tableBody, salons) {
  if (!salons.length) {
    tableBody.innerHTML = "<tr class='salon-empty-row admin-empty-row'><td colspan='5'>No salons found.</td></tr>";
    return;
  }

  tableBody.innerHTML = salonRows(salons);
}

function salonPayloadFromForm(form) {
  return {
    name: form.querySelector('[name="name"]').value.trim(),
    email: form.querySelector('[name="email"]').value.trim(),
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

function validateSalonPayload(payload) {
  if (!payload.name) return "Salon name is required.";
  if (!payload.email) return "Salon email is required.";
  if (!payload.address.line1) return "Address line 1 is required.";
  if (!payload.address.city) return "City is required.";
  if (!payload.address.state) return "State is required.";
  if (!payload.address.postalCode) return "Postal code is required.";
  if (!payload.address.country) return "Country is required.";
  return "";
}

function setFormValues(form, salon) {
  const address = salon?.address || {};
  form.querySelector('[name="name"]').value = salon?.name || "";
  form.querySelector('[name="email"]').value = salon?.email || "";
  form.querySelector('[name="line1"]').value = address.line1 || "";
  form.querySelector('[name="line2"]').value = address.line2 || "";
  form.querySelector('[name="city"]').value = address.city || "";
  form.querySelector('[name="state"]').value = address.state || "";
  form.querySelector('[name="postalCode"]').value = address.postalCode || "";
  form.querySelector('[name="country"]').value = address.country || "Canada";
}

function renderCompanyOptions(companies, selectedCompanyId) {
  return companies.map(function (company) {
    return `<option value="${escapeHtml(company.id)}"${String(company.id) === String(selectedCompanyId) ? " selected" : ""}>${escapeHtml(company.name)}</option>`;
  }).join("");
}

export function renderSalonPage(contentElement) {
  let companies = [];
  let allSalons = [];
  let selectedCompanyId = "";
  let editingSalonId = null;
  let isSaving = false;
  let isActionPending = false;

  contentElement.innerHTML = `
    <div class="salon-page admin-page">
      <div class="salon-header admin-page-header">
        <h2>Salons</h2>
        <button class="add-salon-btn admin-primary-btn" disabled>Add New Salon</button>
      </div>
      <div class="salon-tools admin-tools">
        <select class="salon-company-select" aria-label="Company"></select>
        <div class="search-box">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input class="salon-search-input" type="text" placeholder="Search..." />
        </div>
      </div>
      <p class="salon-page-error admin-page-error"></p>
      <div class="salon-table-card admin-table-card">
        <table class="salon-table admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Address</th>
              <th>Updated</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody class="salon-table-body">
            <tr><td colspan="5">Loading salons...</td></tr>
          </tbody>
        </table>
        <div class="table-footer">
          <span class="salon-table-summary">0-0 of 0</span>
        </div>
      </div>
    </div>
    <div class="form-overlay" id="salon-form-overlay">
      <div class="salon-form admin-form">
        <div class="form-header">
          <h3 class="salon-form-title">Add Salon</h3>
          <button class="close-form" type="button">x</button>
        </div>
        <form class="salon-form-fields admin-form-fields">
          <div class="form-body">
            <input class="salon-input admin-input" name="name" type="text" placeholder="Salon name *">
            <input class="salon-input admin-input" name="email" type="email" placeholder="Email *">
            <input class="salon-input admin-input" name="line1" type="text" placeholder="Address line 1 *">
            <input class="salon-input admin-input" name="line2" type="text" placeholder="Address line 2">
            <div class="salon-form-grid admin-form-grid">
              <input class="salon-input admin-input" name="city" type="text" placeholder="City *">
              <input class="salon-input admin-input" name="state" type="text" placeholder="State/Province *">
            </div>
            <div class="salon-form-grid admin-form-grid">
              <input class="salon-input admin-input" name="postalCode" type="text" placeholder="Postal code *">
              <input class="salon-input admin-input" name="country" type="text" placeholder="Country *">
            </div>
            <p class="salon-form-error admin-form-error"></p>
          </div>
          <button class="save-salon-btn admin-primary-btn admin-form-save-btn" type="submit">Save</button>
        </form>
      </div>
    </div>
  `;

  const addButton = contentElement.querySelector(".add-salon-btn");
  const companySelect = contentElement.querySelector(".salon-company-select");
  const searchInput = contentElement.querySelector(".salon-search-input");
  const tableBody = contentElement.querySelector(".salon-table-body");
  const summary = contentElement.querySelector(".salon-table-summary");
  const pageError = contentElement.querySelector(".salon-page-error");
  const overlay = contentElement.querySelector("#salon-form-overlay");
  const closeButton = contentElement.querySelector(".close-form");
  const form = contentElement.querySelector(".salon-form-fields");
  const formTitle = contentElement.querySelector(".salon-form-title");
  const formError = contentElement.querySelector(".salon-form-error");
  const saveButton = contentElement.querySelector(".save-salon-btn");

  function setPageError(message) {
    pageError.textContent = message || "";
    pageError.style.display = message ? "block" : "none";
  }

  function setFormError(message) {
    formError.textContent = message || "";
    formError.style.display = message ? "block" : "none";
  }

  function filteredSalons() {
    const query = searchInput.value.trim().toLowerCase();
    if (!query) return allSalons;
    return allSalons.filter(function (salon) {
      return salon.searchable.includes(query);
    });
  }

  function rerenderTable() {
    const salons = filteredSalons();
    renderTableRows(tableBody, salons);
    summary.textContent = salons.length ? "1-" + salons.length + " of " + salons.length : "0-0 of 0";
  }

  function openForm(salon = null) {
    if (!selectedCompanyId) return;
    editingSalonId = salon?.id || null;
    formTitle.textContent = editingSalonId ? "Edit Salon" : "Add Salon";
    form.reset();
    setFormValues(form, salon);
    setFormError("");
    overlay.classList.add("show");
  }

  function closeForm() {
    overlay.classList.remove("show");
    editingSalonId = null;
    setFormError("");
  }

  async function loadSalonsForSelectedCompany() {
    if (!selectedCompanyId) {
      allSalons = [];
      addButton.disabled = true;
      tableBody.innerHTML = "<tr class='salon-empty-row admin-empty-row'><td colspan='5'>Select a company first.</td></tr>";
      summary.textContent = "0-0 of 0";
      return;
    }

    addButton.disabled = false;
    tableBody.innerHTML = "<tr><td colspan='5'>Loading salons...</td></tr>";
    setPageError("");

    try {
      allSalons = (await fetchSalonsByCompany(selectedCompanyId)).map(normalizeSalon);
      rerenderTable();
    } catch (error) {
      allSalons = [];
      tableBody.innerHTML = "<tr class='salon-empty-row admin-empty-row'><td colspan='5'>Failed to load salons.</td></tr>";
      summary.textContent = "0-0 of 0";
      setPageError(error?.message || "Failed to load salons.");
    }
  }

  addButton.addEventListener("click", function () {
    openForm();
  });

  closeButton.addEventListener("click", closeForm);

  searchInput.addEventListener("input", rerenderTable);

  companySelect.addEventListener("change", async function () {
    selectedCompanyId = companySelect.value;
    searchInput.value = "";
    closeForm();
    await loadSalonsForSelectedCompany();
  });

  tableBody.addEventListener("click", async function (event) {
    const editButton = event.target.closest(".salon-edit-btn");
    if (editButton) {
      const salon = allSalons.find(function (item) {
        return String(item.id) === String(editButton.dataset.id);
      });
      if (salon) {
        openForm(salon);
      }
      return;
    }

    const deleteButton = event.target.closest(".salon-delete-btn");
    if (!deleteButton || isActionPending) {
      return;
    }

    const id = deleteButton.dataset.id;
    const salon = allSalons.find(function (item) {
      return String(item.id) === String(id);
    });
    if (!salon || !window.confirm("Delete " + salon.name + "?")) {
      return;
    }

    isActionPending = true;
    deleteButton.disabled = true;
    setPageError("");
    try {
      await deleteSalon(id);
      allSalons = allSalons.filter(function (item) {
        return String(item.id) !== String(id);
      });
      rerenderTable();
    } catch (error) {
      setPageError(error?.message || "Failed to delete salon.");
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

    const payload = salonPayloadFromForm(form);
    const validationError = validateSalonPayload(payload);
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
      if (editingSalonId) {
        const updated = normalizeSalon(await updateSalon(editingSalonId, payload));
        allSalons = allSalons.map(function (salon) {
          return String(salon.id) === String(updated.id) ? updated : salon;
        });
      } else {
        const created = normalizeSalon(await createSalon(selectedCompanyId, payload));
        allSalons = [created].concat(allSalons);
      }
      closeForm();
      rerenderTable();
    } catch (error) {
      setFormError(error?.message || "Failed to save salon.");
    } finally {
      isSaving = false;
      saveButton.disabled = false;
      saveButton.textContent = "Save";
    }
  });

  (async function loadInitialData() {
    try {
      companies = await fetchCompanies();
      selectedCompanyId = companies[0]?.id || "";
      companySelect.innerHTML = companies.length
        ? renderCompanyOptions(companies, selectedCompanyId)
        : '<option value="">No companies</option>';
      await loadSalonsForSelectedCompany();
    } catch (error) {
      companies = [];
      selectedCompanyId = "";
      companySelect.innerHTML = '<option value="">No companies</option>';
      tableBody.innerHTML = "<tr class='salon-empty-row admin-empty-row'><td colspan='5'>Failed to load companies.</td></tr>";
      setPageError(error?.message || "Failed to load companies.");
      addButton.disabled = true;
      summary.textContent = "0-0 of 0";
    }
  })();
}
