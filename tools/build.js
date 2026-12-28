import { mkdir, readFile, writeFile } from 'node:fs/promises';

const projectFile = (path) => new URL('../' + path, import.meta.url);
const [page, styles, entry, scene, simulation] = await Promise.all(
  ['index.html', 'styles.css', 'app.js', 'scene.js', 'sim.js']
    .map((file) => readFile(projectFile(file), 'utf8')),
);
const moduleUrl = (source) => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const app = entry
  .replace("'./scene.js'", JSON.stringify(moduleUrl(scene)))
  .replace("'./sim.js'", JSON.stringify(moduleUrl(simulation)));
const standalone = page
  .replace('<link rel="stylesheet" href="./styles.css">', () => '<style>\n' + styles + '\n</style>')
  .replace('<script type="module" src="./app.js"></script>', () => '<script type="module">\n' + app + '\n</script>');

await mkdir(projectFile('dist/'), { recursive: true });
await writeFile(projectFile('dist/NetWorkYa.html'), standalone);
console.log('Built dist/NetWorkYa.html');
