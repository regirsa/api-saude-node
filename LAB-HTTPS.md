# Laboratório HTTPS com Nginx e Let's Encrypt

O objetivo é abrir a rota `/health` pelo navegador usando HTTPS e confirmar que o pedido chega à API Node.js no Docker. O Nginx recebe a conexão web na VPS e encaminha o pedido para `127.0.0.1:3000`.

## 1. Preparar o endereço e as portas

O exemplo usa uma VPS Ubuntu com Docker instalado e o subdomínio `lab.rasoftware.com.br`. Use um subdomínio que você controla e substitua o nome no arquivo do Nginx e nos comandos se escolher outro.

1. No Cloudflare, crie um registro `A` do subdomínio apontando para o IPv4 público da VPS. Para este exercício, escolha **Somente DNS**. Um IP estático no Lightsail mantém o endereço quando a VPS é parada e iniciada.
2. No firewall do Lightsail, permita entrada TCP na porta `80` para o HTTP e na `443` para o HTTPS. Se o UFW estiver ativo no Ubuntu, use `sudo ufw allow 80/tcp` e `sudo ufw allow 443/tcp` na VPS. A porta `3000` da API fica no endereço local da VPS.

[Rede do Lightsail](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-faq-networking.html) · [Firewall do Lightsail](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-firewall-rules-reference.html) · [Modo Somente DNS do Cloudflare](https://developers.cloudflare.com/dns/proxy-status/)

## 2. Subir a API localmente na VPS

Dentro da pasta do projeto, construa a imagem.

```bash
docker build -t api-saude-node .
```

Crie o contêiner se ele ainda não existir. Se você já o criou e ele está parado, inicie com `docker start api-saude-node`.

```bash
docker run --init -d --name api-saude-node -p 127.0.0.1:3000:3000 api-saude-node
```

Confirme que a API responde `200 OK` e `{"status":"ok"}`.

```bash
curl -i http://127.0.0.1:3000/health
```

## 3. Colocar o Nginx na frente da API

No Ubuntu, atualize a lista de pacotes e instale o Nginx, o Certbot e o plugin Nginx. Se já tiver o Certbot com o plugin por outro método, use a instalação existente.

```bash
sudo apt update
```

```bash
sudo apt install nginx certbot python3-certbot-nginx
```

Abra um arquivo de configuração dedicado ao subdomínio.

```bash
sudo nano /etc/nginx/sites-available/api-saude-node-lab
```

Coloque este conteúdo e salve no `nano` com `Ctrl+O`, `Enter` e `Ctrl+X`.

```nginx
server {
    listen 80;
    server_name lab.rasoftware.com.br;

    location / {
        proxy_pass http://127.0.0.1:3000;
    }
}
```

`listen` é a porta do Nginx, `server_name` identifica o subdomínio, e `proxy_pass` é o endereço local da API. Ative esse arquivo criando o link uma vez.

```bash
sudo ln -s /etc/nginx/sites-available/api-saude-node-lab /etc/nginx/sites-enabled/api-saude-node-lab
```

Valide a configuração. Se o teste der certo, recarregue o Nginx.

```bash
sudo nginx -t
```

```bash
sudo systemctl reload nginx
```

No Termux, fora da sessão SSH, confira se o endereço público já responde `200 OK` por HTTP.

```bash
curl -i http://lab.rasoftware.com.br/health
```

[Configuração do proxy Nginx](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass) · [Plugin Nginx do Certbot no Ubuntu](https://packages.ubuntu.com/noble/python3-certbot-nginx)

## 4. Repetir a emissão em modo de teste

De volta à VPS, peça ao Certbot para validar o subdomínio no ambiente de teste.

```bash
sudo certbot certonly --nginx --dry-run -d lab.rasoftware.com.br
```

`certonly` seleciona a etapa de emissão, `--nginx` usa o Nginx para a validação, `--dry-run` usa o ambiente de teste e descarta o certificado de teste, e `-d` passa o nome que será validado. O teste pode recarregar o Nginx para ativar e depois remover a configuração temporária. Use o mesmo comando para repetir o exercício com o mesmo subdomínio. Se der erro, confira primeiro se o `curl` externo da etapa anterior funciona. O desafio HTTP-01 usa a porta `80`.

[Ambiente de teste do Let's Encrypt](https://letsencrypt.org/docs/staging-environment/) · [Desafio HTTP-01](https://letsencrypt.org/docs/challenge-types/) · [Opções do Certbot](https://eff-certbot.readthedocs.io/en/stable/using.html)

## 5. Emitir o certificado real e testar o HTTPS

Com o teste aprovado, use o Certbot para emitir o certificado real e configurar o Nginx para servir HTTPS.

```bash
sudo certbot --nginx -d lab.rasoftware.com.br
```

No Termux, fora da sessão SSH, faça o teste pela porta HTTPS padrão `443`.

```bash
curl -i https://lab.rasoftware.com.br/health
```

O esperado é uma conexão TLS aceita pelo `curl`, seguida de status `200` e `{"status":"ok"}`. Para testar depois a renovação do certificado instalado, rode na VPS:

```bash
sudo certbot renew --dry-run
```

O certificado e a chave privada gerados pelo Certbot ficam na VPS. O repositório recebe este roteiro e a configuração de exemplo acima.

[Guia do Certbot](https://eff-certbot.readthedocs.io/en/stable/using.html)
