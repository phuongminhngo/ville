// Builds the published version of the site into _site/:
// inline JavaScript is obfuscated and locked to the real domain, HTML/CSS is minified.
// The readable source stays in the repo; only _site/ is deployed (see .github/workflows/pages.yml).
//
//   cd _build && npm ci && node build.mjs          (production build, domain-locked)
//   node build.mjs --no-lock                       (local test build, runs on localhost)
import fs from 'node:fs';
import path from 'node:path';
import JavaScriptObfuscator from 'javascript-obfuscator';
import { minify } from 'html-minifier-terser';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, '_site');
const SITE = 'https://phuongminhngo.github.io/ville/';
const DOMAINS = ['phuongminhngo.github.io'];   // add a domain here if the site moves
const LOCK = !process.argv.includes('--no-lock');
const SKIP = new Set(['.git', '.github', '_build', '_i18n', '_site', 'node_modules', 'README.md', 'LICENSE', '.gitignore', '__pycache__']);

fs.rmSync(OUT, { recursive: true, force: true });
for (const name of fs.readdirSync(ROOT)) {
  if (!SKIP.has(name)) fs.cpSync(path.join(ROOT, name), path.join(OUT, name), { recursive: true });
}

let n = 0;
for (const file of fs.readdirSync(OUT).filter(f => f.endsWith('.html'))) {
  const p = path.join(OUT, file);
  let html = fs.readFileSync(p, 'utf8');
  html = html.replace(/<script>([\s\S]*?)<\/script>/g, (_, code) => {
    n++;
    const opts = {
      compact: true,
      identifierNamesGenerator: 'hexadecimal',
      identifiersPrefix: '_' + n.toString(36) + 'x',  // unique per script: scripts share the global scope
      renameGlobals: false,                           // scripts talk to each other through globals (CITY, THREE...)
      stringArray: true,
      stringArrayEncoding: ['base64'],
      stringArrayThreshold: 0.75,
      stringArrayRotate: true,
      stringArrayShuffle: true,
      controlFlowFlattening: false,                   // keeps the 3D animation fast
      deadCodeInjection: false,
      selfDefending: false,
      unicodeEscapeSequence: false,
    };
    if (LOCK && code.length > 1500) {
      opts.domainLock = DOMAINS;
      opts.domainLockRedirectUrl = SITE + (file === 'index.html' ? '' : file);
    }
    const out = JavaScriptObfuscator.obfuscate(code, opts).getObfuscatedCode();
    return '<script>' + out.replace(/<\/(script)/gi, '<\\/$1') + '</script>';
  });
  html = await minify(html, {
    collapseWhitespace: true, conservativeCollapse: true,
    removeComments: true, ignoreCustomComments: [/©/],   // keep the copyright notice
    minifyCSS: true, minifyJS: false,
  });
  fs.writeFileSync(p, html);
  console.log('built', file, Math.round(html.length / 1024) + ' KB');
}
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(`done: ${n} scripts obfuscated${LOCK ? ', locked to ' + DOMAINS.join(', ') : ' (no domain lock)'}`);
