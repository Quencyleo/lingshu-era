import { spawnSync } from 'node:child_process';

const names = process.platform === 'win32' ? ['py', 'python', 'python3'] : ['python3', 'python'];
export const PYTHON_BIN = [process.env.PYTHON, ...names].filter(Boolean).find(name =>
  spawnSync(name, ['-c', 'import sys; sys.exit(sys.version_info.major != 3)'],
    { stdio: 'ignore', windowsHide: true }).status === 0);
if (!PYTHON_BIN) throw new Error('Python 3 is required. Set PYTHON to the interpreter path.');
