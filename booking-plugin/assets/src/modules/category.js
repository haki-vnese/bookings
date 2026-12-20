// Category feature module:
// Flow tổng quan:
// 1) Render khung UI (header + table + form)
// 2) Khởi tạo state cục bộ `allCategories`
// 3) Bind search input để filter ngay trên state hiện có
// 4) Gọi backend qua category-service để seed (nếu cần) + fetch dữ liệu thật
// 5) Re-render table và summary
import { 
  fetchCategories, 
  seedCategoriesIfEmpty,
  createCategory,
  updateCategory,
  deleteCategory
 } from "./category-service.js";
import { getSalonId } from "./api-runtime.js";


 // Helper: render switch toggle với data-field để biết đang toggle field nào của category.
// Render component switch bật/tắt cho các cột Active/Online/Check-in.
// Các input này dùng data-id và data-field để handler chung có thể update đúng bản ghi.
function toggleSwitch(isOn, id, field, disabled = false) {
  return `
    <label class="switch">
      <input
        type="checkbox"
        class="category-toggle"
        data-id="${id}"
        data-field="${field}"
        ${disabled ? "disabled" : ""}
        ${isOn ? "checked" : ""}
      >
      <span class="slider"></span>
    </label>
  `;
}

// Debounce để giảm tần suất gọi rerender khi user nhập search.
// Điều này giúp tránh render quá nhiều và cải thiện hiệu năng khi danh sách lớn.
function debounce(fn, delay) {
  let timerId;
  return function () {
    const args = arguments;
    clearTimeout(timerId);
    timerId = window.setTimeout(function () {
      fn.apply(null, args);
    }, delay);
  };
}

// Chuẩn hóa một category để cache giá trị tìm kiếm không phân biệt chữ hoa/thường.
function normalizeCategory(category) {
  return {
    ...category,
    lowerName: (category.name || "").trim().toLowerCase()
  };
}

function normalizeCategories(categories) {
  return categories.map(normalizeCategory);
}

// Render hàng table của category.
// Nếu đang edit một category thì hàng tương ứng sẽ hiển thị dạng edit inline.
function categoryRows(categories, editingCategoryId = null, canManage = true) {
  return categories.map(function (cat) {
    const isEditing = canManage && editingCategoryId != null && String(cat.id) === String(editingCategoryId);
    if (isEditing) {
      // Nếu đang edit thì hiển thị row với input để user chỉnh sửa trực tiếp trên table.
      return `
        <tr class="category-edit-row">
          <td>
            <input class="category-name-input" type="text" value="${cat.name}">
          </td>
          <td>
            <input class="category-color-input" type="color" value="${cat.color || '#ffffff'}">
          </td>
          <td>${toggleSwitch(cat.active, cat.id, "active")}</td>
          <td>${toggleSwitch(cat.online, cat.id, "online")}</td>
          <td>${toggleSwitch(cat.checkin, cat.id, "checkin")}</td>
          <td>
            <button class="save-btn" data-id="${cat.id}">Save</button>
            <button class="cancel-btn" data-id="${cat.id}">Cancel</button>
          </td>
        </tr>
      `;
    }
    
    return `
      <tr class="${cat.active ? "" : "category-inactive-row"}">
        <td>${cat.name}</td>
        <td>${cat.color ? `<span class="color-dot" style="background:${cat.color}"></span>` : ""}</td>
          <td>${toggleSwitch(cat.active, cat.id, "active", !canManage)}</td>
          <td>${toggleSwitch(cat.online, cat.id, "online", !canManage)}</td>
          <td>${toggleSwitch(cat.checkin, cat.id, "checkin", !canManage)}</td>
        <td>
          ${canManage ? `<button class="edit-btn admin-action-btn admin-edit-btn" data-id="${cat.id}" title="Edit category"><i class="fa-regular fa-pen-to-square"></i></button>
          <button class="delete-btn admin-action-btn admin-delete-btn" data-id="${cat.id}" title="Deactivate category"><i class="fa-regular fa-eye-slash"></i></button>` : "Shared by your company"}
        </td>
      </tr>
    `;
  }).join("");
}

// Render tbody từ mảng categories truyền vào.
// Nếu rỗng thì hiển thị empty-row để người dùng biết chưa có dữ liệu.
function renderCategoryTableRows(tableBody, categories, editingCategoryId, canManage) {
  if (!categories.length) {
    tableBody.innerHTML = "<tr class='category-empty-row admin-empty-row'><td colspan='6'>No categories found.</td></tr>";
    return;
  }

  tableBody.innerHTML = categoryRows(categories, editingCategoryId, canManage);
}

// Footer summary dạng "1-n of n".
function renderTableSummary(summaryElement, totalCount) {
  if (!summaryElement) {
    return;
  }

  if (!totalCount) {
    summaryElement.textContent = "0-0 of 0";
    return;
  }

  summaryElement.textContent = "1-" + totalCount + " of " + totalCount;
}

function colorOptions() {
  const colors = [
    "#ff8eb5", "#d990d7", "#b3b8ee", "#76b2f2",
    "#87dce6", "#61c8bd", "#9be0b0", "#e3ef80",
    "#ffe56c", "#ffb65c", "#8aa3c4", "#6f91d4",
    "#b071c8", "#c77c70"
  ];

  return colors.map(function (color, index) {
    return `
      <label class="color-choice">
        <input type="radio" name="category-color" value="${color}" ${index === 0 ? "checked" : ""}>
        <span style="background:${color}"></span>
      </label>
    `;
  }).join("");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderSalonOptions(salons, selectedSalonId) {
  return salons.map(function (salon) {
    return `<option value="${escapeHtml(salon.id)}"${String(salon.id) === String(selectedSalonId) ? " selected" : ""}>${escapeHtml(salon.name)}</option>`;
  }).join("");
}

// Hai hàm này được expose ra global (qua main.js) để support inline onclick trong template.
export function openCategoryForm() {
  const form = document.getElementById("category-form");
  if (form) {
    form.classList.add("show");
  }
}

export function closeCategoryForm() {
  const form = document.getElementById("category-form");
  if (form) {
    form.classList.remove("show");
  }
}

export function renderCategoryPage(contentElement, appContext = {}) {
  // Sửa lỗi runtime: khai báo state trước khi dùng trong template.
  // Local state quản lý dữ liệu đã load và trạng thái edit.
  let allCategories = [];
  let editingCategoryId = null; // Lưu ID category đang edit để table có thể render hàng edit inline.
  let showInactiveCategories = false;
  const scopedSalons = Array.isArray(appContext.scope?.salons) ? appContext.scope.salons : [];
  const canManageCategories = appContext.effectiveRole === "company_admin" || appContext.effectiveRole === "super_admin";
  const configuredSalonId = getSalonId();
  const configuredSalonAllowed = configuredSalonId && scopedSalons.some(function (salon) {
    return String(salon.id) === String(configuredSalonId);
  });
  let selectedSalonId = configuredSalonAllowed
    ? configuredSalonId
    : (scopedSalons[0]?.id || "");

  contentElement.innerHTML = `
    <div class="category-page admin-page">
      <div class="category-header admin-page-header">
        <h2>Categories</h2>
        ${canManageCategories ? `<button class="add-category-btn admin-primary-btn" onclick="openCategoryform()" ${selectedSalonId ? "" : "disabled"}>Add New Category</button>` : ""}
      </div>
      <div class="category-tools admin-tools">
        <div class="search-box">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input class="category-search-input" type="text" placeholder="Search..." />
        </div>
        <div class="category-tool-actions">
          ${scopedSalons.length > 1 ? `
            <label class="category-salon-filter">
              <span>Salon</span>
              <select class="category-salon-select admin-input">${renderSalonOptions(scopedSalons, selectedSalonId)}</select>
            </label>
          ` : ""}
          <label class="category-show-inactive">
            <input class="category-show-inactive-input" type="checkbox">
            <span>Show inactive</span>
          </label>
          <button class="reorder-btn">Reorder</button>
        </div>
      </div>
      <p class="category-page-error admin-page-error"></p>
      <div class="category-table-card admin-table-card">
        <table class="category-table admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Color Code</th>
              <th>Active</th>
              <th>Online Booking</th>
              <th>Check In</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody class="category-table-body">${categoryRows(allCategories, editingCategoryId, canManageCategories)}</tbody>
        </table>
        <div class="table-footer">
          <span>Rows</span>
          <span>10 <i class="fa-solid fa-chevron-down"></i></span>
          <span class="category-table-summary">0-0 of 0</span>
          <i class="fa-solid fa-chevron-left"></i>
          <i class="fa-solid fa-chevron-right"></i>
        </div>
      </div>
    </div>
    <div class="form-overlay" id="category-form">
      <div class="category-form admin-form">
        <div class="form-header">
          <h3>Add Category</h3>
          <button class="close-form" onclick="closeCategoryform()">x</button>
        </div>
        <div class="form-body">
          <input class="category-input" type="text" placeholder="Name *">
          <label class="color-label">Color</label>
          <div class="color-options">${colorOptions()}</div>
          <textarea class="category-description" placeholder="Description"></textarea>
          <div class="form-switches">
            <label>${toggleSwitch(true, "new", "online")} Online Booking</label>
            <label>${toggleSwitch(true, "new", "checkin")} Check In</label>
          </div>
        </div>
        <button class="save-category-btn admin-primary-btn admin-form-save-btn">Save</button>
      </div>
    </div>
  `;

  const searchInput = contentElement.querySelector(".category-search-input");
  const tableBody = contentElement.querySelector(".category-table-body");
  const tableSummary = contentElement.querySelector(".category-table-summary");
  const saveButton = contentElement.querySelector(".save-category-btn");
  const addButton = contentElement.querySelector(".add-category-btn");
  const nameInput = contentElement.querySelector(".category-input");
  const descriptionInput = contentElement.querySelector(".category-description");
  const showInactiveInput = contentElement.querySelector(".category-show-inactive-input");
  const pageError = contentElement.querySelector(".category-page-error");
  const salonSelect = contentElement.querySelector(".category-salon-select");

  if (!searchInput || !tableBody || !tableSummary || !showInactiveInput || !pageError || (canManageCategories && (!saveButton || !addButton || !nameInput || !descriptionInput))) {
    return;
  }
  const formBody = contentElement.querySelector(".form-body");
  let isSaving = false; // Trạng thái khi tạo category mới trong slide-over form.
  let isActionPending = false; // Khóa thao tác khi đang thực hiện save/delete inline.
  let inlineEditError = ""; // Lưu lỗi hiển thị cho edit row.

  const tableCard = contentElement.querySelector(".category-table-card");
  const inlineError = document.createElement("p");
  inlineError.className = "category-inline-error";
  inlineError.style.margin = "0 20px 12px";
  inlineError.style.color = "#c62828";
  inlineError.style.fontSize = "13px";
  inlineError.style.display = "none";
  if (tableCard) {
    tableCard.insertBefore(inlineError, tableCard.querySelector(".table-footer"));
  }

  function setInlineError(message) {
    // Hiển thị lỗi phía trên bảng khi save/delete inline gặp lỗi.
    inlineEditError = message || "";
    inlineError.textContent = inlineEditError;
    inlineError.style.display = inlineEditError ? "block" : "none";
  }

  function clearInlineError() {
    setInlineError("");
  }

  function setPageError(message) {
    pageError.textContent = message || "";
    pageError.style.display = message ? "block" : "none";
  }

  function requireSelectedSalon() {
    if (selectedSalonId) {
      if (addButton) addButton.disabled = false;
      setPageError("");
      return true;
    }

    if (addButton) addButton.disabled = true;
    tableBody.innerHTML = "<tr class='category-empty-row admin-empty-row'><td colspan='6'>No salon available for this account.</td></tr>";
    renderTableSummary(tableSummary, 0);
    setPageError("No salon is available for this account.");
    return false;
  }

  // Vùng hiển thị lỗi validation/form submit.
  const formError = document.createElement("p");
  formError.className = "category-form-error admin-form-error";
  formError.style.margin = "8px 0 0";
  formError.style.color = "#c62828";
  formError.style.fontSize = "12px";
  formError.style.display = "none";
  if (formBody) {
    formBody.appendChild(formError);
  }

  function setFormError(message) {
    if (!message) {
      formError.textContent = "";
      formError.style.display = "none";
      return;
    }
    formError.textContent = message;
    formError.style.display = "block";
  }

  function rerenderTable() {
    // Re-render table mỗi khi dữ liệu hoặc trạng thái edit thay đổi.
    // Luôn giữ query search hiện tại để không mất filter sau CRUD.
    const query = searchInput.value.trim().toLowerCase();
    const filteredCategories = allCategories.filter(function (cat) {
      const matchesSearch = (cat.lowerName || (cat.name || "").toLowerCase()).includes(query);
      const matchesActiveFilter = showInactiveCategories || cat.active;
      return matchesSearch && matchesActiveFilter;
    });
    renderCategoryTableRows(tableBody, filteredCategories, editingCategoryId, canManageCategories);
    renderTableSummary(tableSummary, filteredCategories.length);
  }

  // Lần render đầu tiên: state đang rỗng.
  rerenderTable();

  // Search chỉ filter trên dữ liệu đã load trong memory.
  // Dùng debounce để tránh rerender quá nhiều khi người dùng gõ liên tục.
  const debouncedSearch = debounce(rerenderTable, 220);
  searchInput.addEventListener("input", debouncedSearch);

  showInactiveInput.addEventListener("change", function () {
    showInactiveCategories = showInactiveInput.checked;
    editingCategoryId = null;
    clearInlineError();
    rerenderTable();
  });

  async function saveCategoryEdit(id, payload, salonId) {
    try {
      return await updateCategory(id, payload, { salonId });
    } catch (error) {
      const category = error.inactiveCategory;
      if (!category || selectedSalonId !== salonId || !tableBody.isConnected) {
        throw error;
      }
      if (!window.confirm(`"${category.name}" is inactive. Reactivate this category for all salons in the company? Choose a different name to save the original edit.`)) {
        return null;
      }
      return updateCategory(category.id, { active: true }, { salonId });
    }
  }

  if (salonSelect) {
    salonSelect.addEventListener("change", async function () {
      selectedSalonId = salonSelect.value;
      allCategories = [];
      editingCategoryId = null;
      clearInlineError();
      setFormError("");
      closeCategoryForm();
      await loadCategoryData();
    });
  }

  // Xử lý toggle active/online/checkin.
  // Khóa input trong lúc gọi API để tránh spam và rollback nếu API lỗi.
  tableBody.addEventListener("change", async function (event) {
    if (!canManageCategories) return;
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.classList.contains("category-toggle")) {
      return;
    }

    const id = input.dataset.id;
    const field = input.dataset.field;
    if (!id || !field) {
      return;
    }

    const previousValue = !input.checked;

    input.disabled = true; // Disable toggle để tránh spam click khi đang chờ phản hồi.
    try {
      // PATCH 1 field: active | online | checkin.
      const updated = normalizeCategory(await updateCategory(id, { [field]: input.checked }, { salonId: selectedSalonId }));

      // Đồng bộ lại state cục bộ bằng row backend mới trả về.
      allCategories = allCategories.map(function (cat) {
        return cat.id === id ? updated : cat;
      });
      rerenderTable();
    } catch (error) {
      // Rollback UI nếu call API lỗi.
      input.checked = previousValue;
      console.error("Failed to update category:", error);
    } finally {
      input.disabled = false;
    }
  });

  // Click handler chung cho các hành động trong bảng: edit/cancel/save/delete.
  tableBody.addEventListener("click", async function (event) {
    if (!canManageCategories) return;
    const target = event.target;

    const editBtn = target.closest(".edit-btn");
    if (editBtn) {
      if (isActionPending) {
        return;
      }
      const id = editBtn.dataset.id;
      if (!id) {
        return;
      }
      editingCategoryId = id;
      clearInlineError();
      rerenderTable();
      return;
    }

    const cancelBtn = target.closest(".cancel-btn");
    if (cancelBtn) {
      // Hủy edit mode và quay lại render bình thường.
      editingCategoryId = null;
      clearInlineError();
      rerenderTable();
      return;
    }

    const saveBtn = target.closest(".save-btn");
    if (saveBtn) {
      // Lưu chỉnh sửa inline.
      // Validate dữ liệu trước khi gọi API và hiển thị lỗi nếu không hợp lệ.
      if (isActionPending) {
        return;
      }

      const id = saveBtn.dataset.id;
      if (!id) {
        return;
      }

      const row = saveBtn.closest("tr");
      if (!row) {
        return;
      }

      const nameInput = row.querySelector(".category-name-input");
      const colorInput = row.querySelector(".category-color-input");
      if (!nameInput || !colorInput) {
        return;
      }

      const name = nameInput.value.trim();
      if (!name) {
        setInlineError("Category name is required.");
        nameInput.focus();
        return;
      }

      const onlineToggle = row.querySelector('.category-toggle[data-field="online"]');
      const checkinToggle = row.querySelector('.category-toggle[data-field="checkin"]');
      const activeToggle = row.querySelector('.category-toggle[data-field="active"]');

      const payload = {
        name: name,
        color: colorInput.value,
        online: onlineToggle ? onlineToggle.checked : undefined,
        checkin: checkinToggle ? checkinToggle.checked : undefined,
        active: activeToggle ? activeToggle.checked : undefined
      };

      isActionPending = true;
      saveBtn.disabled = true;
      const previousText = saveBtn.textContent;
      saveBtn.textContent = "Saving...";
      clearInlineError();

      const salonId = selectedSalonId;
      try {
        const saved = await saveCategoryEdit(id, payload, salonId);
        if (selectedSalonId !== salonId) return;
        if (!saved) {
          setInlineError("Choose a different name to save this category.");
          nameInput.focus();
          return;
        }
        const updated = normalizeCategory(saved);
        const updatedIndex = allCategories.findIndex((category) => category.id === updated.id);
        if (updatedIndex === -1) {
          allCategories.push(updated);
        } else {
          allCategories[updatedIndex] = updated;
        }
        editingCategoryId = null;
        rerenderTable();
      } catch (error) {
        if (selectedSalonId !== salonId) return;
        console.error("Failed to update category:", error);
        setInlineError(error?.message || "Failed to save category. Please try again.");
      } finally {
        isActionPending = false;
        saveBtn.disabled = false;
        saveBtn.textContent = previousText;
      }
      return;
    }

    const deleteBtn = target.closest(".delete-btn");
    if (!deleteBtn) {
      return;
    }

    // Không cho phép thao tác khi đang có request khác đang xử lý.
    if (isActionPending) {
      return;
    }

    const id = deleteBtn.dataset.id;
    if (!id) {
      return;
    }

    const category = allCategories.find(function (cat) {
      return String(cat.id) === String(id);
    });
    const categoryName = category?.name || "this category";
    if (!window.confirm("Deactivate " + categoryName + " for every salon in this company?")) {
      return;
    }

    isActionPending = true;
    deleteBtn.disabled = true;
    clearInlineError();
    try {
      await deleteCategory(id, { salonId: selectedSalonId });
      allCategories = allCategories.map(function (cat) {
        return String(cat.id) === String(id) ? { ...cat, active: false } : cat;
      });
      rerenderTable();
    } catch (error) {
      setInlineError(error?.message || "Failed to delete category. Please try again.");
    } finally {
      isActionPending = false;
      if (deleteBtn && deleteBtn.isConnected) {
        deleteBtn.disabled = false;
      }
    }
  });

  // Create category from slide-over form.
  if (canManageCategories) saveButton.addEventListener("click", async function () {
    if (isSaving) {
      return;
    }

    const name = nameInput.value.trim();
    if (!name) {
      setFormError("Category name is required.");
      nameInput.focus();
      return;
    }
    const nameLower = name.toLowerCase();
    const duplicateName = allCategories.some(function (cat) {
      return (cat.lowerName || (cat.name || "").trim().toLowerCase()) === nameLower;
    });
    if (duplicateName) {
      setFormError("Category name already exists.");
      nameInput.focus();
      return;
    }
    setFormError("");

    const selectedColor = contentElement.querySelector('input[name="category-color"]:checked');
    const onlineInput = contentElement.querySelector('.form-switches .category-toggle[data-field="online"]');
    const checkinInput = contentElement.querySelector('.form-switches .category-toggle[data-field="checkin"]');

    try {
      isSaving = true;
      saveButton.disabled = true;
      saveButton.textContent = "Saving...";

      // Tạo category mới từ dữ liệu form slide-over.
      const created = await createCategory({
        name: name,
        description: descriptionInput.value.trim(),
        color: selectedColor ? selectedColor.value : "",
        online: onlineInput ? onlineInput.checked : true,
        checkin: checkinInput ? checkinInput.checked : true
      }, { salonId: selectedSalonId });

      // Thêm lên đầu danh sách để user thấy item mới ngay.
      allCategories = [normalizeCategory(created)].concat(allCategories);

      // Reset form sau khi create thành công.
      nameInput.value = "";
      descriptionInput.value = "";
      const firstColor = contentElement.querySelector('input[name="category-color"]');
      if (firstColor) {
        firstColor.checked = true;
      }
      closeCategoryForm();
      rerenderTable();
    } catch (error) {
      setFormError(error?.message || "Failed to create category.");
      console.error("Failed to create category:", error);
    } finally {
      isSaving = false;
      saveButton.disabled = false;
      saveButton.textContent = "Save";
    }
  });

  // Load dữ liệu thật từ backend:
  // - bước 1: seed nếu bảng chưa có gì
  // - bước 2: fetch list mới nhất
  // - bước 3: cập nhật UI
  async function loadCategoryData() {
    if (!requireSelectedSalon()) {
      return;
    }

    try {
      tableBody.innerHTML = "<tr><td colspan='6'>Loading categories...</td></tr>";
      // Seed chỉ chạy khi table rỗng (logic do backend quyết định).
      if (canManageCategories) await seedCategoriesIfEmpty({ salonId: selectedSalonId });

      // Lấy danh sách mới nhất từ backend và render ra UI.
      allCategories = normalizeCategories(await fetchCategories({ salonId: selectedSalonId }));
      rerenderTable();
    } catch (error) {
      tableBody.innerHTML = "<tr class='category-empty-row admin-empty-row'><td colspan='6'>Failed to load categories.</td></tr>";
      renderTableSummary(tableSummary, 0);
      setPageError(error?.message || "Failed to load categories.");
    }
  }

  loadCategoryData();
}
