
/* Run with: node tests/solver-tests.js */
'use strict';

const assert = require('node:assert/strict');
const { solve, validateModel } = require('../simplex.js');

function expectOptimal(
  name,
  model,
  expectedObjective,
  expectedValues,
  tolerance = 1e-7
) {
  const result = solve(model);

  assert.equal(
    result.status,
    'optimal',
    `${name}: ${result.statusMessage}`
  );

  assert.ok(
    Math.abs(result.objectiveValue - expectedObjective) <=
      tolerance * Math.max(1, Math.abs(expectedObjective)),
    `${name}: objective mismatch. Expected ${expectedObjective}, got ${result.objectiveValue}`
  );

  expectedValues.forEach((expected, index) => {
    assert.ok(
      Math.abs(result.variables[index].value - expected) <=
        tolerance * Math.max(1, Math.abs(expected)),
      `${name}: x${index + 1} mismatch. Expected ${expected}, got ${result.variables[index].value}`
    );
  });

  console.log(`PASS ${name}`);
}

function expectStatus(name, model, expectedStatus) {
  const result = solve(model);

  assert.equal(
    result.status,
    expectedStatus,
    `${name}: expected ${expectedStatus}, got ${result.status}`
  );

  console.log(`PASS ${name}`);
}

// Two-variable maximization
expectOptimal('two-variable maximization', {
  objectiveType: 'maximize',
  objective: [3, 5],
  constraints: [
    { coefficients: [2, 3], relation: '<=', rhs: 12 },
    { coefficients: [4, 1], relation: '<=', rhs: 8 }
  ]
}, 20, [0, 4]);

// Minimization with greater-than constraints
expectOptimal('minimization with greater-than constraints', {
  objectiveType: 'minimize',
  objective: [1, 1],
  constraints: [
    { coefficients: [1, 1], relation: '>=', rhs: 5 },
    { coefficients: [1, 0], relation: '>=', rhs: 2 },
    { coefficients: [0, 1], relation: '>=', rhs: 1 }
  ]
}, 5, [4, 1]);

// Equality and redundant equality rows
expectOptimal('equality and redundant equality rows', {
  objectiveType: 'maximize',
  objective: [1, 2],
  constraints: [
    { coefficients: [1, 1], relation: '=', rhs: 4 },
    { coefficients: [2, 2], relation: '=', rhs: 8 }
  ]
}, 8, [0, 4]);

// Negative RHS normalization
expectOptimal('negative RHS normalization', {
  objectiveType: 'minimize',
  objective: [1],
  constraints: [
    { coefficients: [-1], relation: '<=', rhs: -2 },
    { coefficients: [1], relation: '<=', rhs: 5 }
  ]
}, 2, [2]);

// Three-variable model
expectOptimal('three-variable model', {
  objectiveType: 'maximize',
  objective: [3, 2, 4],
  constraints: [
    { coefficients: [1, 1, 1], relation: '<=', rhs: 8 },
    { coefficients: [2, 1, 0], relation: '<=', rhs: 8 },
    { coefficients: [0, 1, 2], relation: '<=', rhs: 8 }
  ]
}, 28, [4, 0, 4]);

// Infeasible constraints
expectStatus('infeasible constraints', {
  objectiveType: 'maximize',
  objective: [1, 1],
  constraints: [
    { coefficients: [1, 1], relation: '<=', rhs: 1 },
    { coefficients: [1, 1], relation: '>=', rhs: 3 }
  ]
}, 'infeasible');

// Unbounded objective
expectStatus('unbounded objective', {
  objectiveType: 'maximize',
  objective: [1, 1],
  constraints: [
    { coefficients: [1, -1], relation: '>=', rhs: 0 }
  ]
}, 'unbounded');

// Invalid coefficient
expectStatus('invalid coefficient', {
  objectiveType: 'maximize',
  objective: [NaN, 2],
  constraints: [
    { coefficients: [1, 1], relation: '<=', rhs: 4 }
  ]
}, 'invalid_input');

// Empty constraints validation
const validation = validateModel({
  objectiveType: 'maximize',
  objective: [1],
  constraints: []
});

assert.ok(
  validation.length > 0,
  'empty constraints should be rejected'
);

console.log('PASS input validation');
console.log('All simplex regression tests passed.');
