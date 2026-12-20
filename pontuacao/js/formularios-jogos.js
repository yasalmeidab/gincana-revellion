/* ============================================================
   Gincana Revellion — formulários de registro dos jogos
   ============================================================ */
(function (global) {
  'use strict';

  const Store = global.Store;
  const UI = global.UI;

  const esc = UI.esc;

  /* ------------------------------ peças reutilizáveis ------------------------------ */

  function listaAtivos() {
    return Store.listarParticipantes({ incluirInativos: false });
  }

  function opcoes(selecionado) {
    return '<option value="">Selecione...</option>' + listaAtivos().map(p =>
      '<option value="' + esc(p.id) + '"' + (p.id === selecionado ? ' selected' : '') + '>' + esc(p.nome) + '</option>'
    ).join('');
  }

  function chips(papel) {
    const lista = listaAtivos();
    if (!lista.length) return '<div class="dica dica--aviso">Nenhum participante ativo cadastrado.</div>';
    return '<div class="chips" data-papel="' + papel + '">' + lista.map(p =>
      '<label class="chip"><input type="checkbox" value="' + esc(p.id) + '"><span>' + esc(p.nome) + '</span></label>'
    ).join('') + '</div>';
  }

  function selectParticipante(papel, rotulo, atributos) {
    return '<label class="campo"><span class="campo__dica">' + esc(rotulo) + '</span>' +
      '<select data-papel="' + papel + '" ' + (atributos || '') + '>' + opcoes() + '</select></label>';
  }

  function linhaAposta(rotuloAlvo, opcoesAlvo) {
    return '<div class="linha-aposta">' +
      '<select data-apostador>' + opcoes() + '</select>' +
      '<span>apostou em</span>' +
      '<select data-alvo>' + opcoesAlvo + '</select>' +
      '<button class="btn btn--fantasma btn--mini" type="button" data-remover aria-label="Remover aposta">×</button>' +
    '</div>';
  }

  function blocoApostas(rotulo, opcoesAlvo) {
    return '<div class="campo">' +
      '<span class="campo__rotulo">' + esc(rotulo) + '</span>' +
      '<div data-papel="apostas">' + linhaAposta(null, opcoesAlvo) + '</div>' +
      '<div><button class="btn btn--fantasma btn--mini" type="button" data-add-aposta>+ Adicionar aposta</button></div>' +
    '</div>';
  }

  function agregador() {
    const mapa = new Map();
    return {
      add(id, pontos, motivo) {
        if (!id || !pontos) return;
        const atual = mapa.get(id) || { participanteId: id, pontos: 0, motivos: [] };
        atual.pontos += pontos;
        if (motivo && !atual.motivos.includes(motivo)) atual.motivos.push(motivo);
        mapa.set(id, atual);
      },
      lista() {
        return [...mapa.values()].map(x => ({
          participanteId: x.participanteId, pontos: x.pontos, motivo: x.motivos.join(' · ')
        }));
      },
      total() {
        return [...mapa.values()].reduce((soma, x) => soma + x.pontos, 0);
      }
    };
  }

  function lerApostas(raiz) {
    return [...raiz.querySelectorAll('[data-papel="apostas"] .linha-aposta')]
      .map(linha => ({
        apostadorId: linha.querySelector('[data-apostador]').value,
        alvoId: linha.querySelector('[data-alvo]').value
      }))
      .filter(a => a.apostadorId && a.alvoId);
  }

  function marcados(raiz, papel) {
    return [...raiz.querySelectorAll('[data-papel="' + papel + '"] input:checked')].map(i => i.value);
  }

  function unicos(ids, mensagem) {
    const vistos = new Set();
    ids.forEach(id => {
      if (vistos.has(id)) throw new Error(mensagem);
      vistos.add(id);
    });
    return ids;
  }

  /* ------------------------------ colocação ------------------------------ */

  function htmlColocacao(jogo) {
    const cfg = jogo.config;
    const participacao = Number(cfg.participacao) || 0;
    const colocacao = cfg.colocacao || {};
    const posicoes = Object.keys(colocacao).filter(pos => Number(colocacao[pos]) > 0).sort((a, b) => a - b);
    let html = '';

    if (participacao > 0) {
      html += '<div class="campo">' +
        '<span class="campo__rotulo">Quem participou · ' + participacao + ' pts cada</span>' +
        chips('participacao') +
      '</div>';
    }

    if (posicoes.length) {
      html += '<div class="campo"><span class="campo__rotulo">Colocação</span><div class="grade-3">' +
        posicoes.map(pos => selectParticipante('colocacao', pos + 'º lugar · ' + colocacao[pos] + ' pts', 'data-pos="' + pos + '"')).join('') +
      '</div></div>';
    }

    if (cfg.apostas === 'bexigas') {
      const pontos = Store.obterConfig().apostas.bexigas;
      html += blocoApostas(
        'Apostas · ' + pontos + ' pts para quem apostou no 1º lugar',
        opcoes()
      );
    }
    return html;
  }

  function coletarColocacao(jogo, raiz) {
    const agg = agregador();
    const cfg = jogo.config;
    const colocacao = cfg.colocacao || {};
    const participacao = marcados(raiz, 'participacao');
    const colocados = [...raiz.querySelectorAll('[data-papel="colocacao"]')]
      .map(select => ({ pos: Number(select.dataset.pos), id: select.value }))
      .filter(item => item.id);
    unicos(colocados.map(c => c.id), 'Um participante não pode ocupar duas colocações.');

    const pontosParticipacao = Number(cfg.participacao) || 0;
    if (pontosParticipacao > 0) {
      participacao.forEach(id => agg.add(id, pontosParticipacao, 'Participação'));
    }
    colocados.forEach(item => {
      const pontos = Number(colocacao[item.pos]) || 0;
      if (pontos > 0) agg.add(item.id, pontos, item.pos + 'º lugar');
    });

    let extras = { colocados: colocados.map(c => c.pos + ':' + c.id) };

    if (cfg.apostas === 'bexigas') {
      const vencedor = (colocados.find(c => c.pos === 1) || {}).id;
      const pontosAposta = Store.obterConfig().apostas.bexigas;
      const apostas = lerApostas(raiz);
      apostas.forEach(aposta => {
        if (vencedor && aposta.alvoId === vencedor) {
          agg.add(aposta.apostadorId, pontosAposta, 'Aposta no 1º lugar');
        }
      });
      extras.apostas = apostas;
    }

    return { lancamentos: agg.lista(), extras };
  }

  /* ------------------------------ livre ------------------------------ */

  function htmlLivre(jogo) {
    return '<div class="campo">' +
      '<span class="campo__rotulo">Quem pontua · ' + jogo.config.pontos + ' pts cada</span>' +
      chips('participacao') +
    '</div>';
  }

  function coletarLivre(jogo, raiz) {
    const ids = marcados(raiz, 'participacao');
    if (!ids.length) throw new Error('Selecione pelo menos um participante.');
    const agg = agregador();
    ids.forEach(id => agg.add(id, jogo.config.pontos, 'Pontuação da brincadeira'));
    return { lancamentos: agg.lista(), extras: null };
  }

  /* ------------------------------ acertos ------------------------------ */

  function htmlAcertos(jogo) {
    const cfg = jogo.config;
    return '<div class="campo">' +
      '<span class="campo__rotulo">Participação (' + cfg.participacao + ' pts) · acerto (' + cfg.acerto + ' pts cada)</span>' +
      '<div class="tabela-rolavel"><table class="tabela tabela--compacta">' +
        '<thead><tr><th>Participou</th><th>Participante</th><th class="num">Acertos</th></tr></thead><tbody>' +
        listaAtivos().map(p =>
          '<tr>' +
            '<td><input type="checkbox" data-participou value="' + esc(p.id) + '"></td>' +
            '<td>' + esc(p.nome) + '</td>' +
            '<td class="num"><input type="number" min="0" max="40" value="0" data-acertos="' + esc(p.id) + '" style="max-width:90px"></td>' +
          '</tr>'
        ).join('') +
      '</tbody></table></div>' +
    '</div>';
  }

  function coletarAcertos(jogo, raiz) {
    const agg = agregador();
    raiz.querySelectorAll('[data-acertos]').forEach(campo => {
      const id = campo.dataset.acertos;
      const acertos = Math.max(0, Math.round(Number(campo.value) || 0));
      const participou = !!raiz.querySelector('[data-participou][value="' + id + '"]:checked');
      if (participou || acertos > 0) agg.add(id, jogo.config.participacao, 'Participação');
      if (acertos > 0) agg.add(id, acertos * jogo.config.acerto, acertos + ' acerto(s)');
    });
    return { lancamentos: agg.lista(), extras: null };
  }

  /* ------------------------------ panetone ------------------------------ */

  function htmlPanetone(jogo) {
    const cfg = jogo.config;
    return '<div class="campo">' +
        '<span class="campo__rotulo">Quem participou · ' + cfg.participacao + ' pts cada</span>' +
        chips('participacao') +
      '</div>' +
      '<div class="campo">' + selectParticipante('primeiro', '1º lugar · ' + cfg.primeiro + ' pts') + '</div>' +
      '<div class="campo">' +
        '<span class="campo__rotulo">Muito perto · ' + cfg.perto + ' pts cada</span>' +
        chips('perto') +
      '</div>';
  }

  function coletarPanetone(jogo, raiz) {
    const agg = agregador();
    const participacao = marcados(raiz, 'participacao');
    const primeiro = raiz.querySelector('[data-papel="primeiro"]').value;
    const perto = marcados(raiz, 'perto');

    if (primeiro && perto.includes(primeiro)) {
      throw new Error('O 1º lugar não pode estar também na lista de "muito perto".');
    }

    participacao.forEach(id => agg.add(id, jogo.config.participacao, 'Participação'));
    if (primeiro) agg.add(primeiro, jogo.config.primeiro, '1º lugar');
    perto.forEach(id => agg.add(id, jogo.config.perto, 'Muito perto'));

    return { lancamentos: agg.lista(), extras: { primeiro, perto } };
  }

  /* ------------------------------ dupla ------------------------------ */

  function htmlDupla(jogo) {
    return '<div class="campo">' +
      '<span class="campo__rotulo">Dupla vencedora · ' + jogo.config.pontos + ' pts para cada integrante</span>' +
      '<div class="grade-2">' +
        selectParticipante('integrante-1', 'Integrante 1') +
        selectParticipante('integrante-2', 'Integrante 2') +
      '</div>' +
    '</div>';
  }

  function coletarDupla(jogo, raiz) {
    const um = raiz.querySelector('[data-papel="integrante-1"]').value;
    const dois = raiz.querySelector('[data-papel="integrante-2"]').value;
    if (!um || !dois) throw new Error('Selecione os dois integrantes da dupla vencedora.');
    if (um === dois) throw new Error('A dupla precisa ter dois participantes diferentes.');
    const agg = agregador();
    agg.add(um, jogo.config.pontos, 'Melhor dupla');
    agg.add(dois, jogo.config.pontos, 'Melhor dupla');
    return { lancamentos: agg.lista(), extras: { dupla: [um, dois] } };
  }

  /* ------------------------------ sorteio ------------------------------ */

  function htmlSorteio(jogo) {
    return '<div class="campo">' +
      '<span class="campo__rotulo">Pessoa sorteada · ' + jogo.config.pontos + ' pts</span>' +
      selectParticipante('sorteado', 'Participante sorteado') +
    '</div>';
  }

  function coletarSorteio(jogo, raiz) {
    const id = raiz.querySelector('[data-papel="sorteado"]').value;
    if (!id) throw new Error('Selecione a pessoa sorteada.');
    const agg = agregador();
    agg.add(id, jogo.config.pontos, 'Sorteio');
    return { lancamentos: agg.lista(), extras: { sorteado: id } };
  }

  /* ------------------------------ bozó ------------------------------ */

  function htmlBozo(jogo) {
    const cfg = jogo.config;
    const posicoes = Object.keys(cfg.colocacao).sort((a, b) => a - b);

    const individual = '<div class="grade-3">' +
      posicoes.map(pos => selectParticipante('colocacao', pos + 'º lugar · ' + cfg.colocacao[pos] + ' pts', 'data-pos="' + pos + '"')).join('') +
    '</div>';

    const duplas = posicoes.map(pos =>
      '<div class="campo"><span class="campo__rotulo">' + pos + 'º lugar · ' + cfg.colocacao[pos] + ' pts por integrante</span>' +
        '<div class="grade-2">' +
          '<select data-dupla="' + pos + '" data-slot="1">' + opcoes() + '</select>' +
          '<select data-dupla="' + pos + '" data-slot="2">' + opcoes() + '</select>' +
        '</div>' +
      '</div>'
    ).join('');

    return '<div class="campo">' +
        '<span class="campo__rotulo">Formato</span>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<label class="chip"><input type="radio" name="bozo-modo" value="individual" checked> Individual</label>' +
          '<label class="chip"><input type="radio" name="bozo-modo" value="duplas"> Duplas</label>' +
        '</div>' +
      '</div>' +
      '<div data-modo="individual">' + individual + '</div>' +
      '<div data-modo="duplas" class="oculto">' + duplas + '</div>';
  }

  function coletarBozo(jogo, raiz) {
    const modo = raiz.querySelector('input[name="bozo-modo"]:checked').value;
    const agg = agregador();

    if (modo === 'individual') {
      const colocados = [...raiz.querySelectorAll('[data-modo="individual"] [data-papel="colocacao"]')]
        .map(select => ({ pos: Number(select.dataset.pos), id: select.value }))
        .filter(item => item.id);
      unicos(colocados.map(c => c.id), 'Um participante não pode ocupar duas colocações.');
      colocados.forEach(item => agg.add(item.id, jogo.config.colocacao[item.pos], item.pos + 'º lugar'));
      return { lancamentos: agg.lista(), extras: { modo, colocados: colocados.map(c => c.pos + ':' + c.id) } };
    }

    const ids = [];
    Object.keys(jogo.config.colocacao).sort((a, b) => a - b).forEach(pos => {
      const integrantes = [...raiz.querySelectorAll('[data-dupla="' + pos + '"]')]
        .map(select => select.value)
        .filter(Boolean);
      if (integrantes.length !== 2) throw new Error('Cada dupla precisa de dois integrantes.');
      if (integrantes[0] === integrantes[1]) throw new Error('Uma dupla precisa de dois participantes diferentes.');
      integrantes.forEach(id => { ids.push(id); agg.add(id, jogo.config.colocacao[pos], pos + 'º lugar (dupla)'); });
    });
    unicos(ids, 'Um participante não pode aparecer em mais de uma dupla.');

    return { lancamentos: agg.lista(), extras: { modo } };
  }

  /* ------------------------------ batida ------------------------------ */

  function htmlBatida(jogo) {
    return '<div class="campo">' +
        '<span class="campo__rotulo">Quem acertou · ' + jogo.config.pontos + ' pts cada</span>' +
        chips('participacao') +
      '</div>' +
      '<div class="campo">' +
        '<label class="campo__rotulo" for="descricao-batida">Descrição da dinâmica</label>' +
        '<textarea id="descricao-batida" data-descricao placeholder="Explique a dinâmica antes de registrar o resultado..."></textarea>' +
        '<span class="campo__dica">Obrigatório: a dinâmica deve ser descrita antes do registro.</span>' +
      '</div>';
  }

  function coletarBatida(jogo, raiz) {
    const descricao = raiz.querySelector('[data-descricao]').value.trim();
    if (descricao.length < 10) throw new Error('Descreva a dinâmica do desafio (mínimo 10 caracteres).');
    const ids = marcados(raiz, 'participacao');
    const agg = agregador();
    ids.forEach(id => agg.add(id, jogo.config.pontos, 'Acertou a batida'));
    return { lancamentos: agg.lista(), extras: { descricao } };
  }

  /* ------------------------------ bingo ------------------------------ */

  function proximaRodada() {
    const historico = Store.listarHistorico({ jogoId: 'bingo' });
    let maior = 0;
    historico.forEach(item => {
      const rodada = item.extras && Number(item.extras.rodada);
      if (rodada > maior) maior = rodada;
    });
    return maior + 1;
  }

  function htmlBingo(jogo) {
    return '<div class="campo">' +
        '<span class="campo__rotulo">Rodada do bingo</span>' +
        '<input type="number" min="1" step="1" value="' + proximaRodada() + '" data-rodada>' +
        '<span class="campo__dica">Cada participante recebe apenas uma premiação por rodada.</span>' +
      '</div>' +
      '<div class="campo">' + selectParticipante('premiado', 'Participante premiado') + '</div>' +
      '<div class="campo">' +
        '<label class="campo__rotulo" for="categoria-bingo">Categoria da premiação</label>' +
        '<select id="categoria-bingo" data-categoria>' +
          jogo.config.categorias.map(cat => '<option value="' + cat.id + '">' + esc(cat.nome) + ' · ' + cat.pontos + ' pts</option>').join('') +
        '</select>' +
      '</div>' +
      '<div class="dica dica--aviso">Prêmios materiais devem ser registrados separadamente dos pontos.</div>';
  }

  function coletarBingo(jogo, raiz) {
    const rodada = Math.round(Number(raiz.querySelector('[data-rodada]').value));
    const participanteId = raiz.querySelector('[data-papel="premiado"]').value;
    const categoriaId = raiz.querySelector('[data-categoria]').value;

    if (!rodada || rodada < 1) throw new Error('Informe a rodada do bingo.');
    if (!participanteId) throw new Error('Selecione o participante premiado.');

    const categoria = jogo.config.categorias.find(c => c.id === categoriaId);
    if (!categoria) throw new Error('Categoria de premiação inválida.');

    const jaPremiado = Store.listarHistorico({ jogoId: 'bingo' }).some(item =>
      item.participanteId === participanteId &&
      item.extras && Number(item.extras.rodada) === rodada
    );
    if (jaPremiado) {
      const participante = Store.buscarParticipante(participanteId);
      throw new Error((participante ? participante.nome : 'Este participante') + ' já recebeu premiação na rodada ' + rodada + ' do bingo.');
    }

    const agg = agregador();
    agg.add(participanteId, categoria.pontos, 'Bingo · ' + categoria.nome);
    return { lancamentos: agg.lista(), extras: { rodada, categoria: categoria.id, categoriaNome: categoria.nome } };
  }

  /* ------------------------------ vôlei ------------------------------ */

  function htmlVolei(jogo) {
    const cfg = jogo.config;
    const time = numero =>
      '<div class="item-lista" style="display:block" data-time="' + numero + '">' +
        '<div class="campo" style="margin-bottom:12px">' +
          '<span class="campo__rotulo">Time ' + numero + '</span>' +
          '<input type="text" maxlength="30" data-nome-time="' + numero + '" placeholder="Nome do time ' + numero + '">' +
        '</div>' +
        '<div class="chips chips--compacto" data-integrantes="' + numero + '">' +
          listaAtivos().map(p =>
            '<label class="chip"><input type="checkbox" value="' + esc(p.id) + '"><span>' + esc(p.nome) + '</span></label>'
          ).join('') +
        '</div>' +
        '<label class="chip" style="margin-top:10px"><input type="radio" name="vencedor" value="' + numero + '"> Time vencedor</label>' +
      '</div>';

    return '<div class="campo">' +
        '<span class="campo__rotulo">Times · 1º ' + cfg.colocacao[1] + ' pts · 2º ' + cfg.colocacao[2] + ' pts</span>' +
        '<div class="grade-2">' + time(1) + time(2) + '</div>' +
      '</div>' +
      blocoApostas(
        'Apostas · ' + cfg.aposta + ' pts para quem apostou no time vencedor',
        '<option value="">Selecione o time...</option><option value="1">Time 1</option><option value="2">Time 2</option>'
      );
  }

  function coletarVolei(jogo, raiz) {
    const cfg = jogo.config;
    const times = [1, 2].map(numero => {
      const integrantes = [...raiz.querySelectorAll('[data-integrantes="' + numero + '"] input:checked')].map(i => i.value);
      const nome = raiz.querySelector('[data-nome-time="' + numero + '"]').value.trim() || 'Time ' + numero;
      return { numero, nome, integrantes };
    });

    if (!times[0].integrantes.length || !times[1].integrantes.length) {
      throw new Error('Os dois times precisam ter pelo menos um integrante.');
    }

    const vencedor = Number((raiz.querySelector('input[name="vencedor"]:checked') || {}).value || 0);
    if (!vencedor) throw new Error('Selecione o time vencedor.');

    const agg = agregador();
    times.forEach(time => {
      const pontos = time.numero === vencedor ? cfg.colocacao[1] : cfg.colocacao[2];
      time.integrantes.forEach(id => agg.add(id, pontos, time.numero === vencedor ? '1º lugar (time)' : '2º lugar (time)'));
    });

    const apostas = lerApostas(raiz);
    apostas.forEach(aposta => {
      if (Number(aposta.alvoId) === vencedor) agg.add(aposta.apostadorId, cfg.aposta, 'Aposta no time vencedor');
    });

    return {
      lancamentos: agg.lista(),
      extras: {
        times: times.map(t => ({ nome: t.nome, integrantes: t.integrantes })),
        vencedor,
        apostas
      }
    };
  }

  /* ------------------------------ registro ------------------------------ */

  const FORMULARIOS = {
    colocacao: { html: htmlColocacao, coletar: coletarColocacao },
    livre: { html: htmlLivre, coletar: coletarLivre },
    acertos: { html: htmlAcertos, coletar: coletarAcertos },
    panetone: { html: htmlPanetone, coletar: coletarPanetone },
    dupla: { html: htmlDupla, coletar: coletarDupla },
    sorteio: { html: htmlSorteio, coletar: coletarSorteio },
    bozo: { html: htmlBozo, coletar: coletarBozo },
    batida: { html: htmlBatida, coletar: coletarBatida },
    bingo: { html: htmlBingo, coletar: coletarBingo },
    volei: { html: htmlVolei, coletar: coletarVolei }
  };

  function montar(jogo) {
    const formulario = FORMULARIOS[jogo.formulario];
    if (!formulario) return '<div class="dica dica--erro">Formulário indisponível para este jogo.</div>';
    return formulario.html(jogo);
  }

  function coletar(jogo, raiz) {
    const formulario = FORMULARIOS[jogo.formulario];
    if (!formulario) throw new Error('Formulário indisponível para este jogo.');
    const resultado = formulario.coletar(jogo, raiz);
    if (!resultado.lancamentos.length) throw new Error('Nenhum ponto para registrar. Preencha o resultado do jogo.');
    return resultado;
  }

  global.FormulariosJogos = { montar, coletar, agregador };
})(typeof window !== 'undefined' ? window : globalThis);
