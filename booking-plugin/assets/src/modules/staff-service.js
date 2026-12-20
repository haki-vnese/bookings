import { getApiRoot } from "./api-runtime.js";
import { authenticatedFetch } from "./authenticated-fetch.js";

async function request(path = "", options = {}) {
  const response = await authenticatedFetch(`${getApiRoot()}/staff${path}`, options);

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

function toViewLinkedUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    fullName: user.fullName || "",
    email: user.email || "",
    phone: user.phone || "",
    status: user.status || ""
  };
}

function toViewAssignmentHistory(assignment) {
  return {
    id: assignment.id || "",
    salonId: assignment.salonId || "",
    salonName: assignment.salonName || "",
    active: Boolean(assignment.active),
    fromDate: assignment.fromDate || "",
    toDate: assignment.toDate || ""
  };
}

function toViewStaff(staff) {
  const assignmentHistory = Array.isArray(staff.assignmentHistory)
    ? staff.assignmentHistory.map(toViewAssignmentHistory)
    : [];
  const currentAssignment = assignmentHistory.find(function (assignment) {
    return String(assignment.salonId) === String(staff.salonId);
  });

  return {
    id: staff.id,
    salonId: staff.salonId || "",
    salonName: currentAssignment?.salonName || "",
    assignmentId: staff.assignmentId || "",
    assignmentActive: staff.assignmentActive !== undefined ? Boolean(staff.assignmentActive) : Boolean(staff.isActive),
    fromDate: staff.fromDate || "",
    toDate: staff.toDate || "",
    userId: staff.userId || "",
    user: toViewLinkedUser(staff.user),
    displayName: staff.displayName || "",
    email: staff.email || "",
    phone: staff.phone || "",
    title: staff.title || "",
    color: staff.color || "",
    sortOrder: staff.sortOrder || 0,
    active: Boolean(staff.isActive),
    bookable: Boolean(staff.bookable),
    deletedAt: staff.deletedAt || "",
    deletedBy: staff.deletedBy || "",
    assignmentHistory,
    createdAt: staff.createdAt || "",
    updatedAt: staff.updatedAt || ""
  };
}

export async function fetchStaff(options = {}) {
  const queryParams = new URLSearchParams();
  if (options.includeDeleted) queryParams.set("includeDeleted", "true");
  if (options.includeInactiveAssignments) queryParams.set("includeInactiveAssignments", "true");
  if (options.includeHistory === false) queryParams.set("includeHistory", "false");
  if (options.salonId) queryParams.set("salonId", options.salonId);

  const query = queryParams.toString() ? `?${queryParams.toString()}` : "";
  const data = await request(`/${query}`, { signal: options.signal });
  return Array.isArray(data) ? data.map(toViewStaff) : [];
}

export async function fetchStaffMember(id, { salonId, signal } = {}) {
  const query = salonId ? `?${new URLSearchParams({ salonId })}` : "";
  return toViewStaff(await request(`/${encodeURIComponent(id)}${query}`, { signal }));
}

export async function createStaff(input) {
  const created = await request("/", {
    method: "POST",
    body: JSON.stringify(input)
  });

  return toViewStaff(created);
}

export async function updateStaff(id, patch) {
  const updated = await request(`/${id}`, {
    method: "PUT",
    body: JSON.stringify(patch)
  });

  return toViewStaff(updated);
}

export async function deleteStaff(id, options = {}) {
  const query = options.deleteLinkedUser ? "?deleteLinkedUser=true" : "";
  return request(`/${id}${query}`, { method: "DELETE" });
}
