
/*
 * Simplex solver: two-phase primal simplex with Bland's rule.
 * Model convention: maximize/minimize c'x, subject to Ax (<=, >=, =) b and x >= 0.
 * No external libraries are required. Exposes window.SimplexSolver and CommonJS module.exports.
 */
(function (root) {
  'use strict';

  const EPS = 1e-9;
  const MAX_TRACE = 60;
  const DEFAULT_MAX_ITERATIONS = 500;
  const MAX_ABS_INPUT = 1e9;

  function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function clean(value) {
    if (Math.abs(value) < EPS * 0.1) return 0;
    return value;
  }

  function validateModel(model) {
    const errors = [];

    if (!model || typeof model !== 'object') {
      return ['The model is missing or invalid.'];
    }

    const objective = model.objective;
    const constraints = model.constraints;
    const variableCount = Array.isArray(objective) ? objective.length : 0;

    if (!['maximize', 'minimize'].includes(model.objectiveType)) {
      errors.push('Choose either Maximize or Minimize.');
    }

    if (variableCount < 1 || variableCount > 8) {
      errors.push('Use between 1 and 8 decision variables.');
    }

    if (
      !Array.isArray(constraints) ||
      constraints.length < 1 ||
      constraints.length > 12
    ) {
      errors.push('Add between 1 and 12 constraints.');
    }

    if (Array.isArray(objective)) {
      objective.forEach((value, index) => {
        if (!isFiniteNumber(value)) {
          errors.push(
            `Objective coefficient for x${index + 1} must be a finite number.`
          );
        } else if (Math.abs(value) > MAX_ABS_INPUT) {
          errors.push(
            `Objective coefficient for x${index + 1} is too large (maximum absolute value is ${MAX_ABS_INPUT}).`
          );
        }
      });
    }

    if (Array.isArray(constraints) && variableCount > 0) {
      constraints.forEach((constraint, index) => {
        const rowNumber = index + 1;

        if (
          !constraint ||
          !Array.isArray(constraint.coefficients) ||
          constraint.coefficients.length !== variableCount
        ) {
          errors.push(
            `Constraint ${rowNumber} does not have the correct number of coefficients.`
          );
          return;
        }

        constraint.coefficients.forEach((value, coefficientIndex) => {
          if (!isFiniteNumber(value)) {
            errors.push(
              `Constraint ${rowNumber}, coefficient x${coefficientIndex + 1} must be a finite number.`
            );
          } else if (Math.abs(value) > MAX_ABS_INPUT) {
            errors.push(
              `Constraint ${rowNumber}, coefficient x${coefficientIndex + 1} is too large.`
            );
          }
        });

        if (!isFiniteNumber(constraint.rhs)) {
          errors.push(
            `Right-hand side of constraint ${rowNumber} must be a finite number.`
          );
        } else if (Math.abs(constraint.rhs) > MAX_ABS_INPUT) {
          errors.push(
            `Right-hand side of constraint ${rowNumber} is too large.`
          );
        }

        if (!['<=', '>=', '='].includes(constraint.relation)) {
          errors.push(
            `Choose a valid relation for constraint ${rowNumber}.`
          );
        }
      });
    }

    return errors;
  }

  function makeSnapshot(
    phase,
    iteration,
    entering,
    leaving,
    pivotValue,
    matrix,
    objectiveRow,
    basis,
    columns,
    pivotDetails
  ) {
    if (phase.trace.length >= MAX_TRACE) {
      phase.truncated = true;
      return;
    }

    const snapshot = {
      phase: phase.name,
      iteration,
      entering: entering || null,
      leaving: leaving || null,
      pivotValue: isFiniteNumber(pivotValue) ? pivotValue : null,
      objectiveValue: clean(objectiveRow[objectiveRow.length - 1]),
      columnNames: columns.map(column => column.name),
      columnTypes: columns.map(column => column.type),
      basisNames: basis.map(index =>
        columns[index] ? columns[index].name : 'Unknown'
      ),
      matrix: matrix.map(row => row.map(clean)),
      objectiveRow: objectiveRow.map(clean)
    };

    if (pivotDetails) {
      snapshot.pivot = {
        rowIndex: pivotDetails.rowIndex,
        columnIndex: pivotDetails.columnIndex,
        enteringName: pivotDetails.enteringName,
        leavingName: pivotDetails.leavingName,
        pivotValueBefore: clean(pivotDetails.pivotValueBefore),
        enteringReducedCost: clean(pivotDetails.enteringReducedCost),
        selectedRatio: clean(pivotDetails.selectedRatio),
        tieBreakUsed: Boolean(pivotDetails.tieBreakUsed),
        ratioTests: pivotDetails.ratioTests.map(item => ({ ...item })),
        enteringCandidates: (pivotDetails.enteringCandidates || []).map(item => ({
          ...item
        })),
        before: {
          matrix: pivotDetails.before.matrix.map(row => row.map(clean)),
          objectiveRow: pivotDetails.before.objectiveRow.map(clean),
          basisNames: pivotDetails.before.basisNames.slice()
        }
      };
    }

    phase.trace.push(snapshot);
  }

  function pivotTableau(
    matrix,
    objectiveRow,
    basis,
    pivotRowIndex,
    enteringColumn
  ) {
    const pivotRow = matrix[pivotRowIndex];
    const pivotValue = pivotRow[enteringColumn];

    if (!isFiniteNumber(pivotValue) || Math.abs(pivotValue) <= EPS) {
      throw new Error(
        'Numerical pivot error: the selected pivot is zero or too small.'
      );
    }

    for (let j = 0; j < pivotRow.length; j++) {
      pivotRow[j] /= pivotValue;
    }

    pivotRow[enteringColumn] = 1;

    for (let i = 0; i < matrix.length; i++) {
      if (i === pivotRowIndex) continue;

      const factor = matrix[i][enteringColumn];

      if (Math.abs(factor) <= EPS) {
        matrix[i][enteringColumn] = 0;
        continue;
      }

      for (let j = 0; j < matrix[i].length; j++) {
        matrix[i][j] -= factor * pivotRow[j];
      }

      matrix[i][enteringColumn] = 0;
    }

    const objectiveFactor = objectiveRow[enteringColumn];

    if (Math.abs(objectiveFactor) > EPS) {
      for (let j = 0; j < objectiveRow.length; j++) {
        objectiveRow[j] -= objectiveFactor * pivotRow[j];
      }
    }

    objectiveRow[enteringColumn] = 0;
    basis[pivotRowIndex] = enteringColumn;

    matrix.forEach(row =>
      row.forEach((value, index) => {
        row[index] = clean(value);
      })
    );

    objectiveRow.forEach((value, index) => {
      objectiveRow[index] = clean(value);
    });

    return pivotValue;
  }

  function canonicalizeObjective(matrix, objectiveRow, basis) {
    for (let i = 0; i < matrix.length; i++) {
      const basicColumn = basis[i];
      const factor = objectiveRow[basicColumn];

      if (Math.abs(factor) <= EPS) continue;

      for (let j = 0; j < objectiveRow.length; j++) {
        objectiveRow[j] -= factor * matrix[i][j];
      }
    }

    objectiveRow.forEach((value, index) => {
      objectiveRow[index] = clean(value);
    });
  }

  function runSimplex(
    matrix,
    objectiveRow,
    basis,
    columns,
    phase,
    iterationBudget
  ) {
    let iterations = 0;

    while (iterations < iterationBudget) {
      // Bland's rule: select the first eligible negative reduced cost.
      let entering = -1;

      for (let j = 0; j < columns.length; j++) {
        if (phase.allowedColumns && !phase.allowedColumns.has(j)) {
          continue;
        }

        if (objectiveRow[j] < -EPS) {
          entering = j;
          break;
        }
      }

      if (entering === -1) {
        return { status: 'optimal', iterations };
      }

      let leavingRow = -1;
      let bestRatio = Infinity;
      let bestBasicIndex = Infinity;

      const ratioTests = [];

      // Perform the minimum-ratio test.
      for (let i = 0; i < matrix.length; i++) {
        let rhs = matrix[i][columns.length];
        const coefficient = matrix[i][entering];

        const basisName = columns[basis[i]]
          ? columns[basis[i]].name
          : 'Unknown';

        if (rhs < 0 && rhs > -1e-7) {
          rhs = 0;
        }

        if (rhs < -1e-7) {
          ratioTests.push({
            rowIndex: i,
            basisName,
            rhs,
            coefficient,
            ratio: null,
            eligible: false,
            selected: false,
            reason: 'The current basic value is negative beyond the solver tolerance.'
          });

          return {
            status: 'numerical_issue',
            iterations,
            message: 'A negative basic value appeared during pivoting.'
          };
        }

        // Only strictly positive pivot-column coefficients are eligible.
        if (coefficient <= EPS) {
          ratioTests.push({
            rowIndex: i,
            basisName,
            rhs,
            coefficient,
            ratio: null,
            eligible: false,
            selected: false,
            reason: 'Not eligible: the pivot-column coefficient must be strictly positive.'
          });

          continue;
        }

        const ratio = rhs / coefficient;

        ratioTests.push({
          rowIndex: i,
          basisName,
          rhs,
          coefficient,
          ratio,
          eligible: true,
          selected: false,
          reason: 'Eligible: positive pivot-column coefficient and non-negative ratio.'
        });

        // Minimum ratio, with Bland's tie-break rule.
        if (
          ratio < bestRatio - EPS ||
          (
            Math.abs(ratio - bestRatio) <= EPS &&
            basis[i] < bestBasicIndex
          )
        ) {
          bestRatio = ratio;
          bestBasicIndex = basis[i];
          leavingRow = i;
        }
      }

      if (leavingRow === -1) {
        return { status: 'unbounded', iterations };
      }

      const leavingName = columns[basis[leavingRow]]
        ? columns[basis[leavingRow]].name
        : 'Unknown';

      const enteringName = columns[entering]
        ? columns[entering].name
        : 'Unknown';

      const pivotValueBefore = matrix[leavingRow][entering];
      const enteringReducedCost = objectiveRow[entering];

      // Record all eligible entering-variable candidates.
      const enteringCandidates = columns.map((column, columnIndex) => ({
        columnIndex,
        name: column.name,
        reducedCost: objectiveRow[columnIndex],
        eligible:
          (!phase.allowedColumns || phase.allowedColumns.has(columnIndex)) &&
          objectiveRow[columnIndex] < -EPS,
        selected: columnIndex === entering
      }));

      const tiedMinimums = ratioTests.filter(item =>
        item.eligible &&
        Math.abs(item.ratio - bestRatio) <= EPS
      );

      ratioTests.forEach(item => {
        item.selected = item.rowIndex === leavingRow;
      });

      // Save the exact tableau before performing the pivot.
      const before = {
        matrix: matrix.map(row => row.slice()),
        objectiveRow: objectiveRow.slice(),
        basisNames: basis.map(index =>
          columns[index] ? columns[index].name : 'Unknown'
        )
      };

      // Execute the actual pivot operation.
      const pivotValue = pivotTableau(
        matrix,
        objectiveRow,
        basis,
        leavingRow,
        entering
      );

      iterations++;

      // Save the resulting tableau and pivot-selection information.
      makeSnapshot(
        phase,
        iterations,
        enteringName,
        leavingName,
        pivotValue,
        matrix,
        objectiveRow,
        basis,
        columns,
        {
          rowIndex: leavingRow,
          columnIndex: entering,
          enteringName,
          leavingName,
          pivotValueBefore,
          enteringReducedCost,
          selectedRatio: bestRatio,
          tieBreakUsed: tiedMinimums.length > 1,
          ratioTests,
          enteringCandidates,
          before
        }
      );
    }

    return {
      status: 'iteration_limit',
      iterations
    };
  }

  function solve(model, options) {
    const validationErrors = validateModel(model);

    if (validationErrors.length) {
      return {
        status: 'invalid_input',
        statusMessage: validationErrors.join(' '),
        validationErrors,
        trace: [],
        iterations: 0
      };
    }

    const maxIterations = Math.max(
      1,
      Math.min(
        5000,
        Number(options && options.maxIterations) || DEFAULT_MAX_ITERATIONS
      )
    );

    const originalC = model.objective.slice();
    const variableCount = originalC.length;

    const columns = originalC.map((_, index) => ({
      name: `x${index + 1}`,
      type: 'decision'
    }));

    const rawRows = [];
    const rhsValues = [];
    const basis = [];
    const artificialColumns = new Set();
    const normalizedConstraints = [];

    try {
      model.constraints.forEach((constraint, rowIndex) => {
        let coefficients = constraint.coefficients.slice();
        let rhs = constraint.rhs;
        let relation = constraint.relation;

        // Positive row scaling improves numerical stability without changing the feasible set.
        const scale = Math.max(
          ...coefficients.map(Math.abs),
          Math.abs(rhs)
        ) || 1;

        coefficients = coefficients.map(value => value / scale);
        rhs /= scale;

        if (rhs < -EPS) {
          coefficients = coefficients.map(value => -value);
          rhs = -rhs;

          if (relation === '<=') relation = '>=';
          else if (relation === '>=') relation = '<=';
        } else if (Math.abs(rhs) <= EPS) {
          rhs = 0;
        }

        const row = coefficients.slice();

        while (row.length < columns.length) {
          row.push(0);
        }

        function addColumn(name, type, coefficient) {
          rawRows.forEach(existingRow => existingRow.push(0));
          columns.push({ name, type });
          row.push(coefficient);
          return columns.length - 1;
        }

        if (relation === '<=') {
          basis.push(addColumn(`s${rowIndex + 1}`, 'slack', 1));
        } else if (relation === '>=') {
          addColumn(`e${rowIndex + 1}`, 'surplus', -1);

          const artificial = addColumn(
            `a${rowIndex + 1}`,
            'artificial',
            1
          );

          artificialColumns.add(artificial);
          basis.push(artificial);
        } else {
          const artificial = addColumn(
            `a${rowIndex + 1}`,
            'artificial',
            1
          );

          artificialColumns.add(artificial);
          basis.push(artificial);
        }

        rawRows.push(row);
        rhsValues.push(rhs);
        normalizedConstraints.push({ coefficients, rhs, relation });
      });

      const matrix = rawRows.map((row, index) => {
        const padded = row.slice();

        while (padded.length < columns.length) {
          padded.push(0);
        }

        padded.push(rhsValues[index]);
        return padded;
      });

      const trace = [];
      let totalIterations = 0;
      let traceTruncated = false;

      // Phase I: maximize -sum(artificial variables).
      if (artificialColumns.size > 0) {
        const phaseOneCosts = columns.map((_, index) =>
          artificialColumns.has(index) ? -1 : 0
        );

        const phaseOneObjective = phaseOneCosts.map(cost => -cost).concat([0]);

        canonicalizeObjective(matrix, phaseOneObjective, basis);

        const phaseOne = {
          name: 'Phase I — find a feasible starting point',
          trace,
          truncated: false,
          allowedColumns: null
        };

        makeSnapshot(
          phaseOne, 0, null, null, null,
          matrix, phaseOneObjective, basis, columns
        );

        const phaseOneRun = runSimplex(
          matrix,
          phaseOneObjective,
          basis,
          columns,
          phaseOne,
          maxIterations
        );

        totalIterations += phaseOneRun.iterations;
        traceTruncated = traceTruncated || phaseOne.truncated;

        if (phaseOneRun.status !== 'optimal') {
          return buildNonOptimalResult(
            phaseOneRun.status,
            model,
            matrix,
            basis,
            columns,
            trace,
            totalIterations,
            traceTruncated,
            phaseOneRun.message
          );
        }

        if (phaseOneObjective[columns.length] < -1e-7) {
          return buildNonOptimalResult(
            'infeasible',
            model,
            matrix,
            basis,
            columns,
            trace,
            totalIterations,
            traceTruncated
          );
        }

        // Pivot artificial basic variables out. If no non-artificial pivot exists,
        // the corresponding zero row is redundant and can be removed.
        for (let i = 0; i < matrix.length;) {
          if (!artificialColumns.has(basis[i])) {
            i++;
            continue;
          }

          const artificialRhsIndex = columns.length;

          if (Math.abs(matrix[i][artificialRhsIndex]) > 1e-7) {
            return buildNonOptimalResult(
              'infeasible',
              model,
              matrix,
              basis,
              columns,
              trace,
              totalIterations,
              traceTruncated
            );
          }

          // A tiny Phase I residue is treated as zero within the solver tolerance.
          matrix[i][artificialRhsIndex] = 0;

          const basicSet = new Set(basis);
          let replacement = -1;

          for (let j = 0; j < columns.length; j++) {
            if (artificialColumns.has(j) || basicSet.has(j)) continue;

            if (Math.abs(matrix[i][j]) > EPS) {
              replacement = j;
              break;
            }
          }

          if (replacement >= 0) {
            pivotTableau(
              matrix,
              phaseOneObjective,
              basis,
              i,
              replacement
            );

            // The pivot helper updated Phase I's objective, which is no longer used.
            i++;
          } else {
            if (Math.abs(matrix[i][columns.length]) > 1e-7) {
              return buildNonOptimalResult(
                'infeasible',
                model,
                matrix,
                basis,
                columns,
                trace,
                totalIterations,
                traceTruncated
              );
            }

            matrix.splice(i, 1);
            basis.splice(i, 1);
          }
        }
      }

      // Remove all artificial columns and remap the basis.
      const keptIndices = columns
        .map((_, index) => index)
        .filter(index => !artificialColumns.has(index));

      const oldToNew = new Map(
        keptIndices.map((oldIndex, newIndex) => [oldIndex, newIndex])
      );

      const cleanColumns = keptIndices.map(index => columns[index]);

      const cleanMatrix = matrix.map(row =>
        keptIndices.map(index => row[index]).concat([row[columns.length]])
      );

      const cleanBasis = basis.map(index => oldToNew.get(index));

      // Phase II objective: convert minimization into maximization of the negative objective.
      const direction = model.objectiveType === 'minimize' ? -1 : 1;

      const phaseTwoCosts = cleanColumns.map(column => {
        if (column.type !== 'decision') return 0;

        const variableIndex = Number(column.name.slice(1)) - 1;
        return originalC[variableIndex] * direction;
      });

      const phaseTwoObjective = phaseTwoCosts.map(cost => -cost).concat([0]);

      canonicalizeObjective(cleanMatrix, phaseTwoObjective, cleanBasis);

      const phaseTwo = {
        name: 'Phase II — optimize the objective',
        trace,
        truncated: false,
        allowedColumns: new Set(
          cleanColumns.map((_, index) => index)
        )
      };

      makeSnapshot(
        phaseTwo, 0, null, null, null,
        cleanMatrix, phaseTwoObjective, cleanBasis, cleanColumns
      );

      const remainingIterations = Math.max(
        1,
        maxIterations - totalIterations
      );

      const phaseTwoRun = runSimplex(
        cleanMatrix,
        phaseTwoObjective,
        cleanBasis,
        cleanColumns,
        phaseTwo,
        remainingIterations
      );

      totalIterations += phaseTwoRun.iterations;
      traceTruncated = traceTruncated || phaseTwo.truncated;

      if (phaseTwoRun.status !== 'optimal') {
        return buildNonOptimalResult(
          phaseTwoRun.status,
          model,
          cleanMatrix,
          cleanBasis,
          cleanColumns,
          trace,
          totalIterations,
          traceTruncated
        );
      }

      const values = new Array(variableCount).fill(0);

      cleanBasis.forEach((columnIndex, rowIndex) => {
        const column = cleanColumns[columnIndex];

        if (column && column.type === 'decision') {
          const variableIndex = Number(column.name.slice(1)) - 1;

          values[variableIndex] = Math.max(
            0,
            cleanMatrix[rowIndex][cleanColumns.length]
          );
        }
      });

      const objectiveValue = originalC.reduce(
        (sum, coefficient, index) => sum + coefficient * values[index],
        0
      );

      const constraintsReport = model.constraints.map((constraint, index) => {
        const activity = constraint.coefficients.reduce(
          (sum, coefficient, variableIndex) =>
            sum + coefficient * values[variableIndex],
          0
        );

        let residual;
        let satisfied;

        if (constraint.relation === '<=') {
          residual = constraint.rhs - activity;
          satisfied = residual >= -1e-7;
        } else if (constraint.relation === '>=') {
          residual = activity - constraint.rhs;
          satisfied = residual >= -1e-7;
        } else {
          residual = constraint.rhs - activity;

          satisfied =
            Math.abs(residual) <=
            1e-7 * Math.max(
              1,
              Math.abs(constraint.rhs),
              Math.abs(activity)
            );
        }

        return {
          name: `Constraint ${index + 1}`,
          activity,
          relation: constraint.relation,
          rhs: constraint.rhs,
          slack: constraint.relation === '=' ? null : residual,
          satisfied
        };
      });

      const result = {
        status: 'optimal',
        statusMessage: 'An optimal solution was found.',
        objectiveValue,
        variables: values.map((value, index) => ({
          name: `x${index + 1}`,
          value
        })),
        constraintsReport,
        iterations: totalIterations,
        trace,
        traceTruncated,
        graphSupported: variableCount === 2,
        maxIterations
      };

      if (
        !Number.isFinite(objectiveValue) ||
        values.some(value => !Number.isFinite(value))
      ) {
        return buildNonOptimalResult(
          'numerical_issue',
          model,
          cleanMatrix,
          cleanBasis,
          cleanColumns,
          trace,
          totalIterations,
          traceTruncated,
          'A non-finite value occurred while calculating the final result. Check the scale of the coefficients.'
        );
      }

      if (constraintsReport.some(item => !item.satisfied)) {
        return buildNonOptimalResult(
          'numerical_issue',
          model,
          cleanMatrix,
          cleanBasis,
          cleanColumns,
          trace,
          totalIterations,
          traceTruncated,
          'The computed point failed the final feasibility check within the numerical tolerance. Try rescaling the model.'
        );
      }

      return result;
    } catch (error) {
      return {
        status: 'numerical_issue',
        statusMessage: `The solver stopped safely: ${error && error.message ? error.message : 'unexpected numerical issue'}`,
        validationErrors: [],
        trace: [],
        iterations: 0
      };
    }
  }

  function buildNonOptimalResult(
    status,
    model,
    matrix,
    basis,
    columns,
    trace,
    iterations,
    traceTruncated,
    detailMessage
  ) {
    const messages = {
      infeasible: 'No feasible solution exists: the constraints cannot all be satisfied together.',
      unbounded: 'The objective can improve without a finite limit in the feasible region.',
      iteration_limit: 'The iteration limit was reached before the solver could confirm an optimum.',
      numerical_issue: 'The solver encountered a numerical issue and stopped without claiming an optimum.'
    };

    const values = new Array(
      Array.isArray(model.objective) ? model.objective.length : 0
    ).fill(0);

    if (
      Array.isArray(matrix) &&
      Array.isArray(basis) &&
      Array.isArray(columns)
    ) {
      basis.forEach((columnIndex, rowIndex) => {
        const column = columns[columnIndex];

        if (column && column.type === 'decision') {
          const variableIndex = Number(column.name.slice(1)) - 1;

          if (variableIndex >= 0 && variableIndex < values.length) {
            values[variableIndex] = Math.max(
              0,
              matrix[rowIndex][columns.length]
            );
          }
        }
      });
    }

    return {
      status,
      statusMessage:
        detailMessage ||
        messages[status] ||
        'The solver could not complete this model.',
      variables: values.map((value, index) => ({
        name: `x${index + 1}`,
        value
      })),
      objectiveValue: null,
      constraintsReport: [],
      iterations,
      trace,
      traceTruncated,
      graphSupported: values.length === 2
    };
  }

  const api = { solve, validateModel, EPS };

  root.SimplexSolver = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
