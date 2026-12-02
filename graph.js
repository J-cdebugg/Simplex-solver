/* ==========================================================
   GRAPH.JS
   Four-quadrant Cartesian graph with feasible region,
   constraint lines, vertices, optimal point and fractions.
   ========================================================== */

(function () {
    "use strict";

    const COLORS = [
        "#586bd8",
        "#179b78",
        "#d18a27",
        "#b45bb4",
        "#db626b",
        "#4b91b9",
        "#8a7a45",
        "#64748b",
        "#cf6c3d",
        "#3c9b9b",
        "#9168cb",
        "#9a6d45"
    ];

    const EPSILON = 1e-9;
    const MAX_DENOMINATOR = 10000;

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

    function formatTick(value) {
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
    // CONSTRAINT CONVERSION
    // ==================================================

    function getInequalities(model) {
        const lines = [];

        model.constraints.forEach((constraint, index) => {
            const a = Number(constraint.coefficients[0]);
            const b = Number(constraint.coefficients[1]);
            const rhs = Number(constraint.rhs);

            if (![a, b, rhs].every(Number.isFinite)) return;

            const label = `Constraint ${index + 1}`;

            if (constraint.relation === "<=") {
                lines.push({ a, b, rhs, label });
            } else if (constraint.relation === ">=") {
                lines.push({
                    a: -a,
                    b: -b,
                    rhs: -rhs,
                    label
                });
            } else if (constraint.relation === "=") {
                lines.push({ a, b, rhs, label });

                lines.push({
                    a: -a,
                    b: -b,
                    rhs: -rhs,
                    label
                });
            }
        });

        // Non-negativity restrictions.
        lines.push({
            a: -1,
            b: 0,
            rhs: 0,
            label: "x ≥ 0"
        });

        lines.push({
            a: 0,
            b: -1,
            rhs: 0,
            label: "y ≥ 0"
        });

        return lines;
    }

    function pointSatisfies(point, lines) {
        return lines.every(line => {
            const lhs = line.a * point.x + line.b * point.y;

            const tolerance = 1e-7 * Math.max(
                1,
                Math.abs(lhs),
                Math.abs(line.rhs)
            );

            return lhs <= line.rhs + tolerance;
        });
    }

    // ==================================================
    // INTERSECTION POINTS
    // ==================================================

    function intersectLines(first, second) {
        const determinant =
            first.a * second.b - second.a * first.b;

        const scale = Math.max(
            1,
            Math.abs(first.a * second.b),
            Math.abs(second.a * first.b)
        );

        if (Math.abs(determinant) <= EPSILON * scale) {
            return null;
        }

        const x =
            (first.rhs * second.b - second.rhs * first.b) /
            determinant;

        const y =
            (first.a * second.rhs - second.a * first.rhs) /
            determinant;

        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            return null;
        }

        return { x, y };
    }

    function findVertices(lines) {
        const vertices = [];

        for (let i = 0; i < lines.length; i++) {
            for (let j = i + 1; j < lines.length; j++) {
                const point = intersectLines(lines[i], lines[j]);

                if (!point || !pointSatisfies(point, lines)) {
                    continue;
                }

                const duplicate = vertices.some(existing => {
                    const tolerance = 1e-7 * Math.max(
                        1,
                        Math.abs(point.x),
                        Math.abs(point.y),
                        Math.abs(existing.x),
                        Math.abs(existing.y)
                    );

                    return (
                        Math.abs(existing.x - point.x) <= tolerance &&
                        Math.abs(existing.y - point.y) <= tolerance
                    );
                });

                if (!duplicate) {
                    vertices.push(point);
                }
            }
        }

        if (vertices.length > 2) {
            const center = vertices.reduce(
                (sum, point) => ({
                    x: sum.x + point.x / vertices.length,
                    y: sum.y + point.y / vertices.length
                }),
                { x: 0, y: 0 }
            );

            vertices.sort((a, b) =>
                Math.atan2(a.y - center.y, a.x - center.x) -
                Math.atan2(b.y - center.y, b.x - center.x)
            );
        }

        return vertices;
    }

    // ==================================================
    // FEASIBLE REGION CLIPPING
    // ==================================================

    function clipPolygon(polygon, line) {
        if (!polygon.length) return [];

        const output = [];

        for (let i = 0; i < polygon.length; i++) {
            const current = polygon[i];
            const next = polygon[(i + 1) % polygon.length];

            const currentValue =
                line.a * current.x +
                line.b * current.y -
                line.rhs;

            const nextValue =
                line.a * next.x +
                line.b * next.y -
                line.rhs;

            const tolerance = 1e-8 * Math.max(
                1,
                Math.abs(line.rhs),
                Math.abs(currentValue),
                Math.abs(nextValue)
            );

            const currentInside = currentValue <= tolerance;
            const nextInside = nextValue <= tolerance;

            if (currentInside && nextInside) {
                output.push(next);
            } else if (currentInside && !nextInside) {
                const denominator = currentValue - nextValue;

                if (Math.abs(denominator) > EPSILON) {
                    const t = currentValue / denominator;

                    output.push({
                        x: current.x + t * (next.x - current.x),
                        y: current.y + t * (next.y - current.y)
                    });
                }
            } else if (!currentInside && nextInside) {
                const denominator = currentValue - nextValue;

                if (Math.abs(denominator) > EPSILON) {
                    const t = currentValue / denominator;

                    output.push({
                        x: current.x + t * (next.x - current.x),
                        y: current.y + t * (next.y - current.y)
                    });
                }

                output.push(next);
            }
        }

        return output;
    }

    function clipRegion(lines, xMin, xMax, yMin, yMax) {
        let polygon = [
            { x: xMin, y: yMin },
            { x: xMax, y: yMin },
            { x: xMax, y: yMax },
            { x: xMin, y: yMax }
        ];

        lines.forEach(line => {
            polygon = clipPolygon(polygon, line);
        });

        return polygon;
    }

    // ==================================================
    // LINE SEGMENTS WITHIN GRAPH BOUNDARIES
    // ==================================================

    function lineSegmentInRect(line, xMin, xMax, yMin, yMax) {
        const points = [];

        const tolerance = 1e-7 * Math.max(
            1,
            Math.abs(xMin),
            Math.abs(xMax),
            Math.abs(yMin),
            Math.abs(yMax)
        );

        function add(x, y) {
            if (!Number.isFinite(x) || !Number.isFinite(y)) return;

            if (
                x < xMin - tolerance ||
                x > xMax + tolerance ||
                y < yMin - tolerance ||
                y > yMax + tolerance
            ) {
                return;
            }

            const point = {
                x: Math.max(xMin, Math.min(xMax, x)),
                y: Math.max(yMin, Math.min(yMax, y))
            };

            const duplicate = points.some(existing =>
                Math.abs(existing.x - point.x) <= tolerance &&
                Math.abs(existing.y - point.y) <= tolerance
            );

            if (!duplicate) {
                points.push(point);
            }
        }

        if (Math.abs(line.b) > EPSILON) {
            add(
                xMin,
                (line.rhs - line.a * xMin) / line.b
            );

            add(
                xMax,
                (line.rhs - line.a * xMax) / line.b
            );
        }

        if (Math.abs(line.a) > EPSILON) {
            add(
                (line.rhs - line.b * yMin) / line.a,
                yMin
            );

            add(
                (line.rhs - line.b * yMax) / line.a,
                yMax
            );
        }

        if (points.length < 2) return null;

        let bestPair = [points[0], points[1]];
        let bestDistance = -1;

        for (let i = 0; i < points.length; i++) {
            for (let j = i + 1; j < points.length; j++) {
                const dx = points[i].x - points[j].x;
                const dy = points[i].y - points[j].y;
                const distance = dx * dx + dy * dy;

                if (distance > bestDistance) {
                    bestDistance = distance;
                    bestPair = [points[i], points[j]];
                }
            }
        }

        return bestPair;
    }

    // ==================================================
    // AXIS SCALE
    // ==================================================

    function niceStep(maximum, intervals = 8) {
        const raw = maximum / intervals;

        if (!Number.isFinite(raw) || raw <= 0) {
            return 1;
        }

        const power = Math.pow(
            10,
            Math.floor(Math.log10(raw))
        );

        const fraction = raw / power;

        const nice =
            fraction <= 1 ? 1 :
            fraction <= 2 ? 2 :
            fraction <= 5 ? 5 : 10;

        return nice * power;
    }

    function niceUpperBound(value) {
        const safeValue = Math.max(10, value);
        const step = niceStep(safeValue);

        return Math.ceil(safeValue / step) * step;
    }

    // ==================================================
    // GRID DRAWING
    // ==================================================

    function drawGrid(ctx, dimensions, colors) {
        const {
            margin,
            plotWidth,
            plotHeight,
            sx,
            sy,
            xMin,
            xMax,
            yMin,
            yMax
        } = dimensions;

        const xStep = niceStep(xMax);
        const yStep = niceStep(yMax);

        const minorX = xStep / 5;
        const minorY = yStep / 5;

        const firstTick = (minimum, step) =>
            Math.ceil(minimum / step - 1e-9) * step;

        ctx.save();

        // Minor grid.
        ctx.strokeStyle = colors.minorGrid;
        ctx.lineWidth = 0.7;

        let count = 0;

        for (
            let x = firstTick(xMin, minorX);
            x <= xMax + minorX * 0.001 && count < 500;
            x += minorX, count++
        ) {
            if (
                Math.abs(x / xStep - Math.round(x / xStep)) < 1e-7
            ) {
                continue;
            }

            const px = sx(x);

            ctx.beginPath();
            ctx.moveTo(px, margin.top);
            ctx.lineTo(px, margin.top + plotHeight);
            ctx.stroke();
        }

        count = 0;

        for (
            let y = firstTick(yMin, minorY);
            y <= yMax + minorY * 0.001 && count < 500;
            y += minorY, count++
        ) {
            if (
                Math.abs(y / yStep - Math.round(y / yStep)) < 1e-7
            ) {
                continue;
            }

            const py = sy(y);

            ctx.beginPath();
            ctx.moveTo(margin.left, py);
            ctx.lineTo(margin.left + plotWidth, py);
            ctx.stroke();
        }

        // Major grid.
        ctx.strokeStyle = colors.majorGrid;
        ctx.lineWidth = 1.1;

        ctx.fillStyle = colors.ink;
        ctx.font = "11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";

        count = 0;

        for (
            let x = firstTick(xMin, xStep);
            x <= xMax + xStep * 0.001 && count < 500;
            x += xStep, count++
        ) {
            const px = sx(x);

            ctx.beginPath();
            ctx.moveTo(px, margin.top);
            ctx.lineTo(px, margin.top + plotHeight);
            ctx.stroke();

            ctx.fillText(
                formatTick(x),
                px,
                sy(0) + 9
            );
        }

        ctx.textAlign = "right";
        ctx.textBaseline = "middle";

        count = 0;

        for (
            let y = firstTick(yMin, yStep);
            y <= yMax + yStep * 0.001 && count < 500;
            y += yStep, count++
        ) {
            const py = sy(y);

            ctx.beginPath();
            ctx.moveTo(margin.left, py);
            ctx.lineTo(margin.left + plotWidth, py);
            ctx.stroke();

            if (Math.abs(y) > 1e-10) {
                ctx.fillText(
                    formatTick(y),
                    sx(0) - 9,
                    py
                );
            }
        }

        ctx.restore();
    }

    // ==================================================
    // AXES
    // ==================================================

    function drawAxes(ctx, dimensions, ink) {
        const {
            margin,
            plotWidth,
            plotHeight,
            sx,
            sy
        } = dimensions;

        const originX = sx(0);
        const originY = sy(0);

        ctx.save();

        ctx.strokeStyle = ink;
        ctx.fillStyle = ink;
        ctx.lineWidth = 2.4;

        // Horizontal axis.
        ctx.beginPath();
        ctx.moveTo(margin.left, originY);
        ctx.lineTo(margin.left + plotWidth, originY);
        ctx.stroke();

        // Vertical axis.
        ctx.beginPath();
        ctx.moveTo(originX, margin.top);
        ctx.lineTo(originX, margin.top + plotHeight);
        ctx.stroke();

        // X arrow.
        ctx.beginPath();
        ctx.moveTo(margin.left + plotWidth - 8, originY - 4);
        ctx.lineTo(margin.left + plotWidth, originY);
        ctx.lineTo(margin.left + plotWidth - 8, originY + 4);
        ctx.stroke();

        // Y arrow.
        ctx.beginPath();
        ctx.moveTo(originX - 4, margin.top + 8);
        ctx.lineTo(originX, margin.top);
        ctx.lineTo(originX + 4, margin.top + 8);
        ctx.stroke();

        // Origin.
        ctx.beginPath();
        ctx.arc(originX, originY, 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Axis labels.
        ctx.font = "bold 14px system-ui, sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText("x", margin.left + plotWidth - 4, originY - 8);

        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("y", originX + 9, margin.top + 4);

        ctx.font = "bold 10px system-ui, sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText("0", originX - 7, originY - 7);

        ctx.restore();
    }

    // ==================================================
    // LEGEND
    // ==================================================

    function addLegendItem(host, label, color, extraClass = "") {
        const item = document.createElement("span");
        item.className = "legend-item";

        const swatch = document.createElement("i");
        swatch.className =
            `legend-swatch${extraClass ? ` ${extraClass}` : ""}`;

        if (color) {
            swatch.style.setProperty("--legend-color", color);
        }

        const text = document.createElement("span");
        text.textContent = label;

        item.append(swatch, text);
        host.appendChild(item);
    }

    // ==================================================
    // MAIN DRAW FUNCTION
    // ==================================================

    function draw(canvas, model, result, noteElement, legendElement) {
        if (!canvas) return;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const graphPanel = document.getElementById("graph-panel");
        const tooltip = document.getElementById("graph-tooltip");

        // A graph is available only for exactly two variables.
        if (
            !model ||
            !Array.isArray(model.objective) ||
            model.objective.length !== 2
        ) {
            if (graphPanel) graphPanel.hidden = true;

            if (legendElement) {
                legendElement.replaceChildren();
            }

            if (noteElement) {
                noteElement.textContent =
                    "Graphing is available only for models with exactly two decision variables.";
            }

            if (tooltip) tooltip.hidden = true;

            canvas._simplexGraphMarkers = [];
            return;
        }

        if (graphPanel) graphPanel.hidden = false;

        const rect = canvas.getBoundingClientRect();

        const width = Math.max(
            320,
            rect.width || canvas.clientWidth || 640
        );

        const height = Math.max(
            300,
            rect.height || canvas.clientHeight || 460
        );

        const ratio = Math.max(
            1,
            Math.min(3, window.devicePixelRatio || 1)
        );

        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);

        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, width, height);

        const theme =
            document.documentElement.getAttribute("data-theme") || "light";

        const css = getComputedStyle(document.documentElement);

        const readColor = (name, fallback) =>
            css.getPropertyValue(name).trim() || fallback;

        const colors = {
            ink: readColor(
                "--ink",
                theme === "dark" ? "#edf1fb" : "#17243b"
            ),

            surface: readColor(
                "--surface",
                theme === "dark" ? "#172238" : "#ffffff"
            ),

            plotBackground: readColor(
                "--surface-soft",
                theme === "dark" ? "#111c30" : "#f8fafd"
            ),

            majorGrid: theme === "dark"
                ? "rgba(210,220,245,0.20)"
                : "rgba(45,65,95,0.18)",

            minorGrid: theme === "dark"
                ? "rgba(210,220,245,0.08)"
                : "rgba(45,65,95,0.07)",

            brand: readColor("--brand", "#5265d8"),

            region: theme === "dark"
                ? "rgba(145,160,255,0.22)"
                : "rgba(82,101,216,0.16)",

            optimal: "#159768",

            objective: theme === "dark" ? "#f3cd79" : "#98630c"
        };

        // Find feasible vertices.
        const inequalities = getInequalities(model);
        const vertices = findVertices(inequalities);

        const hasOptimalPoint =
            result &&
            result.status === "optimal" &&
            Array.isArray(result.variables) &&
            result.variables.length === 2 &&
            result.variables.every(item =>
                Number.isFinite(Number(item.value))
            );

        const optimalPoint = hasOptimalPoint
            ? {
                x: Number(result.variables[0].value),
                y: Number(result.variables[1].value)
            }
            : null;

        const maxX = Math.max(
            0,
            ...vertices.map(point => point.x),
            optimalPoint ? optimalPoint.x : 0
        );

        const maxY = Math.max(
            0,
            ...vertices.map(point => point.y),
            optimalPoint ? optimalPoint.y : 0
        );

        // Symmetrical ranges show all four quadrants.
        const xExtent = niceUpperBound(maxX * 1.25 + 1);
        const yExtent = niceUpperBound(maxY * 1.25 + 1);

        const xMin = -xExtent;
        const xMax = xExtent;
        const yMin = -yExtent;
        const yMax = yExtent;

        const margin = {
            left: 65,
            right: 25,
            top: 25,
            bottom: 45
        };

        const plotWidth = width - margin.left - margin.right;
        const plotHeight = height - margin.top - margin.bottom;

        const sx = x =>
            margin.left +
            ((x - xMin) / (xMax - xMin)) * plotWidth;

        const sy = y =>
            margin.top +
            plotHeight -
            ((y - yMin) / (yMax - yMin)) * plotHeight;

        const dimensions = {
            margin,
            plotWidth,
            plotHeight,
            sx,
            sy,
            xMin,
            xMax,
            yMin,
            yMax
        };

        // Background.
        ctx.fillStyle = colors.plotBackground;
        ctx.fillRect(
            margin.left,
            margin.top,
            plotWidth,
            plotHeight
        );

        // Grid.
        drawGrid(ctx, dimensions, colors);

        // Feasible region.
        const region = clipRegion(
            inequalities,
            xMin,
            xMax,
            yMin,
            yMax
        );

        if (region.length >= 3) {
            ctx.save();
            ctx.beginPath();

            region.forEach((point, index) => {
                if (index === 0) {
                    ctx.moveTo(sx(point.x), sy(point.y));
                } else {
                    ctx.lineTo(sx(point.x), sy(point.y));
                }
            });

            ctx.closePath();
            ctx.fillStyle = colors.region;
            ctx.fill();
            ctx.strokeStyle = colors.brand;
            ctx.lineWidth = 1.7;
            ctx.stroke();
            ctx.restore();
        } else if (region.length === 2) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(sx(region[0].x), sy(region[0].y));
            ctx.lineTo(sx(region[1].x), sy(region[1].y));
            ctx.strokeStyle = colors.brand;
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.restore();
        }

        // Constraint lines.
        model.constraints.forEach((constraint, index) => {
            const line = {
                a: Number(constraint.coefficients[0]),
                b: Number(constraint.coefficients[1]),
                rhs: Number(constraint.rhs)
            };

            if (![line.a, line.b, line.rhs].every(Number.isFinite)) {
                return;
            }

            const segment = lineSegmentInRect(
                line,
                xMin,
                xMax,
                yMin,
                yMax
            );

            if (!segment) return;

            ctx.save();
            ctx.beginPath();

            ctx.moveTo(sx(segment[0].x), sy(segment[0].y));
            ctx.lineTo(sx(segment[1].x), sy(segment[1].y));

            ctx.strokeStyle = COLORS[index % COLORS.length];
            ctx.lineWidth = 2.4;

            ctx.setLineDash(
                constraint.relation === "=" ? [7, 4] : []
            );

            ctx.stroke();
            ctx.restore();
        });

        // Objective function contour.
        if (
            optimalPoint &&
            (
                Math.abs(Number(model.objective[0])) > EPSILON ||
                Math.abs(Number(model.objective[1])) > EPSILON
            )
        ) {
            const a = Number(model.objective[0]);
            const b = Number(model.objective[1]);

            const objectiveLevel =
                a * optimalPoint.x +
                b * optimalPoint.y;

            const segment = lineSegmentInRect(
                {
                    a,
                    b,
                    rhs: objectiveLevel
                },
                xMin,
                xMax,
                yMin,
                yMax
            );

            if (segment) {
                ctx.save();
                ctx.beginPath();

                ctx.moveTo(sx(segment[0].x), sy(segment[0].y));
                ctx.lineTo(sx(segment[1].x), sy(segment[1].y));

                ctx.strokeStyle = colors.objective;
                ctx.lineWidth = 2;
                ctx.setLineDash([7, 5]);
                ctx.stroke();

                ctx.restore();
            }
        }

        // Feasible vertices.
        const markers = [];

        vertices.forEach((point, index) => {
            const px = sx(point.x);
            const py = sy(point.y);

            ctx.save();
            ctx.beginPath();
            ctx.arc(px, py, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = colors.brand;
            ctx.fill();
            ctx.strokeStyle = colors.surface;
            ctx.lineWidth = 1.3;
            ctx.stroke();

            if (vertices.length <= 10) {
                ctx.fillStyle = colors.ink;
                ctx.font = "bold 10px system-ui, sans-serif";
                ctx.textAlign = "left";
                ctx.textBaseline = "bottom";
                ctx.fillText(`V${index + 1}`, px + 7, py - 5);
            }

            ctx.restore();

            markers.push({
                px,
                py,
                priority: 1,
                text:
                    `Vertex ${index + 1}: ` +
                    `(x = ${formatTick(point.x)}, y = ${formatTick(point.y)})`
            });
        });

        // Optimal point.
        if (optimalPoint) {
            const px = sx(optimalPoint.x);
            const py = sy(optimalPoint.y);

            ctx.save();
            ctx.beginPath();
            ctx.arc(px, py, 8, 0, Math.PI * 2);
            ctx.fillStyle = colors.optimal;
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.restore();

            markers.push({
                px,
                py,
                priority: 2,
                text:
                    `Optimal solution: ` +
                    `x = ${formatTick(optimalPoint.x)}, ` +
                    `y = ${formatTick(optimalPoint.y)}, ` +
                    `Z = ${formatTick(Number(result.objectiveValue))}`
            });
        }

        // Draw axes last.
        drawAxes(ctx, dimensions, colors.ink);

        // Graph border.
        ctx.save();
        ctx.strokeStyle = colors.majorGrid;
        ctx.lineWidth = 1;

        ctx.strokeRect(
            margin.left,
            margin.top,
            plotWidth,
            plotHeight
        );

        ctx.restore();

        canvas._simplexGraphMarkers = markers;

        // Legend.
        if (legendElement) {
            legendElement.replaceChildren();

            model.constraints.forEach((constraint, index) => {
                addLegendItem(
                    legendElement,
                    `Constraint ${index + 1} (${constraint.relation})`,
                    COLORS[index % COLORS.length]
                );
            });

            if (region.length >= 2) {
                addLegendItem(
                    legendElement,
                    "Feasible region",
                    null,
                    "region"
                );
            }

            if (optimalPoint) {
                addLegendItem(
                    legendElement,
                    "Optimal solution",
                    colors.optimal
                );

                addLegendItem(
                    legendElement,
                    "Objective contour",
                    colors.objective
                );
            }
        }

        // Graph note.
        if (noteElement) {
            if (result && result.status === "infeasible") {
                noteElement.textContent =
                    "The model is infeasible. No point satisfies all constraints simultaneously.";
            } else if (result && result.status === "unbounded") {
                noteElement.textContent =
                    "The objective is unbounded. The feasible region remains restricted to non-negative x and y.";
            } else if (!vertices.length) {
                noteElement.textContent =
                    "No feasible vertex was found. Check the model and solver status.";
            } else {
                noteElement.textContent =
                    "The complete Cartesian plane is shown with positive and negative coordinates. The feasible region is restricted to the first quadrant because x and y must be non-negative.";
            }
        }

        // Tooltip listeners: attach only once.
        if (
            tooltip &&
            !canvas._simplexGraphListenersAttached
        ) {
            canvas.addEventListener("mousemove", event => {
                const bounds = canvas.getBoundingClientRect();

                const mouseX = event.clientX - bounds.left;
                const mouseY = event.clientY - bounds.top;

                const currentMarkers =
                    canvas._simplexGraphMarkers || [];

                let nearest = null;
                let nearestDistance = 15;

                currentMarkers.forEach(marker => {
                    const distance = Math.hypot(
                        marker.px - mouseX,
                        marker.py - mouseY
                    );

                    if (distance < nearestDistance) {
                        nearest = marker;
                        nearestDistance = distance;
                    } else if (
                        distance === nearestDistance &&
                        nearest &&
                        marker.priority > nearest.priority
                    ) {
                        nearest = marker;
                    }
                });

                if (!nearest) {
                    tooltip.hidden = true;
                    return;
                }

                tooltip.textContent = nearest.text;
                tooltip.hidden = false;

                const parentBounds =
                    canvas.parentElement.getBoundingClientRect();

                const maxLeft = Math.max(
                    8,
                    parentBounds.width - 250
                );

                const left =
                    event.clientX - parentBounds.left + 12;

                const top =
                    event.clientY - parentBounds.top - 38;

                tooltip.style.left =
                    `${Math.max(8, Math.min(left, maxLeft))}px`;

                tooltip.style.top =
                    `${Math.max(8, top)}px`;
            });

            canvas.addEventListener("mouseleave", () => {
                tooltip.hidden = true;
            });

            canvas._simplexGraphListenersAttached = true;
        }

        if (tooltip) {
            tooltip.hidden = true;
        }
    }

    // ==================================================
    // PUBLIC API
    // ==================================================

    window.SimplexGraph = { draw };

    console.log("SimplexGraph loaded successfully.");
})();
