import { createServer } from 'node:http';

const porta = 3000;
const endereco = process.env.HOST || '127.0.0.1';

const servidor = createServer((pedido, resposta) => {
  resposta.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (pedido.method === 'GET' && pedido.url === '/health') {
    resposta.statusCode = 200;
    resposta.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  resposta.statusCode = 404;
  resposta.end(JSON.stringify({ erro: 'Rota não encontrada' }));
});

servidor.listen(porta, endereco, () => {
  console.log(`API ouvindo em ${endereco}:${porta}`);
});
