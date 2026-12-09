// Makes the copies in legacy/ that old browsers load (iPads stuck on iOS 12).
// Run: npm run build:legacy. The GitHub Action runs it on every push to main.
// Never edit legacy/ by hand: change the original files and rebuild.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { build, transform } from 'esbuild';

const FILES = ['app.js', 'lib.js', 'admin.js', 'pwa-install.js'];
const TARGET = 'safari12';
const SUPABASE_URL = 'https://esm.sh/@supabase/supabase-js@2.45.4';
const header = (from) => `// Generated from ${from} by scripts/build-legacy.mjs for ${TARGET}. Do not edit.\n`;

await mkdir('legacy/vendor', { recursive: true });

// esm.sh serves iOS 12 a build it cannot read, so the copies use Supabase
// bundled here from npm instead. Keep its version in package.json equal to SUPABASE_URL's.
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const supabaseVersion = pkg.devDependencies['@supabase/supabase-js'];
if (!SUPABASE_URL.endsWith(`@${supabaseVersion}`)) {
  throw new Error(`lib.js uses ${SUPABASE_URL}, package.json has ${supabaseVersion}: make them match.`);
}
await build({
  stdin: { contents: "export * from '@supabase/supabase-js';", resolveDir: '.', loader: 'js' },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: TARGET,
  minify: true,
  legalComments: 'none',
  banner: { js: header(`@supabase/supabase-js@${supabaseVersion}`) },
  outfile: 'legacy/vendor/supabase-js.js',
});
console.log('legacy/vendor/supabase-js.js');

for (const file of FILES) {
  let code = await readFile(file, 'utf8');
  if (code.includes('esm.sh/@supabase/supabase-js') && !code.includes(SUPABASE_URL)) {
    throw new Error(`${file} imports another Supabase version: update SUPABASE_URL and package.json.`);
  }
  code = code.split(`'${SUPABASE_URL}'`).join("'./vendor/supabase-js.js'");
  // Other esm.sh imports (xlsx): ask for a build old Safari can read.
  code = code.replace(/(['"])(https:\/\/esm\.sh\/[^'"?]+)(\?[^'"]*)?\1/g,
    (_, q, url, query) => `${q}${url}${query ? `${query}&` : '?'}target=es2017${q}`);
  const result = await transform(code, {
    loader: 'js',
    format: file === 'pwa-install.js' ? undefined : 'esm',
    target: TARGET,
    charset: 'utf8',
    legalComments: 'none',
  });
  await writeFile(`legacy/${file}`, header(`../${file}`) + result.code);
  console.log(`legacy/${file}`);
}
