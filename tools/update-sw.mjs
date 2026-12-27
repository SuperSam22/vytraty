// Записує у sw.js перелік файлів і версію за їхнім вмістом: node tools/update-sw.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);

export function build() {
  const files = ['index.html', 'manifest.webmanifest'];
  for (const dir of ['assets', 'css', 'js']) {
    for (const f of readdirSync(new URL(dir, root), { recursive: true, withFileTypes: true })) {
      if (!f.isFile() || f.name.endsWith('.txt') || f.name.startsWith('.')) continue;
      const full = `${f.parentPath}/${f.name}`.replaceAll('\\', '/');
      files.push(full.slice(full.lastIndexOf(`/${dir}`) + 1).replace(/^.*?(assets|css|js)\//, '$1/'));
    }
  }
  files.sort();
  const old = readFileSync(new URL('sw.js', root), 'utf8').replaceAll('\r\n', '\n');
  const rest = old.replace(/^const VERSION = .*$/m, '').replace(/^const FILES = \[[\s\S]*?\];$/m, '');
  const hash = createHash('sha256').update(rest);
  for (const f of files) {
    const bytes = readFileSync(new URL(f, root));
    // Git на Windows може міняти кінці рядків: на версію це не впливає
    hash.update(f).update(/\.(png|woff2)$/.test(f) ? bytes : bytes.toString('utf8').replaceAll('\r\n', '\n'));
  }
  const list = files.map((f) => `  '${f === 'index.html' ? './' : f}',`).join('\n');
  const next = old.replace(/^const VERSION = .*$/m, `const VERSION = '${hash.digest('hex').slice(0, 12)}';`)
    .replace(/^const FILES = \[[\s\S]*?\];$/m, `const FILES = [\n${list}\n];`);
  return { old, next };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { old, next } = build();
  if (old !== next) writeFileSync(new URL('sw.js', root), next);
  console.log(old === next ? 'sw.js уже актуальний' : 'sw.js оновлено');
}
