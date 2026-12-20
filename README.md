# Sistema de Pontuação — Gincana de Fim de Ano em Família

Sistema web para gerenciar a gincana familiar: cadastro de participantes, registro de resultados dos jogos, cálculo de pontuações, ranking, transferência de pontos e histórico completo.

## Sumário

- [1. Objetivo](#1-objetivo)
- [2. Identidade Visual](#2-identidade-visual)
- [3. Cadastro de Participantes](#3-cadastro-de-participantes)
- [4. Jogos e Pontuação](#4-jogos-e-pontuação)
- [5. Regras Gerais de Pontuação](#5-regras-gerais-de-pontuação)
- [6. Transferência de Pontos](#6-transferência-de-pontos)
- [7. Painel Administrativo](#7-painel-administrativo)
- [8. Ranking](#8-ranking)
- [9. Página Inicial e Divulgação do Pódio](#9-página-inicial-e-divulgação-do-pódio)

---

## 1. Objetivo

Desenvolver um sistema web para gerenciar a gincana familiar, permitindo cadastrar participantes, registrar resultados dos jogos, calcular pontuações, acompanhar o ranking, realizar transferências de pontos e consultar o histórico completo.

O vencedor geral será o participante que terminar a competição com a maior quantidade de pontos individuais.

O sistema deverá funcionar em computadores e celulares, com uma interface moderna, intuitiva e responsiva.

---

## 2. Identidade Visual

Utilizar o arquivo **`img1revellion.png`** como referência principal para a identidade visual do sistema.

Seguir como referência:

- Paleta de cores.
- Combinações de cores.
- Estilo gráfico.
- Tipografia.
- Elementos decorativos.
- Clima visual e estética geral.

A identidade visual deverá ser consistente em todas as páginas: início, ranking, participantes, jogos, transferências e painel administrativo.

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

## 6. Transferência de Pontos

Qualquer participante poderá transferir pontos para qualquer outro participante, independentemente da categoria.

### Funcionamento

1. O remetente escolhe o destinatário.
2. Informa a quantidade de pontos.
3. O sistema calcula a taxa e mostra o valor líquido que será recebido.
4. O administrador, presente no momento, informa a palavra-chave administrativa na própria página de transferências.
5. Conferida a palavra-chave, a transferência é liberada na hora, sem fila de aprovação: o sistema debita o valor integral do remetente e credita o valor líquido ao destinatário.

### Taxas

A taxa depende da categoria de quem envia:

| Categoria do remetente | Destinatário recebe | Retirado de circulação |
|---|---:|---:|
| Adulto | 75% | 25% |
| Criança | 80% | 20% |

**Exemplos:**

| Remetente | Valor enviado | Taxa | Destinatário recebe |
|---|---:|---:|---:|
| Adulto | 100 | 25 | 75 |
| Criança | 100 | 20 | 80 |

Os pontos descontados como taxa são retirados definitivamente de circulação. Não vão para outro participante nem para uma conta do sistema.

### Validações e segurança

- Não permitir transferir mais pontos do que o saldo disponível.
- Não permitir saldo negativo.
- O destinatário deve ser outro participante cadastrado e ativo.
- Toda transferência exige a palavra-chave administrativa correta para ser liberada.
- A transferência é processada imediatamente após a conferência da palavra-chave; não existe fila de aprovação ou rejeição.
- Cada transferência é processada uma única vez e não pode ser aplicada novamente.
- O histórico mantém o registro completo de todas as transferências realizadas.
- A palavra-chave administrativa poderá ser alterada pelo administrador.
- A palavra-chave não deve ser exposta no código-fonte nem armazenada em texto puro. Utilizar autenticação segura e armazenamento protegido de credenciais.

### Histórico de cada transferência

Registrar:

- Remetente.
- Destinatário.
- Valor enviado.
- Taxa descontada.
- Valor recebido.
- Data e horário.
- Status da transferência.
- Administrador responsável pela liberação (validação da palavra-chave).

---

## 7. Painel Administrativo

O painel administrativo deverá exigir autenticação própria e permitir:

- Visualizar participantes, categorias e pontuações.
- Adicionar, editar e desativar participantes.
- Registrar resultados dos jogos.
- Adicionar ou corrigir pontos, sempre com justificativa.
- Consultar as transferências realizadas (registro somente leitura, sem fila de aprovação).
- Adicionar brincadeiras (jogos), eliminar brincadeiras existentes e restaurar o catálogo padrão.
- Consultar o histórico global e individual.
- Encerrar a competição.
- Alterar a palavra-chave usada na autorização das transferências.
- Definir e registrar decisões de desempate.
- Controlar a divulgação animada do pódio.
- Liberar ou bloquear a exibição pública do ranking total.

As ações administrativas importantes deverão ser registradas com data, horário e identificação do administrador.

---

## 8. Ranking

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
- Atualizar a tabela sempre que houver alteração válida na pontuação.
- Exibir os nomes normalmente no painel administrativo.
- O administrador sempre vê o ranking completo e normal, com ou sem liberação pública.
- A exibição pública do ranking total é controlada pelo administrador. Enquanto bloqueada, os nomes aparecem com efeito glitch e a página informa que o ranking aguarda liberação.
- Não adicionar colunas de categoria, posição ou outras informações à tabela principal.
- Em caso de empate, o administrador decide a classificação e registra a justificativa.
- A tabela deverá ser legível em telas pequenas e possuir adaptação responsiva.

---

## 9. Página Inicial e Divulgação do Pódio

### 9.1. Efeito visual nos nomes dos jogadores

Na página inicial pública, os nomes dos jogadores deverão aparecer visualmente censurados ou com um efeito de falha digital (**glitch**), como se as letras estivessem embaralhadas, corrompidas ou parcialmente ocultas.

O efeito poderá utilizar:

- Letras embaralhadas.
- Pequenas distorções.
- Caracteres substituídos temporariamente.
- Efeito de interferência digital.
- Animações rápidas de falha.

Regras:

- O efeito deve ser apenas visual, sem alterar o nome verdadeiro armazenado.
- O nome real deverá continuar disponível para o sistema.
- No painel administrativo, os nomes deverão aparecer normalmente, sem censura.
- A censura deverá ser aplicada somente à apresentação pública da página inicial.
- Não aplicar o efeito aos pontos ou valores numéricos.
- O efeito não poderá prejudicar a navegação ou a leitura de informações essenciais.

### 9.2. Animação de divulgação do 1º, 2º e 3º lugar

Criar uma animação especial para revelar os três primeiros colocados da pontuação total da gincana.

A animação deverá apresentar:

1. Primeiro, o 3º lugar.
2. Depois, o 2º lugar.
3. Por último, o 1º lugar.
