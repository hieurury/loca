/** Reuse the repository's installed Web/Vitest runner for cross-app Admin contracts. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const web=fileURLToPath(new URL('../../apps/web/',import.meta.url));
const runner=fileURLToPath(new URL('../../apps/web/node_modules/vitest/vitest.mjs',import.meta.url));
if(!existsSync(runner))throw new Error('Cần cài dependencies apps/web để chạy bộ test Admin dùng chung Vitest.');
const result=spawnSync(process.execPath,[runner,'run','tests/CatalogFilters.test.ts','tests/AdminAnalytics.test.ts','tests/AdminApiSecurity.test.ts','tests/AdminSession.test.ts','tests/AdminSessionView.test.ts','tests/AdminServiceReview.test.ts','tests/FeedbackPage.test.ts','tests/TourismImport.test.ts','tests/AdminSimulation.test.ts','tests/AdminSimulationPersistence.test.ts','tests/AdminMapRouteStops.test.ts'],{cwd:web,stdio:'inherit'});
if(result.error)throw result.error;
process.exitCode=result.status??1;
