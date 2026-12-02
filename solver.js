/* ==========================================================
   SOLVER.JS
   Dynamic model form, validation, simplex execution,
   result display, graph, history, and exports.
   ========================================================== */

(function () {
    "use strict";

    const $ = selector => document.querySelector(selector);
    const form = $("#solver-form");

    if (!form) return;

    if (
        !window.SimplexSolver ||
        !window.SimplexResults ||
        !window.SimplexApp ||
        !window.SimplexGraph
    ) {
        console.error(
            "Solver setup error: a required JavaScript file did not load."
        );
        return;
    }

    const App = window.SimplexApp;
    const maxConstraints = 12;

    let variableCount = 2;

    let objectiveDraft = ["", ""];

    let constraintDrafts = [
        {
            coefficients: ["", ""],
            relation: "<=",
            rhs: ""
        },
        {
            coefficients: ["", ""],
            relation: "<=",
            rhs: ""
        }
    ];

    let currentRecord = null;
    let resizeFrame = null;

    // ==================================================
    // HELPERS
    // ==================================================

    function byId(id) {
        return document.getElementById(id);
    }

    function getVariableLabel(index, total = variableCount) {
        if (total === 2) {
            return index === 0 ? "x" : "y";
        }

        return `x${index + 1}`;
    }

    function readRawNumber(input) {
        if (!input || input.value.trim() === "") {
            return NaN;
        }

        const value = Number(input.value);

        return Number.isFinite(value) ? value : NaN;
    }

    function showFeedback(message, type = "") {
        const box = byId("solver-feedback");

        if (!box) return;

        box.hidden = !message;
        box.classList.toggle("success", type === "success");
        box.classList.toggle("error", type === "error");
        box.textContent = message || "";
    }

    function showValidationErrors(errors) {
        const box = byId("solver-feedback");

        box.hidden = false;
        box.classList.remove("success");
        box.classList.add("error");
        box.replaceChildren();

        const intro = document.createElement("strong");
        intro.textContent = "Please correct the following:";

        const list = document.createElement("ul");

        errors.forEach(error => {
            const item = document.createElement("li");
            item.textContent = error;
            list.appendChild(item);
        });

        box.append(intro, list);
    }

    // ==================================================
    // SAVE CURRENT FORM VALUES
    // ==================================================

    function syncDraftFromDOM() {
        const objectiveHost = byId("objective-coefficients");
        const constraintHost = byId("constraint-list");

        if (objectiveHost) {
            const inputs = Array.from(
                objectiveHost.querySelectorAll("input")
            );

            if (inputs.length) {
                objectiveDraft = inputs.map(input => input.value);
            }
        }

        if (constraintHost) {
            const rows = Array.from(
                constraintHost.querySelectorAll(".constraint-item")
            );

            if (rows.length) {
                constraintDrafts = rows.map(row => ({
                    coefficients: Array.from(
                        row.querySelectorAll(
                            ".constraint-coefficients input"
                        )
                    ).map(input => input.value),

                    relation:
                        row.querySelector(".relation-select")?.value || "<=",

                    rhs:
                        row.querySelector(".constraint-rhs")?.value || ""
                }));
            }
        }
    }

    // ==================================================
    // INPUT CREATION
    // ==================================================

    function makeCoefficientInput(
        name,
        label,
        value,
        className = ""
    ) {
        const wrapper = document.createElement("div");

        wrapper.className =
            `coefficient-input${className ? ` ${className}` : ""}`;

        const inputId = `${name}-input`;

        const labelElement = document.createElement("label");
        labelElement.htmlFor = inputId;
        labelElement.textContent = label;

        const input = document.createElement("input");

        input.id = inputId;
        input.name = name;
        input.type = "number";
        input.step = "any";
        input.min = "-1000000000";
        input.max = "1000000000";
        input.required = true;
        input.inputMode = "decimal";
        input.placeholder = "0";

        input.value =
            value === undefined || value === null
                ? ""
                : String(value);

        input.setAttribute("aria-label", label);

        wrapper.append(labelElement, input);

        return wrapper;
    }

    // ==================================================
    // OBJECTIVE INPUTS
    // ==================================================

    function renderObjectiveInputs() {
        const host = byId("objective-coefficients");

        host.replaceChildren();

        for (let index = 0; index < variableCount; index++) {
            const label = getVariableLabel(index);

            host.appendChild(
                makeCoefficientInput(
                    `objective-${label}`,
                    label,
                    objectiveDraft[index],
                    ""
                )
            );
        }
    }

    // ==================================================
    // CONSTRAINT INPUTS
    // ==================================================

    function renderConstraintInputs() {
        const host = byId("constraint-list");

        host.replaceChildren();

        constraintDrafts.forEach((draft, rowIndex) => {
            const card = document.createElement("div");

            card.className = "constraint-item";
            card.dataset.rowIndex = String(rowIndex);

            // Constraint heading.
            const top = document.createElement("div");
            top.className = "constraint-item-top";

            const title = document.createElement("span");
            title.className = "constraint-item-title";
            title.textContent = `CONSTRAINT ${rowIndex + 1}`;

            top.appendChild(title);

            // Remove constraint button.
            if (constraintDrafts.length > 1) {
                const remove = document.createElement("button");

                remove.type = "button";
                remove.className = "constraint-remove";
                remove.dataset.action = "remove-constraint";
                remove.textContent = "Remove";

                remove.setAttribute(
                    "aria-label",
                    `Remove constraint ${rowIndex + 1}`
                );

                top.appendChild(remove);
            }

            // Constraint fields.
            const fields = document.createElement("div");
            fields.className = "constraint-fields";

            const coefficients = document.createElement("div");
            coefficients.className = "constraint-coefficients";

            for (
                let variableIndex = 0;
                variableIndex < variableCount;
                variableIndex++
            ) {
                const label = getVariableLabel(variableIndex);

                coefficients.appendChild(
                    makeCoefficientInput(
                        `constraint-${rowIndex}-${label}`,
                        label,
                        draft.coefficients[variableIndex],
                        ""
                    )
                );
            }

            // Relation dropdown.
            const relationWrap = document.createElement("div");
            relationWrap.className = "constraint-relation-wrap";

            const relationLabel = document.createElement("label");
            relationLabel.textContent = "Relation";

            const relation = document.createElement("select");

            relation.className = "relation-select";

            relation.setAttribute(
                "aria-label",
                `Relation for constraint ${rowIndex + 1}`
            );

            [
                ["<=", "≤"],
                [">=", "≥"],
                ["=", "="]
            ].forEach(([value, label]) => {
                const option = document.createElement("option");

                option.value = value;
                option.textContent = label;

                relation.appendChild(option);
            });

            relation.value = draft.relation || "<=";

            relationWrap.append(relationLabel, relation);

            // Right-hand side input.
            const rhsWrap = document.createElement("div");
            rhsWrap.className = "constraint-rhs-wrap";

            const rhsLabel = document.createElement("label");
            rhsLabel.textContent = "Right-hand side";

            const rhs = document.createElement("input");

            rhs.className = "constraint-rhs";
            rhs.type = "number";
            rhs.step = "any";
            rhs.min = "-1000000000";
            rhs.max = "1000000000";
            rhs.required = true;
            rhs.inputMode = "decimal";
            rhs.placeholder = "RHS";
            rhs.value = draft.rhs;

            rhs.setAttribute(
                "aria-label",
                `Right-hand side for constraint ${rowIndex + 1}`
            );

            rhsWrap.append(rhsLabel, rhs);

            fields.append(
                coefficients,
                relationWrap,
                rhsWrap
            );

            card.append(top, fields);
            host.appendChild(card);
        });

        byId("constraint-count").textContent =
            `${constraintDrafts.length} / ${maxConstraints}`;

        byId("add-constraint").disabled =
            constraintDrafts.length >= maxConstraints;
    }

    function renderForm() {
        renderObjectiveInputs();
        renderConstraintInputs();
    }

    // ==================================================
    // CLEAR OLD RESULTS
    // ==================================================

    function hidePreviousResult() {
        if (!currentRecord) return;

        currentRecord = null;

        byId("results-section").hidden = true;

        byId("solution-summary").replaceChildren();
        byId("constraints-report").replaceChildren();
        byId("tableau-container").replaceChildren();
        byId("graph-legend").replaceChildren();

        const graphPanel = byId("graph-panel");

        if (graphPanel) {
            graphPanel.hidden = false;
        }

        const canvas = byId("feasible-graph");

        if (canvas) {
            const context = canvas.getContext("2d");

            if (context) {
                context.clearRect(
                    0,
                    0,
                    canvas.width,
                    canvas.height
                );
            }
        }

        const tooltip = byId("graph-tooltip");

        if (tooltip) {
            tooltip.hidden = true;
        }

        showFeedback(
            "Your model changed. Solve it again to refresh the results.",
            ""
        );
    }

    // ==================================================
    // COLLECT MODEL
    // ==================================================

    function collectModel() {
        const objectiveInputs = Array.from(
            byId("objective-coefficients").querySelectorAll("input")
        );

        const rows = Array.from(
            byId("constraint-list").querySelectorAll(".constraint-item")
        );

        return {
            // Maximization only.
            objectiveType: "maximize",

            objective: objectiveInputs.map(readRawNumber),

            constraints: rows.map(row => ({
                coefficients: Array.from(
                    row.querySelectorAll(
                        ".constraint-coefficients input"
                    )
                ).map(readRawNumber),

                relation:
                    row.querySelector(".relation-select").value,

                rhs: readRawNumber(
                    row.querySelector(".constraint-rhs")
                )
            }))
        };
    }

    // ==================================================
    // LOAD EXAMPLE
    // ==================================================

    function setExample() {
        byId("objective-type").value = "maximize";
        byId("variable-count").value = "2";

        variableCount = 2;

        objectiveDraft = ["3", "5"];

        constraintDrafts = [
            {
                coefficients: ["2", "3"],
                relation: "<=",
                rhs: "12"
            },
            {
                coefficients: ["4", "1"],
                relation: "<=",
                rhs: "8"
            }
        ];

        renderForm();

        currentRecord = null;
        byId("results-section").hidden = true;

        showFeedback(
            "Example loaded: Maximize Z = 3x + 5y, subject to the two displayed constraints.",
            "success"
        );
    }

    // ==================================================
    // CLEAR FORM
    // ==================================================

    function clearForm() {
        byId("objective-type").value = "maximize";
        byId("variable-count").value = "2";

        variableCount = 2;

        objectiveDraft = ["", ""];

        constraintDrafts = [
            {
                coefficients: ["", ""],
                relation: "<=",
                rhs: ""
            },
            {
                coefficients: ["", ""],
                relation: "<=",
                rhs: ""
            }
        ];

        renderForm();

        currentRecord = null;

        byId("results-section").hidden = true;
        byId("solution-summary").replaceChildren();
        byId("constraints-report").replaceChildren();
        byId("tableau-container").replaceChildren();
        byId("graph-legend").replaceChildren();

        const graphPanel = byId("graph-panel");

        if (graphPanel) {
            graphPanel.hidden = false;
        }

        const canvas = byId("feasible-graph");

        if (canvas) {
            const context = canvas.getContext("2d");

            if (context) {
                context.clearRect(
                    0,
                    0,
                    canvas.width,
                    canvas.height
                );
            }
        }

        showFeedback(
            "The form and current result have been cleared.",
            "success"
        );
    }

    // ==================================================
    // RENDER RESULTS IN HTML ORDER
    // ==================================================

    function renderCurrentResult(record) {
        byId("results-section").hidden = false;

        // 1. Simplex tableaus appear first.
        window.SimplexResults.renderTrace(
            byId("tableau-container"),
            record.result.trace || [],
            Boolean(record.result.traceTruncated),
            record.model
        );

        // 2. Constraint activity appears second.
        window.SimplexResults.renderConstraintReport(
            byId("constraints-report"),
            record
        );

        // 3. Optimal solution appears near the bottom.
        window.SimplexResults.renderSummary(
            byId("solution-summary"),
            record
        );

        // 4. Graph appears last.
        window.SimplexGraph.draw(
            byId("feasible-graph"),
            record.model,
            record.result,
            byId("graph-note"),
            byId("graph-legend")
        );

        byId("results-section").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    // ==================================================
    // SOLVE MODEL
    // ==================================================

    function solveCurrentModel(event) {
        event.preventDefault();

        syncDraftFromDOM();

        const model = collectModel();

        const errors = window.SimplexSolver.validateModel(model);

        if (errors.length) {
            showValidationErrors(errors);
            return;
        }

        const solveButton = byId("solve-button");

        solveButton.disabled = true;
        solveButton.textContent = "Solving…";

        showFeedback("", "");

        try {
            const result = window.SimplexSolver.solve(model, {
                maxIterations: 500
            });

            if (result.status === "invalid_input") {
                showValidationErrors(
                    result.validationErrors || [result.statusMessage]
                );
                return;
            }

            const record = {
                id: App.createId(),
                createdAt: new Date().toISOString(),
                model,
                result
            };

            currentRecord = record;

            try {
                renderCurrentResult(record);
            } catch (renderError) {
                console.error(
                    "Results display error:",
                    renderError
                );

                showFeedback(
                    `The solver processed the model, but the results could not be displayed: ${renderError.message || "Unknown display error"}. Check the browser console.`,
                    "error"
                );

                return;
            }

            const saved = App.saveRecord(record);

            if (saved.ok) {
                showFeedback(
                    "Solution generated and saved to Problem History.",
                    "success"
                );
            } else {
                showFeedback(
                    `The solution is displayed, but it could not be saved to history. ${saved.message || ""}`,
                    ""
                );
            }
        } catch (error) {
            console.error("Simplex solve failed:", error);

            showFeedback(
                `The solver encountered an error: ${error.message || "Unknown error"}. Check the browser console.`,
                "error"
            );
        } finally {
            solveButton.disabled = false;

            solveButton.innerHTML =
                'Solve model <span aria-hidden="true">→</span>';
        }
    }

    // ==================================================
    // VARIABLE COUNT EVENT
    // ==================================================

    byId("variable-count").addEventListener("change", event => {
        syncDraftFromDOM();

        const nextCount = Number(event.target.value);

        if (
            !Number.isInteger(nextCount) ||
            nextCount < 1 ||
            nextCount > 8
        ) {
            return;
        }

        objectiveDraft = Array.from(
            { length: nextCount },
            (_, index) => objectiveDraft[index] ?? ""
        );

        constraintDrafts = constraintDrafts.map(draft => ({
            coefficients: Array.from(
                { length: nextCount },
                (_, index) => draft.coefficients[index] ?? ""
            ),
            relation: draft.relation,
            rhs: draft.rhs
        }));

        variableCount = nextCount;

        renderForm();
        hidePreviousResult();
    });

    // ==================================================
    // ADD CONSTRAINT
    // ==================================================

    byId("add-constraint").addEventListener("click", () => {
        syncDraftFromDOM();

        if (constraintDrafts.length >= maxConstraints) return;

        constraintDrafts.push({
            coefficients: new Array(variableCount).fill(""),
            relation: "<=",
            rhs: ""
        });

        renderConstraintInputs();
        hidePreviousResult();
    });

    // ==================================================
    // REMOVE CONSTRAINT
    // ==================================================

    byId("constraint-list").addEventListener("click", event => {
        const button = event.target.closest(
            '[data-action="remove-constraint"]'
        );

        if (!button) return;

        syncDraftFromDOM();

        const row = button.closest(".constraint-item");
        const index = Number(row.dataset.rowIndex);

        if (constraintDrafts.length <= 1) return;

        constraintDrafts.splice(index, 1);

        renderConstraintInputs();
        hidePreviousResult();
    });

    // ==================================================
    // FORM EVENTS
    // ==================================================

    form.addEventListener("input", event => {
        if (event.target.id === "variable-count") return;

        syncDraftFromDOM();
        hidePreviousResult();

        if (!byId("solver-feedback").classList.contains("success")) {
            showFeedback("", "");
        }
    });

    form.addEventListener("change", event => {
        if (event.target.id === "objective-type") {
            // Keep maximization as the only available objective.
            byId("objective-type").value = "maximize";

            hidePreviousResult();
        }
    });

    form.addEventListener("submit", solveCurrentModel);

    // ==================================================
    // BUTTON EVENTS
    // ==================================================

    byId("load-example").addEventListener("click", setExample);
    byId("clear-form").addEventListener("click", clearForm);

    byId("clear-results").addEventListener("click", () => {
        currentRecord = null;

        byId("results-section").hidden = true;

        showFeedback(
            "The displayed result has been cleared. Your inputs are still here.",
            "success"
        );

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    });

    // ==================================================
    // EXPORT BUTTONS
    // ==================================================

    byId("download-word").addEventListener("click", () => {
        if (
            currentRecord &&
            window.SimplexExport &&
            typeof window.SimplexExport.downloadWord === "function"
        ) {
            window.SimplexExport.downloadWord(currentRecord);
        } else {
            showFeedback(
                "The Word export function is unavailable.",
                "error"
            );
        }
    });

    byId("download-text").addEventListener("click", () => {
        if (
            currentRecord &&
            window.SimplexExport &&
            typeof window.SimplexExport.downloadText === "function"
        ) {
            window.SimplexExport.downloadText(currentRecord);
        } else {
            showFeedback(
                "The text export function is unavailable.",
                "error"
            );
        }
    });

    // ==================================================
    // GRAPH REDRAW
    // ==================================================

    function redrawCurrentGraph() {
        if (
            !currentRecord ||
            byId("results-section").hidden
        ) {
            return;
        }

        window.SimplexGraph.draw(
            byId("feasible-graph"),
            currentRecord.model,
            currentRecord.result,
            byId("graph-note"),
            byId("graph-legend")
        );
    }

    window.addEventListener("resize", () => {
        if (
            !currentRecord ||
            byId("results-section").hidden
        ) {
            return;
        }

        window.cancelAnimationFrame(resizeFrame);

        resizeFrame = window.requestAnimationFrame(
            redrawCurrentGraph
        );
    });

    document.addEventListener(
        "simplex:themechange",
        redrawCurrentGraph
    );

    // ==================================================
    // INITIALIZE
    // ==================================================

    renderForm();

    console.log("Simplex Solver controller loaded successfully.");
})();
