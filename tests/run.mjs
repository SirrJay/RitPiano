// Windows terminals can report the drive as "c:", which makes Vitest load itself twice. Start it from the true path.
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { join } from 'node:path'
const cwd = realpathSync.native(process.cwd())
process.exit(spawnSync(process.execPath, [join(cwd, 'node_modules/vitest/vitest.mjs'), 'run', ...process.argv.slice(2)], { cwd, stdio: 'inherit' }).status ?? 1)
