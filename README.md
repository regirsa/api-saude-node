# API de saúde em Node.js

Uma API pequena para estudar como testar e publicar um serviço. A rota `GET /health` responde com HTTP `200` e `{"status":"ok"}` quando o processo está atendendo pedidos HTTP.

## Testar com Node.js

Na pasta do projeto, rode:

```bash
node servidor.mjs
```

Esse terminal fica ocupado pelo servidor. Em outro terminal, rode:

```bash
curl -i http://127.0.0.1:3000/health
```

`127.0.0.1` é o próprio computador em que o comando roda. `3000` é a porta em que o Node.js escuta. `-i` mostra a linha de status (`HTTP/1.1 200 OK`), os cabeçalhos e o corpo (`{"status":"ok"}`).

Troque `/health` por `/teste` para ver o HTTP `404`. Use `Ctrl+C` no terminal do servidor para encerrar a API.

## Entender o JavaScript

1. `createServer` vem do módulo `node:http`, que já faz parte do Node.js.
2. `listen` abre a porta `3000`. Por padrão, o servidor escuta só no próprio computador. No contêiner, a variável `HOST` muda onde ele escuta para aceitar os pedidos encaminhados pelo Docker.
3. A função dentro de `createServer` é chamada uma vez para cada pedido. Ela recebe o pedido e monta a resposta.
4. O `if` confere o método (`GET`) e a rota (`/health`). Quando os dois conferem, devolve `200` e `return` encerra a função.
5. Para os demais pedidos, a função chega ao `404`. `JSON.stringify` transforma o objeto JavaScript em texto JSON, e `resposta.end` envia o texto e encerra a resposta.

## Rodar com Docker na VPS

Depois de clonar o repositório na VPS, rode os comandos na pasta do projeto:

```bash
docker build -t api-saude-node .
docker run --init -d --name api-saude-node -p 127.0.0.1:3000:3000 api-saude-node
curl -i http://127.0.0.1:3000/health
docker logs api-saude-node
```

- `docker build` cria a imagem com as instruções do `Dockerfile`.
- `docker run -d` inicia o contêiner em segundo plano. `--init` ajuda o processo a receber o sinal de encerramento do Docker.
- `-p 127.0.0.1:3000:3000` encaminha a porta `3000` da VPS para a porta `3000` do contêiner. A API fica acessível localmente na VPS. O Nginx na própria VPS pode encaminhar pedidos para esse endereço.
- `docker logs` mostra o que o servidor escreveu no terminal do contêiner.

Para praticar uma parada e uma retomada, use `docker stop api-saude-node` e `docker start api-saude-node`. Repita o `curl` depois de cada comando e compare as respostas.

## Entender o firewall da VPS

O firewall do Lightsail é configurado no painel da AWS. O UFW é configurado dentro do Ubuntu. Rode `sudo ufw status` na VPS para ver se o UFW está ativo e quais regras ele tem.

| Porta | Uso no laboratório |
| --- | --- |
| `22` | Acesso administrativo por SSH. |
| `80` | Acesso por HTTP ao Nginx. |
| `443` | Acesso por HTTPS ao Nginx depois de configurar TLS. |
| `3000` | Acesso local ao Node.js na VPS. O Nginx encaminha os pedidos para essa porta. |

Documentação: [firewall do Lightsail](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-firewall-rules-reference.html) e [firewall no Ubuntu](https://documentation.ubuntu.com/server/how-to/security/firewalls/).

## Desafio de redes — o Nginx responde 502

Você vai rodar uma cópia da API e um Nginx de laboratório em dois contêineres. Seu objetivo é descobrir em qual etapa o pedido falha, corrigir o problema e chegar ao `200`. A porta `8080` do laboratório fica no endereço local da VPS. O exercício usa os contêineres e a rede criados abaixo.

### 1. Montar o cenário

Na VPS, dentro da pasta do projeto, rode estes comandos uma vez.

```bash
docker build -t api-saude-node .
docker network create rede-saude-node
docker run --init -d --name saude-api-lab --network rede-saude-node api-saude-node
docker run -d --name saude-proxy-lab --network rede-saude-node \
  -p 127.0.0.1:8080:80 nginx:stable-alpine
```

Os dois contêineres estão na mesma rede. O Docker fornece o DNS dessa rede, então o Nginx pode procurar `saude-api-lab` pelo nome. O primeiro `8080` é a porta em que você entra na VPS. O `80` é a porta dentro do contêiner do Nginx.

Instale a configuração do desafio no **contêiner do laboratório**. Cole o bloco inteiro, até a última linha `NGINX`.

```bash
docker exec -i saude-proxy-lab sh -c \
  'cat > /etc/nginx/conf.d/default.conf && nginx -t && nginx -s reload' <<'NGINX'
server {
    listen 80;

    location / {
        proxy_pass http://saude-api-lab:3001;
    }
}
NGINX
```

`nginx -t` valida a configuração. `nginx -s reload` carrega a configuração validada. O comando `proxy_pass` indica para onde o Nginx encaminha o pedido.

### 2. Descobrir em qual etapa falhou

Faça um teste por vez. Leia o resultado antes de ir para o seguinte.

| Comando | O que observar |
| --- | --- |
| `curl -i http://127.0.0.1:8080/health` | O `502` mostra que a requisição chegou ao Nginx e que houve um problema ao encaminhá-la à API. |
| `docker exec saude-proxy-lab nslookup saude-api-lab` | O nome da API deve resolver para um IP da rede Docker. Isso confirma o DNS entre os contêineres. |
| `docker logs saude-api-lab` | A mensagem de inicialização mostra em qual porta o Node.js está escutando. |
| `docker exec saude-proxy-lab wget -qO- http://saude-api-lab:3000/health` | O `wget` roda dentro do contêiner do Nginx. Se aparecer `{"status":"ok"}`, o caminho direto do Nginx até a API nessa porta funciona. |
| `docker logs --tail 15 saude-proxy-lab` | Leia o erro do `502`. Busque `Connection refused` e a porta do destino. |

Qual porta a API usa? Qual porta aparece no erro do Nginx? Por que o teste com `wget` respondeu e o `curl` pelo Nginx falhou?

### 3. Corrigir e provar que funcionou

Troque a porta do `proxy_pass` por `3000` no contêiner do exercício, valide a configuração e recarregue o Nginx.

```bash
docker exec saude-proxy-lab sh -c \
  'sed -i "s/:3001;/:3000;/" /etc/nginx/conf.d/default.conf && nginx -t && nginx -s reload'
curl -i http://127.0.0.1:8080/health
curl -i http://127.0.0.1:8080/teste
```

`/health` deve devolver `200` com `{"status":"ok"}`. `/teste` deve devolver `404` com `{"erro":"Rota não encontrada"}`. O JSON do `404` mostra que o pedido chegou à API e que ela respondeu. Você confirmou a conexão e identificou uma rota inexistente usando o mesmo caminho.

### 4. Repetir pelo Termux usando um túnel SSH

Com o desafio ainda rodando, abra uma sessão no Termux. Coloque o caminho da sua chave e o IP da sua VPS no comando.

```bash
ssh -i CAMINHO_DA_CHAVE -N \
  -L 127.0.0.1:8080:127.0.0.1:8080 ubuntu@IP_DA_VPS
```

`-N` mantém o túnel aberto. `-L` encaminha a porta `8080` do celular até a porta `8080` local da VPS por meio da conexão SSH. Em outra sessão do Termux, rode `curl -i http://127.0.0.1:8080/health`. O endereço é local no celular. O SSH carrega o pedido até a VPS pela porta `22`, e o `200` vem da API. Use `Ctrl+C` na primeira sessão para fechar o túnel.

Quando terminar, remova os dois contêineres e a rede criados para o desafio.

```bash
docker stop saude-proxy-lab saude-api-lab
docker rm saude-proxy-lab saude-api-lab
docker network rm rede-saude-node
```

[Rede bridge do Docker](https://docs.docker.com/engine/network/drivers/bridge/) · [Proxy reverso do Nginx](https://docs.nginx.com/nginx/admin-guide/web-server/reverse-proxy/) · [Manual do SSH](https://man.openbsd.org/ssh#L).
