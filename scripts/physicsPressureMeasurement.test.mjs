import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundled = await build({
  stdin: {
    contents: `
      import { PhysicsEngine } from './services/PhysicsEngine.ts';
      export { PhysicsEngine };
    `,
    resolveDir: process.cwd(),
    sourcefile: 'physics-pressure-entry.ts',
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  target: 'node20',
});

const encoded = Buffer.from(bundled.outputFiles[0].text).toString('base64');
const { PhysicsEngine } = await import(`data:text/javascript;base64,${encoded}`);

const baseParams = {
  L: 10,
  N: 1,
  r: 0.1,
  m: 1,
  k: 1,
  dt: 1,
  nu: 0,
  equilibriumTime: 0,
  statsDuration: 1,
};

const makeParticle = (params, overrides) => {
  const particle = {
    x: 5,
    y: 5,
    z: 5,
    vx: 0,
    vy: 0,
    vz: 0,
    speed: 0,
    energy: 0,
    ...overrides,
  };
  particle.speed = Math.sqrt(particle.vx * particle.vx + particle.vy * particle.vy + particle.vz * particle.vz);
  particle.energy = 0.5 * params.m * particle.speed * particle.speed;
  return particle;
};

const assertClose = (actual, expected, message) => {
  assert.ok(Math.abs(actual - expected) < 1e-12, `${message}: expected ${expected}, got ${actual}`);
};

const wallHitEngine = new PhysicsEngine(baseParams);
wallHitEngine.particles = [makeParticle(baseParams, { x: 9.95, vx: 1 })];
wallHitEngine.step();
wallHitEngine.flushPressureMeasurement();

const expectedWallPressure = 2 / (6 * baseParams.L * baseParams.L * baseParams.dt);
const wallHitSummary = wallHitEngine.getPressureMeasurementSummary();
const wallHitStats = wallHitEngine.getStats();

assert.equal(wallHitSummary.sampleCount, 10);
assertClose(
  wallHitSummary.meanPressure ?? 0,
  expectedWallPressure,
  'mean pressure should be wall impulse over wall area and time',
);
assertClose(wallHitStats.pressure, expectedWallPressure, 'stats pressure should use measured wall pressure');

const noWallParams = { ...baseParams, dt: 0.01 };
const noWallEngine = new PhysicsEngine(noWallParams);
noWallEngine.particles = [makeParticle(noWallParams, { vx: 1, vy: 1, vz: 1 })];
noWallEngine.step();

const noWallStats = noWallEngine.getStats();
assert.equal(noWallStats.pressure, 0, 'stats pressure must not fall back to NkT/V when no wall momentum was measured');
assertClose(noWallStats.idealPressure, 0.001, 'idealPressure should retain the NkT/V theoretical reference');

const delayedCollectionParams = {
  ...baseParams,
  dt: 1,
  equilibriumTime: 1,
  statsDuration: 1,
};
const delayedEngine = new PhysicsEngine(delayedCollectionParams);
delayedEngine.particles = [makeParticle(delayedCollectionParams, { x: 9.95, vx: 1 })];
delayedEngine.step();
delayedEngine.flushPressureMeasurement();

const delayedSummaryBeforeCollection = delayedEngine.getPressureMeasurementSummary();
assert.equal(
  delayedSummaryBeforeCollection.sampleCount,
  0,
  'pressure mean should ignore windows before the collection phase',
);

console.log('physicsPressureMeasurement tests passed');
