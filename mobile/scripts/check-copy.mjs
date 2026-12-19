// Règle de design : aucun tiret long (— ou –) ni tiret de liste dans les textes affichés.
// Les commentaires de code sont ignorés.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const roots = ['src/screens', 'src/components', 'src/domain', 'src/api/mockData.ts', 'src/api/mock.ts', 'src/navigation'];
const files = [];
const walk = (p) => (statSync(p).isDirectory() ? readdirSync(p).forEach((f) => walk(join(p, f))) : /\.(ts|tsx)$/.test(p) && !p.includes('__tests__') && files.push(p));
roots.forEach(walk);

const bad = [];
for (const f of files) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '').replace(/\/\*.*?\*\//g, '');
    const strings = code.match(/(['"`])(?:\\.|(?!\1).)*\1/g) ?? [];
    const jsxText = f.endsWith('.tsx') ? code.match(/>[^<>{}=]+</g) ?? [] : [];
    for (const raw of [...strings, ...jsxText]) {
      const s = raw.replace(/\$\{[^}]*\}/g, '');
      if (/[—–]/.test(s) || /(^|['"`>\s])-\s/.test(s.slice(1))) bad.push(`${f}:${i + 1}  ${s.trim()}`);
    }
  });
}
if (bad.length) {
  console.error('Tirets interdits dans les textes affichés :\n' + bad.join('\n'));
  process.exit(1);
}
console.log(`Textes vérifiés : ${files.length} fichiers, aucun tiret.`);
