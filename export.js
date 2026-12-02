/* Word-compatible .doc and plain-text solution exports. No external library required. */

(function () {
  'use strict';

  const App = window.SimplexApp;

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;
    link.style.display = 'none';

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function safeFilename(value) {
    return String(value || 'simplex-solution')
      .replace(/[^a-z0-9-_]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'simplex-solution';
  }

  function reportPlainText(record) {
    const model = record.model;
    const result = record.result;
    const lines = [];

    lines.push('SIMPLEX METHOD — SOLUTION REPORT');
    lines.push(`Created: ${App.formatDate(record.createdAt)}`);
    lines.push('');

    lines.push('MODEL');
    lines.push(App.objectiveText(model));

    model.constraints.forEach((constraint, index) => {
      lines.push(`Constraint ${index + 1}: ${App.constraintText(constraint)}`);
    });

    lines.push('Non-negativity: all decision variables >= 0');
    lines.push('');

    lines.push('RESULT');
    lines.push(`Status: ${result.status}`);
    lines.push(`Message: ${result.statusMessage || ''}`);

    lines.push(
      `Objective value: ${
        result.objectiveValue === null || result.objectiveValue === undefined
          ? 'Not established'
          : App.formatNumber(result.objectiveValue, 8)
      }`
    );

    lines.push(`Simplex pivots: ${Number(result.iterations) || 0}`);

    (result.variables || []).forEach(variable => {
      lines.push(`${variable.name} = ${App.formatNumber(variable.value, 8)}`);
    });

    if ((result.constraintsReport || []).length) {
      lines.push('');
      lines.push('CONSTRAINT ACTIVITY');

      result.constraintsReport.forEach(item => {
        const slackText = item.slack === null
          ? 'equality'
          : `slack/surplus ${App.formatNumber(item.slack, 8)}`;

        lines.push(
          `${item.name}: activity ${App.formatNumber(item.activity, 8)} ${item.relation} ${App.formatNumber(item.rhs, 8)}; ${slackText}; ${item.satisfied ? 'satisfied' : 'check'}`
        );
      });
    }

    lines.push('');
    lines.push('SIMPLEX TABLEAUS');

    (result.trace || []).forEach((step, index) => {
      lines.push('');

      lines.push(
        `${step.phase} — ${
          step.iteration === 0
            ? 'Initial tableau'
            : `Pivot ${step.iteration}`
        } (record ${index + 1})`
      );

      if (step.entering) {
        lines.push(`Entering variable: ${step.entering}`);
      }

      if (step.leaving) {
        lines.push(`Leaving variable: ${step.leaving}`);
      }

      if (step.pivotValue !== null && step.pivotValue !== undefined) {
        lines.push(`Pivot element: ${App.formatNumber(step.pivotValue, 8)}`);
      }

      const header = ['Basis', ...(step.columnNames || []), 'RHS'];
      lines.push(header.join('\t'));

      (step.matrix || []).forEach((row, rowIndex) => {
        lines.push([
          step.basisNames[rowIndex] || `Row ${rowIndex + 1}`,
          ...row.map(value => App.formatNumber(value, 8))
        ].join('\t'));
      });

      lines.push([
        'Z',
        ...(step.objectiveRow || []).map(value => App.formatNumber(value, 8))
      ].join('\t'));
    });

    if (result.traceTruncated) {
      lines.push('\nNOTE: Tableau history was shortened to the first 60 recorded steps.');
    }

    lines.push('');
    lines.push('Note: Results use JavaScript floating-point arithmetic with numerical tolerance checks.');

    return lines.join('\n');
  }

  function reportWordHtml(record) {
    const model = record.model;
    const result = record.result;
    const esc = App.escapeHTML;

    const vars = (result.variables || [])
      .map(variable =>
        `<tr><td>${esc(variable.name)}</td><td>${App.formatNumber(variable.value, 8)}</td></tr>`
      )
      .join('');

    const constraints = model.constraints
      .map((constraint, index) =>
        `<tr><td>Constraint ${index + 1}</td><td>${esc(App.constraintText(constraint))}</td></tr>`
      )
      .join('');

    const constraintReport = (result.constraintsReport || [])
      .map(item => `
        <tr>
          <td>${esc(item.name)}</td>
          <td>${App.formatNumber(item.activity, 8)}</td>
          <td>${esc(item.relation)}</td>
          <td>${App.formatNumber(item.rhs, 8)}</td>
          <td>${item.slack === null ? 'Equality' : App.formatNumber(item.slack, 8)}</td>
          <td>${item.satisfied ? 'Satisfied' : 'Check'}</td>
        </tr>
      `)
      .join('');

    const tableaus = (result.trace || [])
      .map((step, index) => {
        const headers = (step.columnNames || [])
          .map(name => `<th>${esc(name)}</th>`)
          .join('');

        const rows = (step.matrix || [])
          .map((row, rowIndex) => `
            <tr>
              <th>${esc(step.basisNames[rowIndex] || `Row ${rowIndex + 1}`)}</th>
              ${row.map(value => `<td>${App.formatNumber(value, 8)}</td>`).join('')}
            </tr>
          `)
          .join('');

        const entering = step.entering
          ? `Entering: ${esc(step.entering)}; `
          : '';

        const leaving = step.leaving
          ? `Leaving: ${esc(step.leaving)}; `
          : '';

        const pivot = step.pivotValue !== null && step.pivotValue !== undefined
          ? `Pivot: ${App.formatNumber(step.pivotValue, 8)}`
          : '';

        return `
          <h3>
            ${esc(step.phase || 'Simplex')} —
            ${step.iteration === 0 ? 'Initial tableau' : `Pivot ${step.iteration}`}
            (step ${index + 1})
          </h3>

          <p>${entering}${leaving}${pivot}</p>

          <table>
            <thead>
              <tr>
                <th>Basis</th>
                ${headers}
                <th>RHS</th>
              </tr>
            </thead>

            <tbody>
              ${rows}

              <tr>
                <th>Z</th>
                ${(step.objectiveRow || [])
                  .map(value => `<td>${App.formatNumber(value, 8)}</td>`)
                  .join('')}
              </tr>
            </tbody>
          </table>
        `;
      })
      .join('');

    return `<!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Simplex Solution Report</title>

        <style>
          body {
            font-family: Arial, sans-serif;
            color: #17243b;
            line-height: 1.45;
          }

          h1 { font-size: 22pt; }

          h2 {
            margin-top: 24px;
            border-bottom: 1px solid #ccd3df;
            padding-bottom: 5px;
          }

          h3 {
            margin-top: 22px;
            font-size: 12pt;
          }

          p, li { font-size: 10pt; }

          table {
            width: 100%;
            border-collapse: collapse;
            margin: 10px 0 18px;
            font-size: 9pt;
          }

          th, td {
            border: 1px solid #cdd5e2;
            padding: 6px;
            text-align: left;
          }

          th { background: #edf0ff; }
          .muted { color: #65728a; }
        </style>
      </head>

      <body>
        <h1>Simplex Method — Solution Report</h1>

        <p class="muted">
          Created: ${esc(App.formatDate(record.createdAt))}
        </p>

        <h2>Model</h2>

        <p><strong>${esc(App.objectiveText(model))}</strong></p>

        <table>
          <thead>
            <tr>
              <th>Constraint</th>
              <th>Expression</th>
            </tr>
          </thead>

          <tbody>${constraints}</tbody>
        </table>

        <p>Non-negativity: all decision variables ≥ 0.</p>

        <h2>Result</h2>

        <p>
          <strong>Status:</strong>
          ${esc(result.status)} — ${esc(result.statusMessage || '')}
        </p>

        <p>
          <strong>Objective value:</strong>
          ${
            result.objectiveValue === null || result.objectiveValue === undefined
              ? 'Not established'
              : App.formatNumber(result.objectiveValue, 8)
          }
        </p>

        <p>
          <strong>Simplex pivots:</strong>
          ${Number(result.iterations) || 0}
        </p>

        <table>
          <thead>
            <tr>
              <th>Variable</th>
              <th>Value</th>
            </tr>
          </thead>

          <tbody>${vars}</tbody>
        </table>

        ${
          constraintReport
            ? `
              <h2>Constraint activity</h2>
              <table>
                <thead>
                  <tr>
                    <th>Constraint</th>
                    <th>Activity</th>
                    <th>Relation</th>
                    <th>RHS</th>
                    <th>Slack / surplus</th>
                    <th>Check</th>
                  </tr>
                </thead>
                <tbody>${constraintReport}</tbody>
              </table>
            `
            : ''
        }

        <h2>Simplex tableaus</h2>

        ${tableaus}

        ${
          result.traceTruncated
            ? '<p>Note: Tableau history was shortened to the first 60 recorded steps.</p>'
            : ''
        }

        <p class="muted">
          Note: Results use JavaScript floating-point arithmetic with numerical tolerance checks.
        </p>
      </body>
      </html>`;
  }

  function downloadWord(record) {
    if (!record) return;

    const name = safeFilename(
      `simplex-${record.model.objectiveType}-solution-${record.id.slice(0, 8)}`
    );

    downloadBlob(
      '\ufeff' + reportWordHtml(record),
      `${name}.doc`,
      'application/msword;charset=utf-8'
    );
  }

  function downloadText(record) {
    if (!record) return;

    const name = safeFilename(
      `simplex-solution-${record.id.slice(0, 8)}`
    );

    downloadBlob(
      '\ufeff' + reportPlainText(record),
      `${name}.txt`,
      'text/plain;charset=utf-8'
    );
  }

  window.SimplexExport = {
    downloadWord,
    downloadText,
    reportPlainText,
    reportWordHtml
  };
})();
