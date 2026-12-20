export function createEditHistory(tableBody, { columns, fetchHistory, renderRows }) {
  let pending;

  function cancel() {
    pending?.abort();
  }

  async function load(record) {
    cancel();
    const controller = new AbortController();
    pending = controller;
    tableBody.innerHTML = `<tr><td colspan="${columns}"><span role="status">Loading history…</span></td></tr>`;

    try {
      const history = await fetchHistory(record, controller.signal);
      if (!controller.signal.aborted && tableBody.isConnected) {
        tableBody.innerHTML = renderRows(history);
      }
    } catch (_) {
      if (controller.signal.aborted || !tableBody.isConnected) return;
      tableBody.innerHTML = `<tr><td colspan="${columns}">History could not be loaded. <button type="button">Retry</button></td></tr>`;
      tableBody.querySelector("button").addEventListener("click", () => load(record));
    } finally {
      if (pending === controller) pending = null;
    }
  }

  return { load, cancel };
}
