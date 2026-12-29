/* ============================================================
   Gincana Revellion — catálogo de jogos e pontuações
   (o bloco JOGOS abaixo é JSON válido; o catálogo oficial fica no Supabase)
   ============================================================ */
(function (global) {
  'use strict';

  const JOGOS = [
    {
      "id": "danca",
      "nome": "Dança das Cadeiras",
      "icone": "🪑",
      "formulario": "colocacao",
      "resumo": "Participação 5 · 1º 50 · 2º 25 · 3º 15",
      "regras": [
        "Participação: 5 pontos.",
        "1º lugar: 50 pontos.",
        "2º lugar: 25 pontos.",
        "3º lugar: 15 pontos."
      ],
      "config": {
        "participacao": 5,
        "colocacao": {
          "1": 50,
          "2": 25,
          "3": 15
        }
      }
    },
    {
      "id": "bexigas",
      "nome": "Bexigas na Barriga",
      "icone": "🎈",
      "formulario": "colocacao",
      "resumo": "Participação 5 · 1º 50 · 2º 25 · 3º 15 · apostas",
      "regras": [
        "Participação: 5 pontos.",
        "1º lugar: 50 pontos.",
        "2º lugar: 25 pontos.",
        "3º lugar: 15 pontos.",
        "Quem não participar pode apostar em um participante.",
        "A pontuação das apostas é configurável pelo administrador."
      ],
      "config": {
        "participacao": 5,
        "colocacao": {
          "1": 50,
          "2": 25,
          "3": 15
        },
        "apostas": "bexigas"
      }
    },
    {
      "id": "torta",
      "nome": "Torta na Cara",
      "icone": "🥧",
      "formulario": "acertos",
      "resumo": "Participação 10 · cada acerto 10",
      "regras": [
        "Participação: 10 pontos.",
        "Cada resposta correta: 10 pontos.",
        "O administrador registra os acertos e o sistema calcula a pontuação."
      ],
      "config": {
        "participacao": 10,
        "acerto": 10
      }
    },
    {
      "id": "bexiga-estourar",
      "nome": "Responda Antes da Bexiga Estourar",
      "icone": "⏱️",
      "formulario": "acertos",
      "resumo": "Participação 10 · cada acerto 10",
      "regras": [
        "Participação: 10 pontos.",
        "Cada resposta correta: 10 pontos.",
        "O administrador registra os acertos e o sistema calcula a pontuação."
      ],
      "config": {
        "participacao": 10,
        "acerto": 10
      }
    },
    {
      "id": "panetone",
      "nome": "Acerte o Panetone no Quadrado",
      "icone": "🍞",
      "formulario": "panetone",
      "resumo": "Participação 5 · 1º 70 · muito perto 15",
      "regras": [
        "Participação: 5 pontos.",
        "1º lugar: 70 pontos.",
        "Muito perto: 15 pontos."
      ],
      "config": {
        "participacao": 5,
        "primeiro": 70,
        "perto": 15
      }
    },
    {
      "id": "karaoke",
      "nome": "Karaokê",
      "icone": "🎤",
      "formulario": "dupla",
      "resumo": "Melhor dupla: 50 pontos para cada integrante",
      "regras": [
        "Melhor dupla: 50 pontos para cada integrante.",
        "O sistema permite cadastrar os dois integrantes da dupla vencedora."
      ],
      "config": {
        "pontos": 50
      }
    },
    {
      "id": "paredao",
      "nome": "Paredão da Louça",
      "icone": "🍽️",
      "formulario": "sorteio",
      "resumo": "Sorteado recebe 25 pontos",
      "regras": [
        "A pessoa sorteada recebe 25 pontos."
      ],
      "config": {
        "pontos": 25
      }
    },
    {
      "id": "bozo",
      "nome": "Bozó",
      "icone": "🎲",
      "formulario": "bozo",
      "resumo": "1º 50 · 2º 25 · 3º 15 · individual ou duplas",
      "regras": [
        "Pode ser disputado individualmente ou em duplas.",
        "1º lugar: 50 pontos.",
        "2º lugar: 25 pontos.",
        "3º lugar: 15 pontos.",
        "Em duplas, cada integrante recebe a pontuação definida para a colocação da equipe."
      ],
      "config": {
        "colocacao": {
          "1": 50,
          "2": 25,
          "3": 15
        }
      }
    },
    {
      "id": "batida",
      "nome": "Desafio da Batida",
      "icone": "🥁",
      "formulario": "batida",
      "resumo": "Quem acertar recebe 30 pontos",
      "regras": [
        "Quem acertar recebe 30 pontos.",
        "A dinâmica deve ser descrita pelo administrador antes do registro dos resultados."
      ],
      "config": {
        "pontos": 30
      }
    },
    {
      "id": "bingo",
      "nome": "Bingo",
      "icone": "🎟️",
      "formulario": "bingo",
      "resumo": "Bingo 50 · linhas 25 · uma premiação por pessoa",
      "regras": [
        "Primeiro bingo completo: 50 pontos.",
        "Primeira cartela com linha vertical: 25 pontos.",
        "Primeira cartela com linha horizontal: 25 pontos.",
        "Primeira cartela com linha cruzada: 25 pontos.",
        "Cada participante recebe apenas uma premiação por bingo.",
        "Prêmios materiais são registrados separadamente dos pontos."
      ],
      "config": {
        "categorias": [
          {
            "id": "completo",
            "nome": "Bingo completo",
            "pontos": 50
          },
          {
            "id": "vertical",
            "nome": "Linha vertical",
            "pontos": 25
          },
          {
            "id": "horizontal",
            "nome": "Linha horizontal",
            "pontos": 25
          },
          {
            "id": "cruzada",
            "nome": "Linha cruzada",
            "pontos": 25
          }
        ]
      }
    },
    {
      "id": "volei",
      "nome": "Campeonato de Vôlei",
      "icone": "🏐",
      "formulario": "volei",
      "resumo": "1º 100 · 2º 50 · aposta no vencedor 50",
      "regras": [
        "1º lugar: 100 pontos.",
        "2º lugar: 50 pontos.",
        "Quem não participar pode apostar em um dos times.",
        "Quem apostar no time vencedor recebe 50 pontos (metade da pontuação do 1º lugar).",
        "Quem apostar no time perdedor não recebe pontos pela aposta."
      ],
      "config": {
        "colocacao": {
          "1": 100,
          "2": 50
        },
        "aposta": 50
      }
    },
    {
      "id": "chupa",
      "nome": "Chupa o Pirulito, Cheira o Limão",
      "icone": "🍭",
      "formulario": "colocacao",
      "resumo": "Participação 10 · 1º 50 · 2º 25 · 3º 15",
      "regras": [
        "Participação: 10 pontos.",
        "1º lugar: 50 pontos.",
        "2º lugar: 25 pontos.",
        "3º lugar: 15 pontos."
      ],
      "config": {
        "participacao": 10,
        "colocacao": {
          "1": 50,
          "2": 25,
          "3": 15
        }
      }
    }
  ];

  global.JOGOS = JOGOS;
  global.buscarJogo = function (id) { return JOGOS.find(j => j.id === id) || null; };
})(typeof window !== 'undefined' ? window : globalThis);
