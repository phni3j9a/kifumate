/* Bundles the app's own rules (strategy names, win rate, marks) and tsshogi into app.mjs, so the sample data follows the real app.
   node rules.mjs */
import * as esbuild from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), app = path.join(here, '../../../app/src');
await esbuild.build({
  stdin: { contents: `export * from "${app}/core/classify/index.ts"; export { pointsFor, winRate } from "${app}/analysis/display.ts"; export * as T from "tsshogi";`, resolveDir: here, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: path.join(here, 'app.mjs'), nodePaths: [path.join(here, 'node_modules')], logLevel: 'warning',
});
