/* ==========================================================
   RESULTS.JS - STEP-BY-STEP SIMPLEX TABLEAU RENDERER

   Presentation:
   1. Initial tableau
   2. Constraint rows first (S1, S2, S3...)
   3. Objective row (Z) at the bottom
   4. Entering column and ratio calculations
   5. Pivot selection explanation
   6. Individual Gauss-Jordan calculations
   7. Updated tableau after elimination

   Uses the existing SimplexSolver trace structure.
   All displayed values are fractions.
   ========================================================== */

(function () {
    "use strict";

    const EPSILON = 1e-9;
    const MAX_DENOMINATOR = 10000;

    // --------------------------------------------------
    // General helpers
    // --------------------------------------------------

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    function asArray(value) {
        return Array.isArray(value) ? value : [];
    }

    function numberValue(value) {
        if (value === null || value === undefined || value === "") {
            return NaN;
        }

        const number = Number(value);

        return Number.isFinite(number) ? number : NaN;
    }

    function gcd(a, b) {
        a = Math.abs(Math.round(a));
        b = Math.abs(Math.round(b));

        while (b !== 0) {
            const remainder = a % b;
            a = b;
            b = remainder;
        }

        return a || 1;
    }

    function setContent(element, html) {
        if (element) {
            element.innerHTML = html;
        }
    }

    function getVariableCount(model) {
        return Array.isArray(model?.objective)
            ? model.objective.length
            : 0;
    }

    function variableLabel(index, totalVariables) {
        if (totalVariables === 2) {
            return index === 0 ? "x" : "y";
        }

        return `x${index + 1}`;
    }

    function displayColumnName(name, totalVariables) {
        const value = String(name ?? "");
        const match = value.match(/^x(\d+)$/i);

        if (match) {
            const index = Number(match[1]) - 1;

            if (index >= 0 && index < totalVariables) {
                return variableLabel(index, totalVariables);
            }
        }

        return value;
    }

    // --------------------------------------------------
    // Fraction formatter
    // --------------------------------------------------

    function formatFraction(value) {
        const number = numberValue(value);

        if (!Number.isFinite(number)) return "—";
        if (Math.abs(number) < EPSILON) return "0";

        const sign = number < 0 ? -1 : 1;
        const target = Math.abs(number);
        const nearestInteger = Math.round(target);

        if (
            Math.abs(target - nearestInteger) <=
            1e-10 * Math.max(1, target)
        ) {
            return String(sign * nearestInteger);
        }

        let p0 = 0;
        let q0 = 1;
        let p1 = 1;
        let q1 = 0;
        let x = target;

        for (let iteration = 0; iteration < 64; iteration++) {
            const a = Math.floor(x);
            const p2 = a * p1 + p0;
            const q2 = a * q1 + q0;

            if (q2 > MAX_DENOMINATOR) {
                if (q1 !== 0) {
                    const k = Math.floor(
                        (MAX_DENOMINATOR - q0) / q1
                    );

                    if (k > 0) {
                        const boundP = k * p1 + p0;
                        const boundQ = k * q1 + q0;

                        if (
                            Math.abs(target - boundP / boundQ) <
                            Math.abs(target - p1 / q1)
                        ) {
                            p1 = boundP;
                            q1 = boundQ;
                        }
                    }
                }

                break;
            }

            p0 = p1;
            q0 = q1;
            p1 = p2;
            q1 = q2;

            const remainder = x - a;

            if (remainder < 1e-12) break;

            x = 1 / remainder;
        }

        if (!q1) return String(number);

        let numerator = Math.round(p1) * sign;
        let denominator = Math.round(q1);

        const divisor = gcd(numerator, denominator);

        numerator /= divisor;
        denominator /= divisor;

        return denominator === 1
            ? String(numerator)
            : `${numerator}/${denominator}`;
    }

    // --------------------------------------------------
    // Solution summary
    // --------------------------------------------------

    function renderSummary(container, record) {
        if (!container) return;

        const model = record?.model || {};
        const result = record?.result || {};
        const totalVariables = getVariableCount(model);
        const status = result.status || "unknown";

        const titles = {
            optimal: "Optimal Solution Found",
            infeasible: "No Feasible Solution",
            unbounded: "Unbounded Solution",
            iteration_limit: "Iteration Limit Reached",
            numerical_issue: "Numerical Issue",
            invalid_input: "Invalid Model"
        };

        let statusClass = "result-status-neutral";

        if (status === "optimal") {
            statusClass = "result-status-optimal";
        } else if (
            ["infeasible", "numerical_issue", "invalid_input"].includes(status)
        ) {
            statusClass = "result-status-error";
        } else if (
            ["unbounded", "iteration_limit"].includes(status)
        ) {
            statusClass = "result-status-warning";
        }

        const variables = asArray(result.variables);

        const variableHTML = variables.length
            ? variables.map((item, index) => `
                <div class="solution-variable">
                    <span class="solution-variable-name">
                        ${escapeHTML(variableLabel(index, totalVariables))}
                    </span>

                    <strong class="solution-variable-value">
                        ${formatFraction(item?.value)}
                    </strong>
                </div>
            `).join("")
            : `<p class="results-muted">No decision-variable values are available.</p>`;

        const objective = status === "optimal"
            ? formatFraction(result.objectiveValue)
            : "Not available";

        setContent(container, `
            <div class="simplex-results-summary">
                <div class="results-status ${statusClass}">
                    <div>
                        <span class="results-eyebrow">Solver Status</span>
                        <h2>${escapeHTML(titles[status] || "Solver Results")}</h2>
                        <p>${escapeHTML(result.statusMessage || "")}</p>
                    </div>
                </div>

                <div class="results-summary-grid">
                    <article class="results-summary-card">
                        <span class="results-eyebrow">Optimal Objective Value</span>
                        <strong class="objective-value">${escapeHTML(objective)}</strong>
                    </article>

                    <article class="results-summary-card">
                        <span class="results-eyebrow">Total Iterations</span>
                        <strong class="results-big-number">${Number(result.iterations) || 0}</strong>
                    </article>
                </div>

                <section class="solution-values-section">
                    <h3>Optimal Decision Variable Values</h3>
                    <div class="solution-values-grid">${variableHTML}</div>
                </section>
            </div>
        `);
    }

    // --------------------------------------------------
    // Constraint activity report
    // --------------------------------------------------

    function renderConstraintReport(container, record) {
        if (!container) return;

        const reports = asArray(record?.result?.constraintsReport);

        if (!reports.length) {
            setContent(container, `
                <p class="results-muted">
                    Constraint activity is unavailable for this result.
                </p>
            `);
            return;
        }

        const rows = reports.map((item, index) => {
            const relation =
                item.relation === "<=" ? "≤" :
                item.relation === ">=" ? "≥" : "=";

            const slack =
                item.slack === null || item.slack === undefined
                    ? "—"
                    : formatFraction(item.slack);

            return `
                <tr>
                    <td>${escapeHTML(item.name || `Constraint ${index + 1}`)}</td>
                    <td>${formatFraction(item.activity)}</td>
                    <td>${relation}</td>
                    <td>${formatFraction(item.rhs)}</td>
                    <td>${slack}</td>
                    <td>
                        <span class="${item.satisfied ? "constraint-satisfied" : "constraint-violated"}">
                            ${item.satisfied ? "Satisfied" : "Not satisfied"}
                        </span>
                    </td>
                </tr>
            `;
        }).join("");

        setContent(container, `
            <div class="tableau-scroll-wrapper">
                <table class="constraint-report-table">
                    <thead>
                        <tr>
                            <th>Constraint</th>
                            <th>Activity</th>
                            <th>Relation</th>
                            <th>RHS</th>
                            <th>Slack / Surplus</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `);
    }

    // --------------------------------------------------
    // Tableau helpers
    // --------------------------------------------------

    function getColumns(step, totalVariables) {
        const matrix = asArray(step.matrix);
        const width = matrix.length ? matrix[0].length : 0;
        const variableColumnCount = Math.max(0, width - 1);
        const sourceNames = asArray(step.columnNames);
        const columns = [];

        for (let index = 0; index < variableColumnCount; index++) {
            const original = sourceNames[index] || (
                index < totalVariables
                    ? `x${index + 1}`
                    : `Column ${index + 1}`
            );

            columns.push(displayColumnName(original, totalVariables));
        }

        columns.push("RHS");

        return columns;
    }

    function buildRatioLookup(ratioTests) {
        const lookup = new Map();

        asArray(ratioTests).forEach(test => {
            if (Number.isInteger(test.rowIndex)) {
                lookup.set(test.rowIndex, test);
            }
        });

        return lookup;
    }

    // --------------------------------------------------
    // Render one complete tableau
    //
    // IMPORTANT DISPLAY ORDER:
    // Constraint rows first (S1, S2, S3...)
    // Objective row (Z) last.
    //
    // This only changes the visual order.
    // It does not change the solver's matrix or calculations.
    // --------------------------------------------------

    function renderTableau(
        title,
        subtitle,
        state,
        totalVariables,
        pivot = null
    ) {
        const matrix = asArray(state?.matrix);

        const objectiveRow = Array.isArray(state?.objectiveRow)
            ? state.objectiveRow
            : null;

        if (!matrix.length) return "";

        const columns = getColumns(state, totalVariables);
        const basisNames = asArray(state.basisNames);

        const enteringColumn = Number.isInteger(pivot?.columnIndex)
            ? pivot.columnIndex
            : -1;

        const leavingRow = Number.isInteger(pivot?.rowIndex)
            ? pivot.rowIndex
            : -1;

        const ratioLookup = buildRatioLookup(pivot?.ratioTests);
        const showRatio = Boolean(pivot);

        // Column headings.
        const headings = columns.map((name, index) => `
            <th class="${index === enteringColumn ? "pivot-column-heading" : ""}">
                ${escapeHTML(name)}
                ${index === enteringColumn
                    ? '<span class="entering-arrow">↓</span>'
                    : ""}
            </th>
        `).join("");

        // Constraint rows first.
        const body = matrix.map((row, rowIndex) => {
            const isLeaving = rowIndex === leavingRow;

            const basis = displayColumnName(
                basisNames[rowIndex] || `R${rowIndex + 1}`,
                totalVariables
            );

            const ratio = ratioLookup.get(rowIndex);

            const cells = row.map((value, columnIndex) => {
                const classes = [];

                if (isLeaving) {
                    classes.push("pivot-row-cell");
                }

                if (columnIndex === enteringColumn) {
                    classes.push("pivot-column-cell");
                }

                if (isLeaving && columnIndex === enteringColumn) {
                    classes.push("pivot-cell");
                }

                return `
                    <td class="${classes.join(" ")}">
                        ${formatFraction(value)}
                    </td>
                `;
            }).join("");

            const ratioText = !showRatio
                ? ""
                : ratio && ratio.eligible && ratio.ratio !== null
                    ? formatFraction(ratio.ratio)
                    : "—";

            const ratioCell = showRatio
                ? `
                    <td class="ratio-cell ${ratio?.selected ? "ratio-selected-cell" : ""}">
                        ${escapeHTML(ratioText)}
                        ${ratio?.selected ? "<strong>← Min</strong>" : ""}
                    </td>
                `
                : "";

            return `
                <tr class="${isLeaving ? "pivot-row" : ""}">
                    <th class="tableau-row-number">R${rowIndex + 1}</th>

                    <th class="tableau-row-heading ${isLeaving ? "pivot-row-heading" : ""}">
                        ${escapeHTML(basis)}
                    </th>

                    ${cells}
                    ${ratioCell}
                </tr>
            `;
        }).join("");

        // Objective row is deliberately placed AFTER the constraint rows.
        const objectiveCells = objectiveRow
            ? objectiveRow.map((value, index) => `
                <td class="${index === enteringColumn ? "pivot-column-cell" : ""}">
                    ${formatFraction(value)}
                </td>
            `).join("")
            : "";

        const objectiveHTML = objectiveRow
            ? `
                <tr class="objective-tableau-row">
                    <th class="tableau-row-number">R${matrix.length + 1}</th>
                    <th class="tableau-row-heading">Z</th>
                    ${objectiveCells}
                    ${showRatio ? '<td class="ratio-cell">—</td>' : ""}
                </tr>
            `
            : "";

        return `
            <section class="atoz-tableau-block">
                <div class="atoz-tableau-heading">
                    <div>
                        <h3>${escapeHTML(title)}</h3>
                        ${subtitle
                            ? `<p class="results-muted">${escapeHTML(subtitle)}</p>`
                            : ""}
                    </div>
                </div>

                <div class="tableau-scroll-wrapper">
                    <table class="simplex-tableau atoz-tableau">
                        <thead>
                            <tr>
                                <th class="tableau-corner">Row</th>
                                <th class="tableau-corner">Basis</th>
                                ${headings}
                                ${showRatio ? `
                                    <th class="ratio-heading">
                                        Ratio
                                        ${pivot?.enteringName
                                            ? `(RHS / ${escapeHTML(displayColumnName(pivot.enteringName, totalVariables))})`
                                            : ""}
                                    </th>
                                ` : ""}
                            </tr>
                        </thead>

                        <tbody>
                            ${body}
                            ${objectiveHTML}
                        </tbody>
                    </table>
                </div>

                ${showRatio ? `
                    <div class="pivot-highlight-legend">
                        <span><i class="legend-column"></i> Entering column</span>
                        <span><i class="legend-row"></i> Leaving row</span>
                        <span><i class="legend-pivot"></i> Pivot element</span>
                    </div>
                ` : ""}
            </section>
        `;
    }

    // --------------------------------------------------
    // Before and after tableau data
    // --------------------------------------------------

    function createBeforeState(step) {
        const pivot = step.pivot || {};
        const before = pivot.before || {};

        if (!Array.isArray(before.matrix)) return null;

        return {
            phase: step.phase,
            matrix: before.matrix,
            objectiveRow: before.objectiveRow,
            basisNames: before.basisNames,
            columnNames: step.columnNames,
            columnTypes: step.columnTypes
        };
    }

    function createAfterState(step) {
        return {
            phase: step.phase,
            matrix: step.matrix,
            objectiveRow: step.objectiveRow,
            basisNames: step.basisNames,
            columnNames: step.columnNames,
            columnTypes: step.columnTypes
        };
    }

    // --------------------------------------------------
    // Pivot decision
    // --------------------------------------------------

    function renderPivotDecision(step, totalVariables) {
        const pivot = step.pivot || {};

        if (
            !Number.isInteger(pivot.rowIndex) ||
            !Number.isInteger(pivot.columnIndex)
        ) {
            return "";
        }

        const entering = displayColumnName(
            pivot.enteringName || step.entering || "—",
            totalVariables
        );

        const leaving = displayColumnName(
            pivot.leavingName || step.leaving || "—",
            totalVariables
        );

        return `
            <section class="pivot-selection-section">
                <h3>Pivot Selection</h3>

                <div class="pivot-description">
                    <span>
                        <strong>Entering variable:</strong>
                        ${escapeHTML(entering)}
                    </span>

                    <span>
                        <strong>Leaving variable:</strong>
                        ${escapeHTML(leaving)}
                    </span>

                    <span>
                        <strong>Pivot element:</strong>
                        ${formatFraction(pivot.pivotValueBefore)}
                    </span>
                </div>

                <p class="pivot-decision-text">
                    The solver selected <strong>${escapeHTML(entering)}</strong>
                    as the entering variable. The minimum eligible ratio is
                    <strong>${formatFraction(pivot.selectedRatio)}</strong>,
                    so <strong>${escapeHTML(leaving)}</strong> leaves the basis.
                    The pivot element is
                    <strong>${formatFraction(pivot.pivotValueBefore)}</strong>.
                </p>
            </section>
        `;
    }

    // --------------------------------------------------
    // Minimum ratio test
    // --------------------------------------------------

    function renderRatioDetails(pivot, totalVariables) {
        const tests = asArray(pivot.ratioTests);

        if (!tests.length) return "";

        const rows = tests.map(test => {
            // Constraint rows are numbered R1, R2, R3...
            const rowName = Number.isInteger(test.rowIndex)
                ? `R${test.rowIndex + 1}`
                : "—";

            const basis = displayColumnName(
                test.basisName || "—",
                totalVariables
            );

            const ratio =
                test.ratio === null || test.ratio === undefined
                    ? "—"
                    : formatFraction(test.ratio);

            const selected = Boolean(test.selected);

            const status = selected
                ? "Leaving row"
                : test.eligible
                    ? "Eligible"
                    : "Not eligible";

            return `
                <tr class="${selected ? "ratio-selected" : ""}">
                    <td>${rowName}</td>
                    <td>${escapeHTML(basis)}</td>
                    <td>${formatFraction(test.rhs)}</td>
                    <td>${formatFraction(test.coefficient)}</td>
                    <td>${ratio}</td>
                    <td>${status}</td>
                </tr>
            `;
        }).join("");

        return `
            <section class="ratio-test-section">
                <h4>Minimum Ratio Test</h4>

                <p class="results-muted">
                    Divide each eligible row's RHS by its positive
                    entering-column coefficient. The smallest
                    non-negative ratio identifies the leaving row.
                </p>

                <div class="tableau-scroll-wrapper">
                    <table class="ratio-test-table">
                        <thead>
                            <tr>
                                <th>Row</th>
                                <th>Basic Variable</th>
                                <th>RHS</th>
                                <th>Entering Coefficient</th>
                                <th>Ratio</th>
                                <th>Decision</th>
                            </tr>
                        </thead>

                        <tbody>${rows}</tbody>
                    </table>
                </div>
            </section>
        `;
    }

    // --------------------------------------------------
    // Detailed row operation tables
    // --------------------------------------------------

    function renderVectorTable(title, formula, columns, vectorRows) {
        const header = columns.map(name => `
            <th>${escapeHTML(name)}</th>
        `).join("");

        const body = vectorRows.map(row => `
            <tr class="${row.className || ""}">
                <th class="row-operation-label">
                    ${escapeHTML(row.label)}
                </th>

                ${row.values.map(value => `
                    <td>${formatFraction(value)}</td>
                `).join("")}
            </tr>
        `).join("");

        return `
            <article class="row-op-card">
                <div class="row-op-card-header">
                    <strong>${escapeHTML(title)}</strong>

                    <code class="row-op-formula">
                        ${escapeHTML(formula)}
                    </code>
                </div>

                <div class="tableau-scroll-wrapper">
                    <table class="simplex-tableau row-operation-table">
                        <thead>
                            <tr>
                                <th>Row</th>
                                ${header}
                            </tr>
                        </thead>

                        <tbody>${body}</tbody>
                    </table>
                </div>
            </article>
        `;
    }

    // --------------------------------------------------
    // Gauss-Jordan elimination
    // --------------------------------------------------

    function renderPivotOperations(step, totalVariables) {
        const pivot = step.pivot || {};
        const before = pivot.before || {};

        const beforeMatrix = asArray(before.matrix);
        const afterMatrix = asArray(step.matrix);

        const beforeObjective = before.objectiveRow;
        const afterObjective = step.objectiveRow;

        const pivotRowIndex = pivot.rowIndex;
        const pivotColumnIndex = pivot.columnIndex;

        if (
            !beforeMatrix.length ||
            !afterMatrix.length ||
            !Number.isInteger(pivotRowIndex) ||
            !Number.isInteger(pivotColumnIndex) ||
            !beforeMatrix[pivotRowIndex] ||
            !afterMatrix[pivotRowIndex]
        ) {
            return "";
        }

        const pivotValue = numberValue(pivot.pivotValueBefore);

        if (
            !Number.isFinite(pivotValue) ||
            Math.abs(pivotValue) < EPSILON
        ) {
            return "";
        }

        const columns = getColumns(step, totalVariables);

        // Constraint row indices are zero-based in the trace,
        // but displayed as R1, R2, R3...
        const pivotRowName = `R${pivotRowIndex + 1}`;

        const oldPivotRow = beforeMatrix[pivotRowIndex];
        const newPivotRow = afterMatrix[pivotRowIndex];

        let html = `
            <section class="pivot-operations">
                <h3>Gauss-Jordan Pivot Elimination</h3>

                <p class="results-muted">
                    First divide the old pivot row by the pivot element.
                    Then use the normalized pivot row to eliminate the
                    other entries in the entering column.
                </p>
            </section>
        `;

        // STEP 1: Normalize pivot row.
        html += renderVectorTable(
            "Step 1 — Normalize the pivot row",
            `${pivotRowName}(new) = ${pivotRowName}(old) ÷ ${formatFraction(pivotValue)}`,
            columns,
            [
                {
                    label: `${pivotRowName} (old)`,
                    values: oldPivotRow
                },
                {
                    label: `${pivotRowName} (new)`,
                    values: newPivotRow,
                    className: "operation-result-row"
                }
            ]
        );

        // STEP 2: Update every other constraint row.
        beforeMatrix.forEach((oldRow, rowIndex) => {
            if (
                rowIndex === pivotRowIndex ||
                !afterMatrix[rowIndex]
            ) {
                return;
            }

            const factor = numberValue(
                oldRow[pivotColumnIndex]
            );

            if (
                !Number.isFinite(factor) ||
                Math.abs(factor) < EPSILON
            ) {
                return;
            }

            const scaledPivotRow = newPivotRow.map(
                value => factor * Number(value)
            );

            const calculatedRow = oldRow.map(
                (value, index) =>
                    Number(value) - scaledPivotRow[index]
            );

            const resultRow = afterMatrix[rowIndex];
            const rowName = `R${rowIndex + 1}`;

            html += renderVectorTable(
                `Step 2 — Update ${rowName}`,
                `${rowName}(new) = ${rowName}(old) − (${formatFraction(factor)}) × ${pivotRowName}(new)`,
                columns,
                [
                    {
                        label: `${rowName} (old)`,
                        values: oldRow
                    },
                    {
                        label: `${pivotRowName} (new)`,
                        values: newPivotRow
                    },
                    {
                        label: `${formatFraction(factor)} × ${pivotRowName}`,
                        values: scaledPivotRow
                    },
                    {
                        label: `${rowName} (new)`,
                        values: resultRow || calculatedRow,
                        className: "operation-result-row"
                    }
                ]
            );
        });

        // STEP 3: Update objective row.
        if (
            Array.isArray(beforeObjective) &&
            Array.isArray(afterObjective)
        ) {
            const factor = numberValue(
                beforeObjective[pivotColumnIndex]
            );

            if (
                Number.isFinite(factor) &&
                Math.abs(factor) >= EPSILON
            ) {
                const scaledPivotRow = newPivotRow.map(
                    value => factor * Number(value)
                );

                html += renderVectorTable(
                    "Step 3 — Update the objective row",
                    `Z(new) = Z(old) − (${formatFraction(factor)}) × ${pivotRowName}(new)`,
                    columns,
                    [
                        {
                            label: "Z (old)",
                            values: beforeObjective
                        },
                        {
                            label: `${pivotRowName} (new)`,
                            values: newPivotRow
                        },
                        {
                            label: `${formatFraction(factor)} × ${pivotRowName}`,
                            values: scaledPivotRow
                        },
                        {
                            label: "Z (new)",
                            values: afterObjective,
                            className: "operation-result-row"
                        }
                    ]
                );
            }
        }

        return html;
    }

    // --------------------------------------------------
    // Full pivot iteration
    // --------------------------------------------------

    function renderPivotIteration(step, tableauNumber, totalVariables) {
        const pivot = step.pivot || {};

        const beforeState = {
            matrix: pivot.before?.matrix,
            objectiveRow: pivot.before?.objectiveRow,
            basisNames: pivot.before?.basisNames,
            columnNames: step.columnNames,
            columnTypes: step.columnTypes
        };

        const afterState = {
            matrix: step.matrix,
            objectiveRow: step.objectiveRow,
            basisNames: step.basisNames,
            columnNames: step.columnNames,
            columnTypes: step.columnTypes
        };

        const phaseTitle = step.phase || "Simplex Method";

        const entering = displayColumnName(
            pivot.enteringName || step.entering || "—",
            totalVariables
        );

        const leaving = displayColumnName(
            pivot.leavingName || step.leaving || "—",
            totalVariables
        );

        return `
            <article class="trace-step atoz-pivot-iteration">

                <div class="trace-step-content">

                    <div class="results-section-heading">
                        <div>
                            <h3>Pivot Iteration ${tableauNumber}</h3>
                            <p class="results-muted">
                                ${escapeHTML(phaseTitle)}
                            </p>
                        </div>

                        <span class="iteration-count">
                            Entering: ${escapeHTML(entering)}
                            · Leaving: ${escapeHTML(leaving)}
                        </span>
                    </div>

                    <!-- BEFORE PIVOT TABLEAU -->
                    ${renderTableau(
                        `Tableau-${tableauNumber} — Before Pivot`,
                        "Identify the entering column and select the leaving row using the minimum-ratio test.",
                        beforeState,
                        totalVariables,
                        pivot
                    )}

                    <!-- PIVOT SELECTION -->
                    ${renderPivotDecision(step, totalVariables)}

                    <!-- RATIO TEST -->
                    ${renderRatioDetails(pivot, totalVariables)}

                    <!-- INDIVIDUAL ROW OPERATIONS -->
                    ${renderPivotOperations(step, totalVariables)}

                    <!-- AFTER PIVOT TABLEAU -->
                    ${renderTableau(
                        `Tableau-${tableauNumber + 1} — After Pivot`,
                        "Updated tableau after all Gauss-Jordan row operations have been completed.",
                        afterState,
                        totalVariables,
                        null
                    )}

                </div>
            </article>
        `;
    }

    // --------------------------------------------------
    // Complete trace renderer
    // --------------------------------------------------

    function renderTrace(
        container,
        trace,
        traceTruncated = false,
        model = null
    ) {
        if (!container) return;

        const steps = asArray(trace);
        const totalVariables = getVariableCount(model);

        if (!steps.length) {
            setContent(container, `
                <p class="results-muted">
                    No simplex tableaus were recorded.
                    Check whether the solver returned an iteration trace.
                </p>
            `);
            return;
        }

        let tableauNumber = 0;

        let html = `
            <section class="results-trace-section">

                <div class="results-section-heading">
                    <div>
                        <h3>Simplex Method — Step-by-Step Solution</h3>

                        <p class="results-muted">
                            Each pivot is shown in order:
                            tableau, entering and leaving variables,
                            ratio test, row calculations, and updated tableau.
                        </p>
                    </div>

                    <span class="iteration-count">
                        ${steps.length} trace records
                    </span>
                </div>
        `;

        steps.forEach(step => {
            step = step || {};

            const pivot = step.pivot || {};

            const hasPivot =
                Number.isInteger(pivot.rowIndex) &&
                Number.isInteger(pivot.columnIndex);

            if (!hasPivot) {
                const phase = step.phase || "Simplex Method";

                const title = tableauNumber === 0
                    ? "Tableau-0 — Initial Tableau"
                    : `Initial Tableau — ${phase}`;

                const state = {
                    matrix: step.matrix,
                    objectiveRow: step.objectiveRow,
                    basisNames: step.basisNames,
                    columnNames: step.columnNames,
                    columnTypes: step.columnTypes
                };

                html += `
                    <article class="trace-step atoz-initial-tableau">

                        <div class="trace-step-content">

                            <div class="results-section-heading">
                                <div>
                                    <h3>${escapeHTML(title)}</h3>
                                    <p class="results-muted">
                                        ${escapeHTML(phase)}
                                    </p>
                                </div>
                            </div>

                            ${renderTableau(
                                title,
                                "Starting basis before the next pivot is selected.",
                                state,
                                totalVariables,
                                null
                            )}

                        </div>
                    </article>
                `;

                tableauNumber++;
                return;
            }

            html += renderPivotIteration(
                step,
                tableauNumber,
                totalVariables
            );

            tableauNumber++;
        });

        if (traceTruncated) {
            html += `
                <p class="trace-truncated-message">
                    The solver reached its trace display limit.
                    Some later calculations may not be shown.
                </p>
            `;
        }

        html += `</section>`;

        setContent(container, html);
    }

    // --------------------------------------------------
    // Public API used by solver.js
    // --------------------------------------------------

    window.SimplexResults = {
        renderSummary,
        renderConstraintReport,
        renderTrace,
        renderTableau,
        renderPivotOperations,
        formatNumber: formatFraction,
        formatFraction
    };

    if (window.SimplexApp) {
        window.SimplexApp.Results = window.SimplexResults;
    }

    console.log("SimplexResults loaded successfully.");
})();
