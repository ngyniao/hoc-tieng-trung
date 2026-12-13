const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, 'public'), port = process.env.PORT || 3000;
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  const file = path.join(root, path.normalize(p === '/' ? 'index.html' : p));
  fs.readFile(file, (err, data) => {
    if (err || !file.startsWith(root)) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, {'Content-Type': `${types[path.extname(file)] || 'application/octet-stream'}; charset=utf-8`});
    res.end(data);
  });
}).listen(port, () => console.log(`http://localhost:${port}`));
