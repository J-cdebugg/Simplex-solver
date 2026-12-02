
/* Saved solution detail page controller. */
(function () {
  'use strict';

  const App = window.SimplexApp;
  const Results = window.SimplexResults;
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const host = document.getElementById('saved-solution-content');

  if (!App || !Results || !host) return;

  let record = id ? App.getRecord(id) : null;
  const feedback = document.getElementById('solution-feedback');

  function showMissing() {
    host.innerHTML = `
      <div class="history-empty">
        <h2>Saved problem not found</h2>
        <p>This record may have been deleted, or it may belong to a different browser or device.</p>
        <a class="button button-primary" href="history.html">
          Return to problem history
        </a>
      </div>
    `;

    document.getElementById('download-word').disabled = true;
    document.getElementById('download-text').disabled = true;
    document.getElementById('delete-record').disabled = true;
  }

  if (!record) {
    showMissing();
    return;
  }

  document.getElementById('solution-date').textContent =
    `Saved ${App.formatDate(record.createdAt)}`;

  Results.renderFullReport(host, record);

  const graphCanvas = document.getElementById('saved-feasible-graph');

  function redrawGraph() {
    if (graphCanvas && window.SimplexGraph) {
      window.SimplexGraph.draw(
        graphCanvas,
        record.model,
        record.result,
        document.getElementById('saved-graph-note'),
        document.getElementById('saved-graph-legend')
      );
    }
  }

  redrawGraph();

  document.getElementById('download-word').addEventListener('click', () => {
    window.SimplexExport.downloadWord(record);
  });

  document.getElementById('download-text').addEventListener('click', () => {
    window.SimplexExport.downloadText(record);
  });

  document.getElementById('delete-record').addEventListener('click', () => {
    if (!window.confirm(
      'Delete this saved problem and its solution? This cannot be undone.'
    )) {
      return;
    }

    const deleted = App.deleteRecord(record.id);

    feedback.hidden = false;
    feedback.classList.toggle(
      'success',
      deleted.ok && deleted.deleted
    );
    feedback.textContent = deleted.ok
      ? 'Saved problem deleted.'
      : deleted.message;

    if (deleted.ok && deleted.deleted) {
      window.setTimeout(() => {
        window.location.href = 'history.html';
      }, 450);
    }
  });

  document.addEventListener('simplex:themechange', redrawGraph);
  window.addEventListener('resize', redrawGraph);
})();
