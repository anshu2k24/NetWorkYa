import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/styles.css', ['styles.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/sim.js', ['sim.js', 'text/javascript']],
  ['/scene.js', ['scene.js', 'text/javascript']],
]);

const port = Number(process.env.PORT ?? 8080);
createServer(async (request, response) => {
  const filename = files.get(request.url?.split('?')[0]);
  if (!filename || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const contents = await readFile(new URL('../' + filename[0], import.meta.url));
    response.writeHead(200, { 'Content-Type': filename[1] + '; charset=utf-8', 'Cache-Control': 'no-cache' });
    response.end(request.method === 'HEAD' ? undefined : contents);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log('NetWorkYa is running at http://127.0.0.1:' + port));
