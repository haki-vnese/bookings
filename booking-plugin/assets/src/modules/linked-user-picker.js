import { lookupUsers } from "./user-service.js";

export function bindLinkedUserPicker(search, select, status) {
  let selectedUser = null;
  let results = [];
  let timeout;
  let pending;

  function renderOptions() {
    const options = [new Option("No linked user", "")];
    if (selectedUser) {
      options.push(userOption(selectedUser));
    }
    results.forEach((user) => {
      if (user.id !== selectedUser?.id) options.push(userOption(user));
    });
    select.replaceChildren(...options);
    select.value = selectedUser?.id || "";
  }

  function userOption(user) {
    const name = user.fullName || "Current linked user";
    return new Option(user.email ? `${name} - ${user.email}` : name, user.id);
  }

  function cancel() {
    clearTimeout(timeout);
    pending?.abort();
  }

  function reset(user = null) {
    cancel();
    selectedUser = user;
    results = [];
    search.value = "";
    status.textContent = "Enter at least 2 characters to find a user.";
    renderOptions();
  }

  select.addEventListener("change", () => {
    if (select.value !== selectedUser?.id) {
      selectedUser = results.find((user) => user.id === select.value) || null;
    }
    renderOptions();
  });

  search.addEventListener("keydown", (event) => {
    if (event.key === "Enter") event.preventDefault();
  });

  search.addEventListener("input", () => {
    cancel();
    results = [];
    renderOptions();
    const term = search.value.trim();
    if (term.length < 2) {
      status.textContent = "Enter at least 2 characters to find a user.";
      return;
    }

    status.textContent = "Searching users…";
    timeout = setTimeout(async () => {
      if (!search.isConnected) return;
      const controller = new AbortController();
      pending = controller;
      try {
        const matches = await lookupUsers(term, { signal: controller.signal });
        if (controller.signal.aborted || !search.isConnected) return;
        results = matches;
        status.textContent = results.length ? "Choose a user from the results." : "No matching users.";
        renderOptions();
      } catch (_) {
        if (!controller.signal.aborted && search.isConnected) {
          status.textContent = "Could not search users. Change the search to try again.";
        }
      } finally {
        if (pending === controller) pending = null;
      }
    }, 300);
  });

  return { reset, cancel };
}
