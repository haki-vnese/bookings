import { fetchCategories } from './category-service.js';
import { getSalonId } from './api-runtime.js';
import { createService, deleteService, fetchServices, updateService } from './service-service.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderSalonOptions(salons, selectedId) {
  return salons.map((salon) => `<option value="${escapeHtml(salon.id)}"${String(salon.id) === String(selectedId) ? ' selected' : ''}>${escapeHtml(salon.name)}</option>`).join('');
}

function formatPrice(value) {
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(Number(value) || 0);
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function categoryIsActive(category) {
  return category.active === true || category.isActive === true;
}

function categoryOptions(categories, selectedId) {
  return categories
    .filter((category) => categoryIsActive(category) || String(category.id) === String(selectedId))
    .map((category) => `<option value="${escapeHtml(category.id)}"${String(category.id) === String(selectedId) ? ' selected' : ''}>${escapeHtml(category.name)}${categoryIsActive(category) ? '' : ' (Inactive)'}</option>`)
    .join('');
}

function serviceRows(services, categories) {
  if (!services.length) return `<tr class="service-empty-row admin-empty-row"><td colspan="6">No services match your search.</td></tr>`;
  return services.map((service) => `
    <tr class="${service.isActive ? '' : 'service-inactive-row'}">
      <td><strong title="Created by ${escapeHtml(service.createdBy)} on ${escapeHtml(formatDate(service.createdAt))}&#10;Updated by ${escapeHtml(service.updatedBy)} on ${escapeHtml(formatDate(service.updatedAt))}">${escapeHtml(service.name)}</strong>
        ${service.description ? `<p class="service-description">${escapeHtml(service.description)}</p>` : ''}
      </td>
      <td>${escapeHtml(service.categoryName || categories.find((category) => String(category.id) === String(service.categoryId))?.name || 'Uncategorized')}</td>
      <td>${formatPrice(service.price)}</td>
      <td>${escapeHtml(service.durationMinutes)} min</td>
      <td><label class="service-status-control"><input type="checkbox" class="service-active-toggle" data-id="${escapeHtml(service.id)}" ${service.isActive ? 'checked' : ''}><span>${service.isActive ? 'Active' : 'Inactive'}</span></label></td>
      <td class="service-row-actions">
        <button type="button" class="service-edit-btn admin-action-btn admin-edit-btn" data-id="${escapeHtml(service.id)}" aria-label="Edit ${escapeHtml(service.name)}">Edit</button>
        <button type="button" class="service-delete-btn admin-action-btn admin-delete-btn" data-id="${escapeHtml(service.id)}" aria-label="Delete ${escapeHtml(service.name)}">Delete</button>
      </td>
    </tr>
  `).join('');
}

export function renderServicePage(contentElement, appContext = {}) {
  let allServices = [];
  let allCategories = [];
  let editingId = '';
  let selectedSalonId = '';
  let showInactive = false;
  let actionPending = false;
  const salons = Array.isArray(appContext.scope?.salons) ? appContext.scope.salons : [];
  const configuredSalonId = getSalonId();
  selectedSalonId = salons.some((salon) => String(salon.id) === String(configuredSalonId))
    ? configuredSalonId
    : (salons[0]?.id || '');

  contentElement.innerHTML = `
    <section class="service-page admin-page">
      <header class="service-header admin-page-header">
        <div><h2>Services</h2><p>Manage the services offered at each salon.</p></div>
        <button type="button" class="service-add-btn admin-primary-btn" ${selectedSalonId ? '' : 'disabled'}>Add service</button>
      </header>
      <div class="service-tools admin-tools">
        <label class="search-box"><span aria-hidden="true">⌕</span><input class="service-search" type="search" placeholder="Search services" aria-label="Search services"></label>
        <div class="service-tool-actions">
          ${salons.length > 1 ? `<label class="service-salon-filter"><span>Salon</span><select class="service-salon-select admin-input">${renderSalonOptions(salons, selectedSalonId)}</select></label>` : ''}
          <label class="service-inactive-filter"><input type="checkbox" class="service-show-inactive"><span>Show inactive</span></label>
        </div>
      </div>
      <p class="service-page-error admin-page-error" role="alert"></p>
      <div class="service-table-card admin-table-card">
        <table class="service-table admin-table">
          <thead><tr><th>Service</th><th>Category</th><th>Price</th><th>Duration</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody class="service-table-body"><tr><td colspan="6">Loading services…</td></tr></tbody>
        </table>
        <div class="table-footer"><span class="service-summary">0 services</span></div>
      </div>
    </section>
    <div class="form-overlay service-form-overlay" aria-hidden="true">
      <section class="service-form admin-form" role="dialog" aria-modal="true" aria-labelledby="service-form-title">
        <div class="form-header"><h3 id="service-form-title">Add service</h3><button type="button" class="close-form service-close-btn" aria-label="Close">×</button></div>
        <div class="form-body">
          <p class="service-form-error admin-form-error" role="alert"></p>
          <label class="admin-field-label">Service name<input class="admin-input service-name" maxlength="120" required></label>
          <label class="admin-field-label">Category<select class="admin-input service-category" required></select></label>
          <label class="admin-field-label">Price (CAD)<input class="admin-input service-price" type="number" min="0" step="0.01" inputmode="decimal" required></label>
          <label class="admin-field-label">Duration (minutes)<input class="admin-input service-duration" type="number" min="1" step="1" required></label>
          <label class="admin-field-label">Description (optional)<textarea class="admin-input service-description-input" rows="4" maxlength="1000"></textarea></label>
          <label class="service-form-active"><input type="checkbox" class="service-form-active-input" checked><span>Active</span></label>
          <div class="service-keep-form-option">
            <label class="service-form-active"><input type="checkbox" class="service-keep-form-input"><span>Keep form after saving</span></label>
          </div>
          <p class="service-form-status" role="status"></p>
          <div class="service-audit-panel"></div>
        </div>
        <div class="service-form-actions"><button type="button" class="service-cancel-btn">Cancel</button><button type="button" class="service-save-btn admin-primary-btn">Save service</button></div>
      </section>
    </div>
  `;

  const tableBody = contentElement.querySelector('.service-table-body');
  const searchInput = contentElement.querySelector('.service-search');
  const summary = contentElement.querySelector('.service-summary');
  const pageError = contentElement.querySelector('.service-page-error');
  const salonSelect = contentElement.querySelector('.service-salon-select');
  const showInactiveInput = contentElement.querySelector('.service-show-inactive');
  const addButton = contentElement.querySelector('.service-add-btn');
  const overlay = contentElement.querySelector('.service-form-overlay');
  const formTitle = contentElement.querySelector('#service-form-title');
  const formError = contentElement.querySelector('.service-form-error');
  const nameInput = contentElement.querySelector('.service-name');
  const categoryInput = contentElement.querySelector('.service-category');
  const priceInput = contentElement.querySelector('.service-price');
  const durationInput = contentElement.querySelector('.service-duration');
  const descriptionInput = contentElement.querySelector('.service-description-input');
  const activeInput = contentElement.querySelector('.service-form-active-input');
  const keepFormOption = contentElement.querySelector('.service-keep-form-option');
  const keepFormInput = contentElement.querySelector('.service-keep-form-input');
  const formStatus = contentElement.querySelector('.service-form-status');
  const auditPanel = contentElement.querySelector('.service-audit-panel');
  const saveButton = contentElement.querySelector('.service-save-btn');

  function setPageError(message) {
    pageError.textContent = message || '';
    pageError.style.display = message ? 'block' : 'none';
  }

  function setFormError(message) {
    formError.textContent = message || '';
    formError.style.display = message ? 'block' : 'none';
  }

  function renderTable() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    const visible = allServices.filter((service) => {
      const matchesText = [service.name, service.categoryName, service.description].join(' ').toLocaleLowerCase().includes(query);
      return matchesText && (showInactive || service.isActive);
    });
    tableBody.innerHTML = !allServices.length
      ? `<tr class="service-empty-row admin-empty-row"><td colspan="6">No services yet. Add a service to get started.</td></tr>`
      : serviceRows(visible, allCategories);
    summary.textContent = `${visible.length} ${visible.length === 1 ? 'service' : 'services'}`;
  }

  function openForm(service = null, { keepAfterSave = false } = {}) {
    editingId = service?.id || '';
    formTitle.textContent = service ? 'Edit service' : 'Add service';
    nameInput.value = service?.name || '';
    categoryInput.innerHTML = categoryOptions(allCategories, service?.categoryId);
    priceInput.value = service ? Number(service.price).toFixed(2) : '';
    durationInput.value = service?.durationMinutes || '';
    descriptionInput.value = service?.description || '';
    activeInput.checked = service ? service.isActive : true;
    keepFormOption.hidden = Boolean(service);
    keepFormInput.checked = keepAfterSave;
    formStatus.textContent = '';
    auditPanel.innerHTML = service
      ? `<p>Created by <strong>${escapeHtml(service.createdBy)}</strong> on ${escapeHtml(formatDate(service.createdAt))}</p><p>Last updated by <strong>${escapeHtml(service.updatedBy)}</strong> on ${escapeHtml(formatDate(service.updatedAt))}</p>`
      : '';
    auditPanel.hidden = !service;
    setFormError('');
    overlay.classList.add('show');
    overlay.setAttribute('aria-hidden', 'false');
    nameInput.focus();
  }

  function closeForm() {
    overlay.classList.remove('show');
    overlay.setAttribute('aria-hidden', 'true');
    editingId = '';
  }

  async function loadData() {
    if (!selectedSalonId) {
      tableBody.innerHTML = `<tr class="service-empty-row admin-empty-row"><td colspan="6">No salon is available for your account.</td></tr>`;
      addButton.disabled = true;
      summary.textContent = '0 services';
      return;
    }
    addButton.disabled = false;
    setPageError('');
    tableBody.innerHTML = `<tr><td colspan="6">Loading services…</td></tr>`;
    try {
      const [services, categories] = await Promise.all([
        fetchServices(selectedSalonId),
        fetchCategories({ salonId: selectedSalonId })
      ]);
      allServices = Array.isArray(services) ? services : [];
      allCategories = Array.isArray(categories) ? categories : [];
      renderTable();
      if (!allCategories.some(categoryIsActive)) {
        setPageError('There are no active categories yet. A company administrator can add one in Categories before you add a service.');
      }
    } catch (error) {
      allServices = [];
      tableBody.innerHTML = `<tr class="service-empty-row admin-empty-row"><td colspan="6">Services could not be loaded.</td></tr>`;
      summary.textContent = '0 services';
      setPageError(error?.message || 'Services could not be loaded. Please try again.');
    }
  }

  addButton.addEventListener('click', function () {
    if (actionPending) return;
    if (!allCategories.some(categoryIsActive)) {
      setPageError('Ask a company administrator to add a category before creating a service.');
      return;
    }
    openForm();
  });
  contentElement.querySelector('.service-close-btn').addEventListener('click', closeForm);
  contentElement.querySelector('.service-cancel-btn').addEventListener('click', closeForm);
  overlay.addEventListener('click', (event) => { if (event.target === overlay) closeForm(); });
  searchInput.addEventListener('input', renderTable);
  showInactiveInput.addEventListener('change', () => { showInactive = showInactiveInput.checked; renderTable(); });
  if (salonSelect) salonSelect.addEventListener('change', async () => {
    selectedSalonId = salonSelect.value;
    allServices = [];
    allCategories = [];
    closeForm();
    await loadData();
  });

  tableBody.addEventListener('click', async (event) => {
    const target = event.target.closest('button');
    if (!target || actionPending) return;
    const service = allServices.find((item) => String(item.id) === String(target.dataset.id));
    if (!service) return;
    if (target.classList.contains('service-edit-btn')) {
      openForm(service);
      return;
    }
    if (!target.classList.contains('service-delete-btn')) return;
    if (!window.confirm(`Permanently delete “${service.name}”? This is only possible if nothing is using it.`)) return;
    actionPending = true;
    target.disabled = true;
    setPageError('');
    try {
      await deleteService(service.id, selectedSalonId);
      allServices = allServices.filter((item) => String(item.id) !== String(service.id));
      renderTable();
    } catch (error) {
      setPageError(error?.message || 'This service could not be deleted. If it is being used, deactivate it instead.');
    } finally {
      actionPending = false;
      if (target.isConnected) target.disabled = false;
    }
  });

  tableBody.addEventListener('change', async (event) => {
    const toggle = event.target.closest('.service-active-toggle');
    if (!toggle || actionPending) return;
    const service = allServices.find((item) => String(item.id) === String(toggle.dataset.id));
    if (!service) return;
    const previous = service.isActive;
    toggle.disabled = true;
    actionPending = true;
    try {
      const updated = await updateService(service.id, { isActive: toggle.checked }, selectedSalonId);
      allServices = allServices.map((item) => String(item.id) === String(updated.id) ? updated : item);
      renderTable();
    } catch (error) {
      toggle.checked = previous;
      setPageError(error?.message || 'The service status could not be changed.');
    } finally {
      actionPending = false;
      if (toggle.isConnected) toggle.disabled = false;
    }
  });

  saveButton.addEventListener('click', async () => {
    if (actionPending) return;
    formStatus.textContent = '';
    const name = nameInput.value.trim();
    const price = priceInput.value;
    const durationMinutes = Number(durationInput.value);
    if (!name) return setFormError('Enter a service name.');
    if (!categoryInput.value) return setFormError('Choose a category.');
    if (price === '' || !Number.isFinite(Number(price)) || Number(price) < 0) return setFormError('Enter a valid price of zero or more.');
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1) return setFormError('Enter a duration in whole minutes greater than zero.');

    const payload = {
      name,
      categoryId: categoryInput.value,
      price: Number(price),
      durationMinutes,
      description: descriptionInput.value.trim(),
      isActive: activeInput.checked
    };
    const current = allServices.find((item) => String(item.id) === String(editingId));
    const keepAfterSave = !editingId && keepFormInput.checked;
    const salonId = selectedSalonId;
    actionPending = true;
    saveButton.disabled = true;
    saveButton.textContent = 'Saving…';
    setFormError('');
    try {
      const saved = current
        ? await updateService(current.id, payload, salonId)
        : await createService(payload, salonId);
      if (salonId !== selectedSalonId) return;
      allServices = current
        ? allServices.map((item) => String(item.id) === String(saved.id) ? saved : item)
        : [saved, ...allServices];
      renderTable();
      if (keepAfterSave && overlay.classList.contains('show')) {
        openForm(null, { keepAfterSave });
        formStatus.textContent = 'Service saved.';
      } else {
        closeForm();
      }
    } catch (error) {
      if (salonId === selectedSalonId) {
        setFormError(error?.message || 'The service could not be saved. Please try again.');
      }
    } finally {
      actionPending = false;
      saveButton.disabled = false;
      saveButton.textContent = 'Save service';
    }
  });

  loadData();
}
