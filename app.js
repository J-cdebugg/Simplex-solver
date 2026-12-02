/* ==========================================================
   APP.JS
   Shared application utilities, history storage, theme,
   and fraction-based model descriptions.
   ========================================================== */

(function () {
    "use strict";

    const HISTORY_KEY = "simplexSolverHistoryV1";
    const THEME_KEY = "simplexSolverThemeV1";
    const MAX_HISTORY = 15;
    const MAX_DENOMINATOR = 10000;
    const EPSILON = 1e-9;

    // ==================================================
    // FRACTION FORMATTER
    // ==================================================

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

    function formatFraction(value) {
        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {
            return "—";
        }

        const number = Number(value);

        if (!Number.isFinite(number)) return "—";
        if (Math.abs(number) < EPSILON) return "0";

        const sign = number < 0 ? -1 : 1;
        const target = Math.abs(number);
        const nearest = Math.round(target);

        if (
            Math.abs(target - nearest) <=
            1e-10 * Math.max(1, target)
        ) {
            return String(sign * nearest);
        }

        let p0 = 0;
        let q0 = 1;
        let p1 = 1;
        let q1 = 0;
        let x = target;

        for (let i = 0; i < 64; i++) {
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

    // ==================================================
    // HISTORY STORAGE
    // ==================================================

    function safeReadHistory() {
        try {
            const raw = localStorage.getItem(HISTORY_KEY);

            if (!raw) return [];

            const parsed = JSON.parse(raw);

            if (!Array.isArray(parsed)) return [];

            return parsed.filter(item =>
                item &&
                typeof item.id === "string" &&
                item.model &&
                Array.isArray(item.model.objective) &&
                Array.isArray(item.model.constraints) &&
                item.result &&
                typeof item.result.status === "string"
            );
        } catch (error) {
            console.warn("Unable to read problem history:", error);
            return [];
        }
    }

    function writeHistory(items) {
        try {
            localStorage.setItem(
                HISTORY_KEY,
                JSON.stringify(items.slice(0, MAX_HISTORY))
            );

            return { ok: true };
        } catch (error) {
            console.error("Unable to save problem history:", error);

            return {
                ok: false,
                message:
                    "This browser could not save problem history. Check its storage settings."
            };
        }
    }

    function saveRecord(record) {
        const current = safeReadHistory().filter(
            item => item.id !== record.id
        );

        current.unshift(record);

        return writeHistory(current);
    }

    function getRecord(id) {
        return safeReadHistory().find(
            item => item.id === id
        ) || null;
    }

    function deleteRecord(id) {
        const current = safeReadHistory();

        const next = current.filter(
            item => item.id !== id
        );

        const result = writeHistory(next);

        return {
            ...result,
            deleted: next.length !== current.length
        };
    }

    function deleteAllHistory() {
        try {
            localStorage.removeItem(HISTORY_KEY);
            return { ok: true };
        } catch (error) {
            console.error("Unable to delete history:", error);

            return {
                ok: false,
                message:
                    "The browser did not allow saved history to be deleted."
            };
        }
    }

    // ==================================================
    // ID GENERATION
    // ==================================================

    function createId() {
        if (
            typeof crypto !== "undefined" &&
            typeof crypto.randomUUID === "function"
        ) {
            return crypto.randomUUID();
        }

        return `simplex-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }

    // ==================================================
    // GENERAL HELPERS
    // ==================================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    // Kept under the existing function name for compatibility.
    // Numerical values are displayed as fractions.
    function formatNumber(value) {
        return formatFraction(value);
    }

    function formatDate(value) {
        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Date unavailable";
        }

        return date.toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short"
        });
    }

    // ==================================================
    // VARIABLE NAMES AND EXPRESSIONS
    // ==================================================

    function getVariableLabel(index, totalVariables) {
        if (totalVariables === 2) {
            return index === 0 ? "x" : "y";
        }

        return `x${index + 1}`;
    }

    function formatLinearExpression(coefficients) {
        if (
            !Array.isArray(coefficients) ||
            coefficients.length === 0
        ) {
            return "0";
        }

        const terms = [];

        coefficients.forEach((coefficient, index) => {
            const value = Number(coefficient);

            if (
                !Number.isFinite(value) ||
                Math.abs(value) < EPSILON
            ) {
                return;
            }

            const variable = getVariableLabel(
                index,
                coefficients.length
            );

            const magnitude = formatFraction(Math.abs(value));
            const term = `${magnitude}${variable}`;

            if (terms.length === 0) {
                terms.push(value < 0 ? `−${term}` : term);
            } else {
                terms.push(value < 0 ? `− ${term}` : `+ ${term}`);
            }
        });

        return terms.length ? terms.join(" ") : "0";
    }

    function objectiveText(model) {
        if (!model || !Array.isArray(model.objective)) {
            return "Objective function unavailable";
        }

        return `Maximize Z = ${formatLinearExpression(model.objective)}`;
    }

    function constraintText(constraint) {
        if (
            !constraint ||
            !Array.isArray(constraint.coefficients)
        ) {
            return "Constraint unavailable";
        }

        const relation =
            constraint.relation === "<=" ? "≤" :
            constraint.relation === ">=" ? "≥" :
            "=";

        return (
            `${formatLinearExpression(constraint.coefficients)} ` +
            `${relation} ${formatFraction(constraint.rhs)}`
        );
    }

    // ==================================================
    // THEME
    // ==================================================

    function applyTheme(theme) {
        const normalized = theme === "dark" ? "dark" : "light";

        document.documentElement.setAttribute(
            "data-theme",
            normalized
        );

        try {
            localStorage.setItem(THEME_KEY, normalized);
        } catch (error) {
            // Theme still works for the current page.
        }

        const button = document.getElementById("theme-toggle");

        if (button) {
            button.textContent =
                normalized === "dark" ? "☀️" : "🌙";

            button.setAttribute(
                "aria-label",
                normalized === "dark"
                    ? "Switch to light mode"
                    : "Switch to dark mode"
            );

            button.setAttribute(
                "title",
                normalized === "dark"
                    ? "Switch to light mode"
                    : "Switch to dark mode"
            );
        }
    }

    function initTheme() {
        let savedTheme = null;

        try {
            savedTheme = localStorage.getItem(THEME_KEY);
        } catch (error) {
            // Ignore unavailable browser storage.
        }

        if (
            savedTheme !== "dark" &&
            savedTheme !== "light"
        ) {
            savedTheme =
                window.matchMedia &&
                window.matchMedia("(prefers-color-scheme: dark)").matches
                    ? "dark"
                    : "light";
        }

        applyTheme(savedTheme);

        const button = document.getElementById("theme-toggle");

        if (button) {
            button.addEventListener("click", () => {
                const current =
                    document.documentElement.getAttribute("data-theme");

                applyTheme(
                    current === "dark" ? "light" : "dark"
                );

                document.dispatchEvent(
                    new CustomEvent("simplex:themechange")
                );
            });
        }
    }

    document.addEventListener(
        "DOMContentLoaded",
        initTheme
    );

    // ==================================================
    // PUBLIC APPLICATION API
    // ==================================================

    window.SimplexApp = {
        HISTORY_KEY,
        THEME_KEY,
        MAX_HISTORY,

        safeReadHistory,
        saveRecord,
        getRecord,
        deleteRecord,
        deleteAllHistory,

        createId,

        escapeHTML,
        formatNumber,
        formatFraction,
        formatDate,

        getVariableLabel,
        formatLinearExpression,
        objectiveText,
        constraintText,

        applyTheme
    };
})();
