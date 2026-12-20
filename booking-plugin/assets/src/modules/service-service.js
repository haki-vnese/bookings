import { getApiRoot } from './api-runtime.js';
import { authenticatedFetch } from './authenticated-fetch.js';

async function request(path = '', options = {}) {
  const { salonId = '', headers = {}, ...fetchOptions } = options;
  const response = await authenticatedFetch(`${getApiRoot()}/services${path}`, {
    ...fetchOptions,
    headers: salonId ? { ...headers, 'x-salon-id': salonId } : headers
  });

  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.message || data?.error || 'Unable to save this service. Please try again.');
  return data;
}

export function fetchServices(salonId) {
  return request('/', { salonId });
}

export function createService(input, salonId) {
  return request('/', {
    salonId,
    method: 'POST',
    body: JSON.stringify(input)
  });
}

export function updateService(id, input, salonId) {
  return request(`/${encodeURIComponent(id)}`, {
    salonId,
    method: 'PUT',
    body: JSON.stringify(input)
  });
}

export function deleteService(id, salonId) {
  return request(`/${encodeURIComponent(id)}`, { salonId, method: 'DELETE' });
}
