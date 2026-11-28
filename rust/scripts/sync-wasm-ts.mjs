import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, '..', '..');
const wasmPath = path.join(
  repoRoot,
  'rust',
  'target',
  'wasm32-unknown-unknown',
  'release',
  'omniwealth_wasm.wasm',
);
const outPath = path.join(repoRoot, 'src', 'rust-bridge', 'wasm-binary.ts');

if (!fs.existsSync(wasmPath)) {
  console.error(`WASM artifact not found: ${wasmPath}`);
  process.exit(1);
}

const bytes = fs.readFileSync(wasmPath);
const base64 = bytes.toString('base64');

const banner = `// Auto-generated from rust/target/wasm32-unknown-unknown/release/omniwealth_wasm.wasm (${bytes.length} bytes)
// Do not edit manually; regenerate via: node rust/scripts/sync-wasm-ts.mjs
export const OMNIWEALTH_WASM_BYTE_LENGTH = ${bytes.length};
export const OMNIWEALTH_WASM_BASE64 = '${base64}';
`;

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, banner, 'utf8');
console.log(`Synced ${bytes.length} bytes WASM -> ${outPath}`);
