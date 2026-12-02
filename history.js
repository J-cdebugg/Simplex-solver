
/* Problem history list with per-record and full-history deletion. */
(function () {
  'use strict';

  const App = window.SimplexApp;
  const host = document.getElementById('history-list');

  if (!App || !host) return;

  function renderHistory() {
    const records = App.safeReadHistory();

    if (!records.length) {
      host.innerHTML = `
        <div class="history-empty">
          <h2>No saved problems yet</h2>
          <p>When you solve a model, its inputs, result, and recorded simplex tableaus are saved here in this browser.</p>
          <a href="solver.html" class="button button-primary">Create your first problem →</a>
        </div>`;

      document.getElementById('delete-all-history').disabled = true;
      return;
    }

    document.getElementById('delete-all-history').disabled = false;

    host.innerHTML = records.map(record => {
      const status = record.result.status || 'unknown';

      const objective =
        record.result.objectiveValue === null ||
        record.result.objectiveValue === undefined
          ? 'No optimal value'
          : `Z = ${App.formatNumber(record.result.objectiveValue)}`;

      const summary =
        `${App.objectiveText(record.model)} · ${record.model.constraints.length} constraint(s)`;

      const link = `solution.html?id=${encodeURIComponent(record.id)}`;

      return `
        <article class="history-item" data-record-id="${App.escapeHTML(record.id)}">
          <div class="history-item-main">
            <h2>${App.escapeHTML(summary)}</h2>
            <p>
              ${App.escapeHTML(App.formatDate(record.createdAt))}
              · ${record.model.objective.length} variable(s)
              · ${Number(record.result.iterations) || 0} pivot(s)
            </p>
            <div class="history-item-meta">
              <span class="mini-pill">${App.escapeHTML(status.replace(/_/g, ' '))}</span>
              <span class="mini-pill">${App.escapeHTML(objective)}</span>
            </div>
          </div>

          <div class="history-item-actions">
            <a class="button button-small button-primary" href="${link}">View solution</a>
            <button
              class="button button-small button-danger"
              type="button"
              data-delete-id="${App.escapeHTML(record.id)}"
            >Delete</button>
          </div>
        </article>`;
    }).join('');
  }

  host.addEventListener('click', event => {
    const button = event.target.closest('[data-delete-id]');
    if (!button) return;

    const id = button.getAttribute('data-delete-id');

    if (!window.confirm(
      'Delete this saved problem and its solution? This cannot be undone.'
    )) {
      return;
    }

    const result = App.deleteRecord(id);
    const feedback = document.getElementById('history-feedback');

    feedback.hidden = false;
    feedback.classList.toggle('success', result.ok && result.deleted);

    feedback.textContent = result.ok
      ? (result.deleted
          ? 'Saved problem deleted.'
          : 'That saved problem was not found.')
      : result.message;

    renderHistory();
  });

  document.getElementById('delete-all-history').addEventListener('click', () => {
    const records = App.safeReadHistory();

    if (!records.length) return;

    if (!window.confirm(
      `Delete all ${records.length} saved problems? This cannot be undone.`
    )) {
      return;
    }

    const result = App.deleteAllHistory();
    const feedback = document.getElementById('history-feedback');

    feedback.hidden = false;
    feedback.classList.toggle('success', result.ok);

    feedback.textContent = result.ok
      ? 'All saved problem history has been deleted.'
      : result.message;

    renderHistory();
  });

  renderHistory();
})();
