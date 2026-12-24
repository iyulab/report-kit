export { readReport, writeReport } from './document.js';
export type { HeaderValue, Report, ReportProblem, ReportSource, ReportState } from './document.js';
export { checkReport, cleanBody, demoteBlocks, jsonFence } from './check.js';
export type { CheckOptions, FenceCheck, FoundProblem } from './check.js';
