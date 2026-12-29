# Sistema de Pontuação — Gincana de Fim de Ano em Família

Sistema web para gerenciar a gincana familiar: cadastro de participantes, registro de resultados dos jogos, cálculo de pontuações, ranking ao vivo, painel administrativo e histórico completo.

O site funciona de duas formas:

- **Com o servidor local (`servidor.py`)**: os dados ficam salvos no computador e todos os aparelhos conectados à mesma rede Wi-Fi veem as mesmas informações em tempo real. É o modo necessário para os avisos automáticos no WhatsApp.
- **Sem o servidor (site estático, GitHub Pages ou arquivo local)**: os dados ficam apenas no navegador de cada aparelho (`localStorage`), sem sincronização e sem WhatsApp.

## Sumário

- [1. Objetivo](#1-objetivo)
- [2. Identidade Visual](#2-identidade-visual)
- [3. Cadastro de Participantes](#3-cadastro-de-participantes)
- [4. Jogos e Pontuação](#4-jogos-e-pontuação)
- [5. Regras Gerais de Pontuação](#5-regras-gerais-de-pontuação)
- [6. Painel Administrativo](#6-painel-administrativo)
- [7. Ranking](#7-ranking)
- [8. Página Inicial e Divulgação do Pódio](#8-página-inicial-e-divulgação-do-pódio)
- [9. Servidor local — dados compartilhados](#9-servidor-local--dados-compartilhados)
- [10. Avisos de ranking no WhatsApp](#10-avisos-de-ranking-no-whatsapp)

---

## 1. Objetivo

Desenvolver um sistema web para gerenciar a gincana familiar, permitindo cadastrar participantes, registrar resultados dos jogos, calcular pontuações, acompanhar o ranking e consultar o histórico completo.

O vencedor geral será o participante que terminar a competição com a maior quantidade de pontos individuais.

O sistema deverá funcionar em computadores e celulares, com uma interface moderna, intuitiva e responsiva.

---

## 2. Identidade Visual

Utilizar o arquivo **`img1revellion.png`** como referência principal para a identidade visual do sistema.

Seguir como referência:

- Paleta de cores (grafite, rosa, amarelo e ciano).
- Combinações de cores.
- Estilo gráfico e faixas triangulares decorativas.
- Tipografia (Anton e Poppins).
- Elementos decorativos.
- Clima visual e estética geral.

A identidade visual deverá ser consistente em todas as páginas: início, ranking, participantes, jogos e painel administrativo.

Não utilizar uma paleta aleatória ou um tema genérico. As cores complementares deverão harmonizar com a imagem de referência.

Garantir contraste e legibilidade em textos, botões e tabelas.

> **IMPORTANTE:** o arquivo `img1revellion.png` deverá estar disponível no repositório do projeto, mantendo exatamente esse nome.

---

## 3. Cadastro de Participantes

O sistema deverá começar com os seguintes participantes:

| Participante | Categoria |
|---|---|
| Alice | Criança |
| Aldeir | Adulto |
| Ana | Adulto |
| Ana Cláudia | Adulto |
| Augusto | Criança |
| Aurora | Criança |
| Cláudio | Adulto |
| Denise | Adulto |
| Ene | Adulto |
| Gesiel | Adulto |
| Gilberto | Adulto |
| Guilherme | Adulto |
| Gustavo | Adulto |
| Hugo | Adulto |
| Luciana | Adulto |
| Natália | Adulto |
| Neia | Adulto |
| Oseas | Adulto |
| Queila | Adulto |
| Robson | Adulto |
| Stephanny | Adulto |
| Suliane | Adulto |
| Théo | Criança |
| Uderson | Adulto |
| William | Adulto |
| Yasmin | Adulto |
| Zefinha | Adulto |

**Total:** 27 participantes, sendo 23 adultos e 4 crianças.

### Regras do cadastro

- Todo participante começa com 0 pontos.
- Cada participante deverá possuir um identificador único.
- Os nomes deverão aparecer em ordem alfabética nas telas de cadastro e seleção.
- Não permitir cadastros duplicados.
- O administrador poderá adicionar, editar ou desativar participantes.
- Cada participante deverá possuir nome, categoria e pontuação atual.
- Participantes desativados continuarão aparecendo no histórico, mas não poderão participar de novas movimentações.

---

## 4. Jogos e Pontuação

> Os pontos de participação são **ACUMULATIVOS**: deverão ser somados aos pontos obtidos por colocação ou desempenho.

### 4.1. Dança das Cadeiras

| Item | Pontos |
|---|---:|
| Participação | 5 |
| 1º lugar | 50 |
| 2º lugar | 25 |
| 3º lugar | 15 |

### 4.2. Tirar as Bexigas da Barriga sem as Mãos

A maioria dos participantes será composta por homens.

Pessoas que não participarem poderão apostar em um participante.

| Item | Pontos |
|---|---:|
| Participação | 5 |
| 1º lugar | 50 |
| 2º lugar | 25 |
| 3º lugar | 15 |

- O sistema deverá permitir registrar quem apostou em cada participante.
- A pontuação das apostas deverá ser configurável pelo administrador, pois o valor ainda precisa ser definido.

### 4.3. Torta na Cara

| Item | Pontos |
|---|---:|
| Participação | 10 |
| Cada resposta correta | 10 |

O administrador registra os acertos e o sistema calcula a pontuação.

### 4.4. Responda Antes da Bexiga Estourar

| Item | Pontos |
|---|---:|
| Participação | 10 |
| Cada resposta correta | 10 |

O administrador registra os acertos e o sistema calcula a pontuação.

### 4.5. Acerte o Panetone no Quadrado

| Item | Pontos |
|---|---:|
| Participação | 5 |
| 1º lugar | 70 |
| Muito perto | 15 |

### 4.6. Karaokê

- Melhor dupla: **50 pontos** para cada integrante.
- O sistema deverá permitir cadastrar os dois integrantes da dupla vencedora.

### 4.7. Paredão da Louça

- A pessoa sorteada recebe **25 pontos**.

### 4.8. Bozó

Pode ser disputado individualmente ou em duplas.

| Item | Pontos |
|---|---:|
| 1º lugar | 50 |
| 2º lugar | 25 |
| 3º lugar | 15 |

- Em duplas, cada integrante recebe a pontuação definida para a colocação da equipe.

### 4.9. Desafio da Batida

- Quem acertar recebe **30 pontos**.
- A dinâmica exata deverá ser configurada ou descrita pelo administrador antes do registro dos resultados.

### 4.10. Bingo

Premiações em pontos:

| Categoria | Pontos |
|---|---:|
| Primeiro bingo completo | 50 |
| Primeira cartela com linha vertical | 25 |
| Primeira cartela com linha horizontal | 25 |
| Primeira cartela com linha cruzada | 25 |

Regras:

- Cada participante poderá receber apenas uma premiação de pontuação no bingo.
- Depois de receber uma premiação, não poderá ganhar outra categoria de pontos no mesmo bingo.
- O sistema deverá impedir automaticamente uma segunda premiação para a mesma pessoa.
- Prêmios materiais deverão ser registrados separadamente dos pontos.

### 4.11. Campeonato de Vôlei

| Item | Pontos |
|---|---:|
| 1º lugar | 100 |
| 2º lugar | 50 |

- Quem não participar poderá apostar em um dos times.
- Quem apostar no time vencedor recebe **50 pontos**, equivalentes à metade da pontuação do primeiro lugar.
- Quem apostar no time perdedor não recebe pontos pela aposta.
- O sistema deverá permitir cadastrar times, integrantes e apostas.

### 4.12. Chupa o Pirulito, Cheira o Limão

| Item | Pontos |
|---|---:|
| Participação | 10 |
| 1º lugar | 50 |
| 2º lugar | 25 |
| 3º lugar | 15 |

---

## 5. Regras Gerais de Pontuação

- Pontos de participação são somados aos pontos de colocação.
- Pontos por respostas corretas são somados ao saldo existente.
- Pontos de apostas, quando aplicáveis, são registrados separadamente e adicionados ao saldo.
- O participante poderá acumular pontos em diferentes jogos.
- Todo lançamento deverá estar associado a um participante ou equipe.
- Correções administrativas exigem justificativa.
- Cada lançamento deverá gerar um registro no histórico.
- O sistema deverá evitar lançamentos duplicados acidentais.

---

## 6. Painel Administrativo

O painel administrativo (`admin.html`) exige autenticação própria com palavra-chave e permite:

- Visualizar participantes, categorias e pontuações.
- Adicionar, editar e desativar participantes.
- Registrar resultados dos jogos.
- Adicionar ou corrigir pontos, sempre com justificativa.
- Adicionar brincadeiras (jogos), eliminar brincadeiras existentes e restaurar o catálogo padrão.
- Consultar o histórico global e individual.
- Encerrar a competição.
- Alterar a palavra-chave administrativa (armazenada com hash PBKDF2-SHA256, nunca em texto puro).
- Definir e registrar decisões de desempate.
- Controlar a divulgação animada do pódio.
- Configurar os avisos automáticos de ranking no WhatsApp (data, intervalo, horário de silêncio, telefone e chave do CallMeBot), com botão de mensagem de teste.

As ações administrativas importantes deverão ser registradas com data, horário e identificação do administrador.

No primeiro acesso com o servidor local, o painel pede para criar a palavra-chave administrativa.

### Esqueci a palavra-chave administrativa

A palavra-chave é guardada apenas como hash (não é possível "ver" a atual). Para redefinir, com acesso ao computador do servidor:

1. Feche a janela preta do servidor (`iniciar-servidor.bat`).
2. Dê duplo clique em **`redefinir-senha.bat`**.
3. Digite a nova palavra-chave (mínimo 6 caracteres) ou pressione **Enter** para usar `backinblack`.
4. Abra o servidor novamente e entre no painel com a nova palavra-chave.

Pelo Prompt de Comando: `py servidor.py --redefinir-senha "novasenha"` (ou `py servidor.py --redefinir-senha`, sem valor, para digitar duas vezes com confirmação). A redefinição não apaga pontos, participantes, brincadeiras nem configurações do WhatsApp.

---

## 7. Ranking

O painel de ranking deverá ser uma tabela simples com **exatamente duas colunas**:

**JOGADOR | PONTOS**

Exemplo:

| Jogador | Pontos |
|---|---:|
| Participante A | 120 |
| Participante B | 95 |
| Participante C | 70 |

Regras:

- Ordenar automaticamente do maior número de pontos para o menor.
- Atualizar a tabela sempre que houver alteração válida na pontuação (com o servidor local, em todos os aparelhos em poucos segundos).
- Exibir os nomes reais, sem efeito glitch ou censura, tanto nas páginas públicas quanto no painel administrativo.
- Destacar visualmente os três primeiros colocados.
- Não adicionar colunas de categoria, posição ou outras informações à tabela principal.
- Em caso de empate, o administrador decide a classificação e registra a justificativa.
- A tabela deverá ser legível em telas pequenas e possuir adaptação responsiva.

---

## 8. Página Inicial e Divulgação do Pódio

- A página inicial mostra uma prévia do ranking com os nomes reais dos participantes (destaque para o top 3), sem efeito glitch.
- Números gerais da gincana: participantes ativos, pontos distribuídos e brincadeiras.
- **Animação de divulgação do pódio**: revela os três primeiros colocados da pontuação total, nesta ordem:
  1. Primeiro, o 3º lugar.
  2. Depois, o 2º lugar.
  3. Por último, o 1º lugar.
- O botão do pódio só é liberado para os visitantes depois que o administrador libera o pódio no painel.

---

## 9. Servidor local — dados compartilhados

O `servidor.py` serve o site da pasta `pontuacao/` e guarda os dados em `dados/dados.json`, para que celular, tablet e computador vejam a mesma pontuação.

### 9.1. O que é preciso no computador (Windows)

1. Instalar o **Python 3** (https://www.python.org/downloads/), marcando na primeira tela a opção **“Add Python to PATH”**.
2. Manter na mesma pasta os arquivos `servidor.py`, `iniciar-servidor.bat` e a pasta `pontuacao/`.

### 9.2. Ligar o servidor

1. Dê **duplo clique em `iniciar-servidor.bat`**.
2. Vai abrir uma janela preta com o endereço do site, por exemplo:
   - `http://localhost:8080/` (neste computador)
   - `http://192.168.0.10:8080/` (na rede local)
   - `http://192.168.0.10:8080/admin.html` (painel administrativo)
3. **Deixe essa janela aberta** enquanto a gincana estiver rodando. Para desligar, feche a janela ou aperte `Ctrl+C`.
4. Se a porta 8080 estiver ocupada, abra o Prompt de Comando na pasta do projeto e rode:
   `py servidor.py --porta 8090` (ou edite o atalho para `iniciar-servidor.bat --porta 8090`).

### 9.3. Descobrir o IP do computador

1. No menu Iniciar, digite `cmd` e abra o **Prompt de Comando**.
2. Digite `ipconfig` e aperte Enter.
3. Anote o **Endereço IPv4** do adaptador de rede que está em uso (algo como `192.168.0.10`).
4. O próprio `servidor.py` também mostra esse endereço ao iniciar.

### 9.4. Liberar o firewall do Windows

Na primeira vez que o servidor abrir, o Windows pode perguntar se deve permitir o acesso à rede. Marque **Redes privadas** e clique em **Permitir acesso**. Se a janela não aparecer:

1. Abra **Firewall do Windows Defender** → **Permitir um aplicativo ou recurso pelo Firewall do Windows Defender**.
2. Clique em **Alterar configurações** → **Permitir outro aplicativo…**
3. Selecione o Python (ou o `servidor.py`) e marque **Privada**.

### 9.5. Acessar pelo celular/tablet

1. Conecte o celular/tablet no **mesmo Wi-Fi** do computador.
2. Abra o navegador e digite `http://IP-DO-PC:8080/` (ex.: `http://192.168.0.10:8080/`).
3. Para o painel administrativo: `http://IP-DO-PC:8080/admin.html`.

### 9.6. Como os dados sincronizam

- Toda alteração feita no painel administrativo é enviada ao servidor na hora e gravada em `dados/dados.json`.
- Os demais aparelhos consultam o servidor a cada ~3 segundos (e ao voltar para a aba), então o ranking e as páginas atualizam sozinhos.
- Se duas pessoas editarem ao mesmo tempo, o servidor avisa que os dados mudaram em outro aparelho e recarrega o estado mais recente.
- Ao reiniciar o computador ou o servidor, tudo continua salvo em `dados/dados.json`.
- **Backup:** copie a pasta `dados/` (ou só o `dados.json`) de vez em quando. O servidor mantém ainda uma cópia automática em `dados/dados.json.bak`.
- Essa pasta `dados/` não vai para o GitHub (contém o hash da senha e a chave do WhatsApp). O GitHub Pages continua funcionando apenas como site estático, em modo local por aparelho, sem sincronização e sem WhatsApp.

### 9.7. Testes e logs (opcional)

- `py servidor.py --help` mostra as opções (`--porta`, `--host`, `--dados`).
- Para ver cada requisição no console: defina a variável de ambiente `REVELLION_LOG=1`.

### 9.8. Acessar de fora de casa (outra rede, 4G, viagem)

O acesso normal (`http://IP-DO-PC:8080`) só funciona na mesma rede Wi-Fi. Para deixar o computador em casa ligado e acessar de outro lugar, o PC precisa continuar **ligado, com internet e sem dormir**, e é preciso criar um caminho até ele. A forma mais fácil é um túnel gratuito do Cloudflare (não precisa mexer no roteador nem ter IP fixo).

#### Opção A — Túnel Cloudflare (mais fácil, recomendada)

1. No computador de casa, dê duplo clique em **`iniciar-tunel.bat`**.
   - Na primeira vez ele baixa automaticamente o `cloudflared` para a pasta `ferramentas/`. Se o download falhar, baixe manualmente o `cloudflared-windows-amd64.exe` em https://github.com/cloudflare/cloudflared/releases/latest, salve em `ferramentas\cloudflared.exe` e rode o `.bat` de novo.
2. Na janela preta vai aparecer um endereço parecido com `https://alguma-coisa-trycloudflare.com`.
   - Site: `https://alguma-coisa-trycloudflare.com/`
   - Painel admin: `https://alguma-coisa-trycloudflare.com/admin.html`
3. Deixe essa janela aberta (e o PC ligado) enquanto estiver fora. **Feche a janela para encerrar o acesso.**
4. Abra o link no celular/notebook em qualquer lugar (inclusive no 4G). Os dados continuam sendo os mesmos de casa, salvos em `dados/dados.json`; o WhatsApp automático também continua funcionando.
5. **Atenção:** o endereço do túnel rápido muda cada vez que o `.bat` é aberto. Se quiser um endereço fixo, use a Opção B (Tailscale) ou crie um túnel nomeado do Cloudflare com domínio próprio (mais avançado).
6. O site fica acessível pela internet, então use uma palavra-chave administrativa difícil de adivinhar e não divulgue o link do admin (o endereço aleatório já é difícil de descobrir).
7. Se o Windows dormir, o acesso cai. Desative a suspensão automática nas configurações de energia do PC.

No Prompt de Comando, o equivalente é: `py servidor.py` (em uma janela) e `ferramentas\cloudflared.exe tunnel --url http://127.0.0.1:8080` (em outra).

#### Opção B — Tailscale (endereço fixo e privado, sem expor na internet)

1. Crie uma conta gratuita em https://tailscale.com e instale o Tailscale no computador de casa.
2. Instale também o Tailscale no celular/notebook que vai acessar de fora e entre com a mesma conta.
3. No computador, rode normalmente o `iniciar-servidor.bat`.
4. No celular/notebook, abra o endereço do PC da rede Tailscale (começa com `100.`, ex.: `http://100.64.0.10:8080/` para o site e `http://100.64.0.10:8080/admin.html` para o admin).
5. Só aparelhos da sua conta Tailscale conseguem acessar; o IP não muda e não é preciso abrir portas no roteador. O servidor precisa continuar ligado em casa.

#### Opção C — Liberar direto no roteador (não recomendado)

Fazer redirecionamento de porta no roteador (porta 8080 para o IP local do PC) só funciona se a operadora fornecer IP público de verdade — muitas conexões usam CGNAT e não funcionam. Além disso o acesso seria por `http://` sem criptografia, inadequado para usar pela internet. Prefira a Opção A ou B.

---

## 10. Avisos de ranking no WhatsApp

No dia configurado (padrão: **1º de janeiro**, ex.: `2027-01-01`), o servidor envia automaticamente para o WhatsApp do administrador uma mensagem com o **top 5 do ranking**, em intervalos regulares (padrão: **a cada 90 minutos**), sem enviar durante a madrugada (padrão: silêncio das **00:00 às 08:00**). Todos esses valores podem ser alterados no painel administrativo.

### 10.1. Ativar o CallMeBot (uma vez, no celular do administrador)

1. Salve nos contatos o número **+34 644 51 95 23** (CallMeBot).
2. Abra o WhatsApp e envie para esse contato a mensagem:
   `I allow callmebot to send me messages`
3. Aguarde a resposta: o CallMeBot envia uma **API key** (uma sequência de letras e números). Guarde essa chave.
4. Se depois de alguns minutos não chegar a resposta, envie novamente `I allow callmebot to send me messages` e aguarde até ~2 minutos.

### 10.2. Configurar no painel administrativo

1. Abra `admin.html` (pelo servidor: `http://IP-DO-PC:8080/admin.html`) e entre com a palavra-chave.
2. Vá na aba **Configurações** → seção **Avisos do WhatsApp**.
3. Preencha:
   - **Telefone**: número com DDI + DDD + número, só dígitos (ex.: `5564999999999`).
   - **Chave da API do CallMeBot**: cole a chave recebida no WhatsApp.
   - **Data do envio**: padrão `01/01/2027` (o dia em que os avisos começam).
   - **Intervalo entre mensagens (minutos)**: padrão `90` (mínimo 10, máximo 1440).
   - **Silêncio — início / fim**: padrão `00:00` e `08:00`. Exemplo para só enviar das 08:00 às 23:00: início `23:00`, fim `08:00`. Início igual ao fim = sem silêncio.
   - Marque **Ativar envio automático**.
4. Clique em **Salvar configurações do WhatsApp**.
5. Clique em **Enviar mensagem de teste** para confirmar que chega no seu WhatsApp. O status (último envio, último erro) aparece logo abaixo.

### 10.3. Como funciona o envio automático

- O servidor verifica a cada 15 segundos se está na data configurada, fora do horário de silêncio e se já passou o intervalo desde a última tentativa; se estiver tudo certo, envia o top 5 (🥇🥈🥉 + 4º e 5º) com data e hora.
- Para os avisos funcionarem no dia, o **computador precisa estar ligado, com internet, e o `servidor.py` aberto** (evite que o PC durma).
- A chave do CallMeBot fica gravada somente no `dados/dados.json` do servidor; ela não aparece no site nem no `/api/estado`.
- Se o envio falhar (internet fora, chave inválida etc.), o erro fica registrado no painel e o servidor tenta de novo depois do intervalo; os horários de tentativa são salvos no `dados.json`, evitando mensagens duplicadas mesmo se o servidor reiniciar.
- Para mudar o dia, basta alterar a data no painel; os horários de tentativa são reiniciados.
- Sem o servidor (GitHub Pages), a seção do WhatsApp aparece desabilitada com um aviso, pois o navegador não pode enviar mensagens sozinho.
