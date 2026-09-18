import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const renderer = process.env.FACTORY_TEST_RENDERER || dirname(require.resolve('react-test-renderer'));
const temporary = mkdtempSync(join(tmpdir(), 'factoryfactor-menu-'));
try {
  for (const name of ['session-menu', 'session-lifecycle']) {
    const output = join(temporary, `${name}.cjs`);
    buildSync({
      absWorkingDir: root,
      entryPoints: [`tests/${name}.test.tsx`], outfile: output,
      bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
      tsconfig: 'tsconfig.app.json', loader: { '.css': 'empty' }, logLevel: 'warning',
      alias: { react: dirname(require.resolve('react')), 'react-test-renderer': renderer },
    });
    const result = spawnSync(process.execPath, [output], { stdio: 'inherit', timeout: 30_000 });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`${name} failed (${result.status})`);
  }
} finally { rmSync(temporary, { recursive: true, force: true }); }
