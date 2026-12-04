/**
 * PROPORA financial calculation engine — public API.
 *
 * Pure TypeScript with no React, network or platform dependencies, so it can
 * run in the app, in tests, and in server-side jobs that produce reports.
 */
export * from './analysis';
export * from './comparison';
export * from './currency';
export * from './dataQuality';
export * from './decimal';
export * from './inputs';
export * from './irr';
export * from './metrics';
export * from './mortgage';
export * from './result';
export * from './risk';
export * from './scenarios';
export { resolveCost, MissingCostBaseError } from './costs';
