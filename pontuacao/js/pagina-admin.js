/* ============================================================
   Gincana Revellion — painel administrativo
   ============================================================ */
(function () {
  'use strict';

  const Store = window.Store;
  const UI = window.UI;

  UI.montarNavegacao();

  const acesso = document.getElementById('acesso');
  const painel = document.getElementById('painel');
  let painelIniciado = false;

  /* ------------------------------ acesso ------------------------------ */

  function montarAcesso() {
    if (Store.sessaoAtiva()) {
      acesso.classList.add('oculto');
      painel.classList.remove('oculto');
      if (!painelIniciado) {
        painelIniciado = true;
        iniciarPainel();
      } else {
        preencherAjuste();
        atualizarPainel();
        atualizarConfigUI();
        preencherWhatsapp();
        atualizarWhatsappStatus();
        renderizarJogos();
      }
      return;
    }

    acesso.classList.remove('oculto');
    painel.classList.add('oculto');
    const conteudo = document.getElementById('acesso-conteudo');

    if (!Store.temSenha()) {
      conteudo.innerHTML =
        '<h2 class="bloco__titulo" style="margin-bottom:8px">Definir palavra-chave</h2>' +
        '<p class="bloco__nota" style="margin-bottom:18px">Primeiro acesso: crie a palavra-chave que autoriza as ações administrativas. Ela não fica salva em texto puro.</p>' +
        '<form id="form-setup">' +
          '<div class="grade-2">' +
            '<div class="campo"><label class="campo__rotulo" for="setup-senha">Palavra-chave (mínimo 6 caracteres)</label>' +
              '<input type="password" id="setup-senha" minlength="6" autocomplete="new-password" required></div>' +
            '<div class="campo"><label class="campo__rotulo" for="setup-confirmar">Confirmar palavra-chave</label>' +
              '<input type="password" id="setup-confirmar" minlength="6" autocomplete="new-password" required></div>' +
          '</div>' +
          '<button class="btn" type="submit">Criar palavra-chave</button>' +
        '</form>';

      document.getElementById('form-setup').addEventListener('submit', async evento => {
        evento.preventDefault();
        const senha = document.getElementById('setup-senha').value;
        const confirmar = document.getElementById('setup-confirmar').value;
        try {
          if (senha !== confirmar) throw new Error('As palavras-chave não conferem.');
          await Store.definirSenha(senha);
          UI.toast('Palavra-chave criada. Sessão administrativa aberta.');
          UI.montarNavegacao();
          montarAcesso();
        } catch (erro) {
          UI.toast(erro.message, 'erro');
        }
      });
      return;
    }

    conteudo.innerHTML =
      '<h2 class="bloco__titulo" style="margin-bottom:8px">Entrar no painel</h2>' +
      '<p class="bloco__nota" style="margin-bottom:18px">Informe a palavra-chave administrativa para registrar pontos, gerenciar as brincadeiras, configurar os avisos do WhatsApp e ajustar a gincana.</p>' +
      '<form id="form-login">' +
        '<div class="campo" style="max-width:340px">' +
          '<label class="campo__rotulo" for="login-senha">Palavra-chave</label>' +
          '<input type="password" id="login-senha" autocomplete="current-password" required>' +
        '</div>' +
        '<button class="btn" type="submit">Entrar</button>' +
      '</form>';

    document.getElementById('form-login').addEventListener('submit', async evento => {
      evento.preventDefault();
      const senha = document.getElementById('login-senha').value;
      try {
        await Store.entrar(senha);
        UI.toast('Bem-vindo ao painel administrativo.');
        UI.montarNavegacao();
        montarAcesso();
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      }
    });
  }

  /* ------------------------------ painel ------------------------------ */

  function iniciarPainel() {
    montarNumeros();
    prepararAjuste();
    iniciarJogos();
    iniciarHistorico();
    montarDesempate();
    iniciarConfig();
    iniciarWhatsapp();
    ligarAbas();
  }

  function montarNumeros() {
    const stats = Store.estatisticas();
    const dados = [
      { valor: UI.pontos(stats.ativos), rotulo: 'Ativos' },
      { valor: UI.pontos(stats.inativos), rotulo: 'Desativados' },
      { valor: UI.pontos(stats.pontosEmCirculacao), rotulo: 'Pontos em circulação' },
      { valor: UI.pontos(stats.lancamentos), rotulo: 'Lançamentos' }
    ];
    document.getElementById('painel-numeros').innerHTML = dados.map(item =>
      '<div class="numero"><div class="numero__valor">' + item.valor + '</div><div class="numero__rotulo">' + item.rotulo + '</div></div>'
    ).join('');
  }

  function ligarAbas() {
    document.querySelectorAll('.aba').forEach(botao => {
      botao.addEventListener('click', () => {
        if (botao.dataset.aba === 'sair') {
          Store.sair();
          UI.toast('Sessão encerrada.', 'aviso');
          UI.montarNavegacao();
          montarAcesso();
          return;
        }
        document.querySelectorAll('.aba').forEach(b => b.classList.toggle('ativa', b === botao));
        document.querySelectorAll('[data-painel]').forEach(secao => {
          secao.classList.toggle('oculto', secao.dataset.painel !== botao.dataset.aba);
        });
      });
    });
  }

  /* ------------------------------ ajuste ------------------------------ */

  function preencherAjuste() {
    const select = document.getElementById('ajuste-participante');
    const atual = select.value;
    select.innerHTML = '<option value="">Selecione...</option>' + Store.listarParticipantes().map(p =>
      '<option value="' + UI.esc(p.id) + '">' + UI.esc(p.nome) + ' · ' + UI.pontos(p.pontos) + ' pts' + (p.ativo ? '' : ' (desativado)') + '</option>'
    ).join('');
    if (atual) select.value = atual;
  }

  function prepararAjuste() {
    preencherAjuste();

    document.getElementById('form-ajuste').addEventListener('submit', evento => {
      evento.preventDefault();
      const select = document.getElementById('ajuste-participante');
      const participanteId = select.value;
      const pontos = document.getElementById('ajuste-pontos').value;
      const justificativa = document.getElementById('ajuste-justificativa').value;
      try {
        if (!participanteId) throw new Error('Selecione o participante.');
        const resultado = Store.ajustarPontos(participanteId, pontos, justificativa);
        UI.toast('Pontos ajustados: saldo de ' + UI.pontos(resultado.saldoAnterior) + ' para ' + UI.pontos(resultado.saldoNovo) + '.');
        evento.target.reset();
        preencherAjuste();
        montarNumeros();
        montarDesempate();
        renderizarHistorico();
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      }
    });
  }

  /* ------------------------------ brincadeiras ------------------------------ */

  function renderizarJogos() {
    const lista = Store.listarJogos();
    const alvo = document.getElementById('lista-jogos');
    const nota = document.getElementById('nota-jogos');
    if (!alvo) return;
    if (nota) nota.textContent = lista.length + ' brincadeira(s) cadastrada(s)';

    if (!lista.length) {
      alvo.innerHTML = '<div class="dica dica--aviso">Nenhuma brincadeira cadastrada. Adicione uma acima ou restaure os jogos padrão.</div>';
      return;
    }

    alvo.innerHTML = lista.map(jogo => {
      const tipo = jogo.formulario === 'livre' ? 'Pontos fixos' : (jogo.formulario === 'colocacao' ? 'Participação + colocação' : 'Jogo padrão');
      return '<div class="item-lista" data-jogo-id="' + UI.esc(jogo.id) + '">' +
        '<div class="item-lista__info">' +
          '<strong>' + UI.esc(jogo.icone || '🎯') + ' ' + UI.esc(jogo.nome) + '</strong> ' +
          '<span class="tag">' + UI.esc(tipo) + '</span>' +
          (jogo.personalizado ? ' <span class="tag tag--crianca">Nova</span>' : '') +
          '<br>' + UI.esc(jogo.resumo || '') +
        '</div>' +
        '<button class="btn btn--perigo btn--mini" type="button" data-eliminar-jogo>Eliminar</button>' +
      '</div>';
    }).join('');

    alvo.querySelectorAll('[data-jogo-id]').forEach(item => {
      const id = item.dataset.jogoId;
      item.querySelector('[data-eliminar-jogo]').addEventListener('click', () => {
        const jogo = Store.buscarJogo(id);
        if (!jogo) return;
        if (!window.confirm('Eliminar a brincadeira "' + jogo.nome + '"? Os lançamentos já registrados permanecem no histórico.')) return;
        try {
          Store.removerJogo(id);
          UI.toast('Brincadeira eliminada: ' + jogo.nome + '.');
          renderizarJogos();
          montarNumeros();
          renderizarHistorico();
        } catch (erro) {
          UI.toast(erro.message, 'erro');
        }
      });
    });
  }

  function alternarModoJogo() {
    const modo = document.getElementById('jogo-modo').value;
    document.getElementById('jogo-campos-colocacao').classList.toggle('oculto', modo !== 'colocacao');
    document.getElementById('jogo-campos-livre').classList.toggle('oculto', modo !== 'livre');
  }

  function iniciarJogos() {
    const formulario = document.getElementById('form-jogo');
    if (!formulario) return;

    renderizarJogos();
    document.getElementById('jogo-modo').addEventListener('change', alternarModoJogo);
    alternarModoJogo();

    formulario.addEventListener('submit', evento => {
      evento.preventDefault();
      const modo = document.getElementById('jogo-modo').value;
      const dados = {
        nome: document.getElementById('jogo-nome').value,
        icone: document.getElementById('jogo-icone').value,
        modo,
        regras: document.getElementById('jogo-regras').value.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
      };
      if (modo === 'livre') {
        dados.pontos = document.getElementById('jogo-pontos').value;
      } else {
        dados.participacao = document.getElementById('jogo-participacao').value;
        dados.colocacao = {
          1: document.getElementById('jogo-primeiro').value,
          2: document.getElementById('jogo-segundo').value,
          3: document.getElementById('jogo-terceiro').value
        };
      }
      try {
        const jogo = Store.adicionarJogo(dados);
        UI.toast('Brincadeira adicionada: ' + jogo.nome + '.');
        evento.target.reset();
        alternarModoJogo();
        renderizarJogos();
        montarNumeros();
        renderizarHistorico();
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      }
    });

    document.getElementById('btn-restaurar-jogos').addEventListener('click', () => {
      if (!window.confirm('Restaurar o catálogo padrão de brincadeiras? Brincadeiras adicionadas ou eliminadas serão substituídas pelas originais.')) return;
      try {
        Store.restaurarJogos();
        UI.toast('Jogos padrão restaurados.');
        renderizarJogos();
        montarNumeros();
        renderizarHistorico();
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      }
    });
  }

  /* ------------------------------ histórico ------------------------------ */

  function renderizarHistorico() {
    const termo = document.getElementById('historico-termo');
    const tipo = document.getElementById('historico-tipo');
    const corpo = document.getElementById('corpo-historico');
    const lista = Store.listarHistorico({ termo: termo.value, tipo: tipo.value });

    if (!lista.length) {
      corpo.innerHTML = '<tr><td colspan="5" class="tabela__vazio">Nenhum registro encontrado.</td></tr>';
      return;
    }

    corpo.innerHTML = lista.slice(0, 200).map(item =>
      '<tr>' +
        '<td>' + UI.dataHora(item.dataISO) + '</td>' +
        '<td>' + UI.esc(item.tipo) + '</td>' +
        '<td>' + UI.esc(item.participanteNome || '—') + '</td>' +
        '<td>' + UI.esc(item.motivo || '—') + '</td>' +
        '<td class="num ' + (item.pontos ? 'pontos' : '') + '">' + (item.pontos > 0 ? '+' : '') + UI.pontos(item.pontos) + '</td>' +
      '</tr>'
    ).join('');
  }

  function iniciarHistorico() {
    renderizarHistorico();
    document.getElementById('historico-termo').addEventListener('input', renderizarHistorico);
    document.getElementById('historico-tipo').addEventListener('change', renderizarHistorico);

    document.getElementById('btn-exportar-csv').addEventListener('click', () => {
      const termo = document.getElementById('historico-termo').value;
      const tipo = document.getElementById('historico-tipo').value;
      const lista = Store.listarHistorico({ termo, tipo });
      const linhas = [['Data', 'Tipo', 'Jogo', 'Participante', 'Motivo', 'Pontos', 'Administrador']];
      lista.forEach(item => {
        linhas.push([
          UI.dataHora(item.dataISO), item.tipo, item.jogoNome || '', item.participanteNome || '',
          item.motivo || '', String(item.pontos || 0), item.admin || ''
        ]);
      });
      const csv = linhas.map(linha => linha.map(celula => '"' + String(celula).replace(/"/g, '""') + '"').join(';')).join('\r\n');
      UI.baixarArquivo('revellion-historico.csv', '\uFEFF' + csv, 'text/csv;charset=utf-8');
      UI.toast('Histórico exportado em CSV.');
    });
  }

  /* ------------------------------ desempate ------------------------------ */

  function renderizarRankingAdmin() {
    const corpo = document.getElementById('ranking-admin');
    if (!corpo) return;
    const ranking = Store.listarRanking();
    if (!ranking.length) {
      corpo.innerHTML = '<tr><td colspan="2" class="tabela__vazio">Nenhum participante ativo no ranking.</td></tr>';
      return;
    }
    corpo.innerHTML = ranking.map((p, indice) => {
      const classe = indice < 3 ? ' class="pos-' + (indice + 1) + '"' : '';
      return '<tr' + classe + '>' +
        '<td>' + UI.esc(p.nome) + '</td>' +
        '<td class="num pontos">' + UI.pontos(p.pontos) + '</td>' +
      '</tr>';
    }).join('');
  }

  function montarDesempate() {
    renderizarRankingAdmin();
    const lista = document.getElementById('lista-desempate');
    const grupos = Store.gruposEmpate();

    if (!grupos.length) {
      lista.innerHTML = '<div class="dica">Não há empates na classificação no momento.</div>';
      return;
    }

    lista.innerHTML = grupos.map((grupo, indice) => {
      const itens = grupo.itens.map(p =>
        '<li class="item-lista" data-id="' + UI.esc(p.id) + '">' +
          '<span>' + UI.esc(p.nome) + '</span>' +
          '<span>' +
            '<button class="btn btn--fantasma btn--mini" type="button" data-mover="cima" aria-label="Subir">↑</button> ' +
            '<button class="btn btn--fantasma btn--mini" type="button" data-mover="baixo" aria-label="Descer">↓</button>' +
          '</span>' +
        '</li>'
      ).join('');

      return '<div class="item-lista" style="display:block" data-grupo="' + indice + '">' +
        '<div class="bloco__topo" style="margin-bottom:10px">' +
          '<strong>' + UI.pontos(grupo.pontos) + ' pontos · ' + grupo.itens.length + ' empatados</strong>' +
          (grupo.decisao ? '<span class="tag tag--aprovada">Decisão registrada</span>' : '<span class="tag tag--pendente">Sem decisão</span>') +
        '</div>' +
        '<ul class="lista-simples" style="list-style:none;padding:0;margin:0 0 12px">' + itens + '</ul>' +
        (grupo.decisao ? '<p class="item-lista__info">Justificativa: ' + UI.esc(grupo.decisao.justificativa) + ' · ' + UI.dataHora(grupo.decisao.dataISO) + '</p>' : '') +
        '<div class="campo" style="margin-bottom:10px">' +
          '<label class="campo__rotulo" for="just-admin-' + indice + '">Justificativa da decisão</label>' +
          '<input type="text" id="just-admin-' + indice + '" data-justificativa placeholder="Ex.: critério de sorteio, idade, ordem de chegada...">' +
        '</div>' +
        '<button class="btn btn--mini" type="button" data-salvar>Salvar ordem</button>' +
      '</div>';
    }).join('');

    lista.querySelectorAll('[data-grupo]').forEach(bloco => {
      const ul = bloco.querySelector('ul');
      bloco.querySelectorAll('[data-mover]').forEach(botao => {
        botao.addEventListener('click', () => {
          const item = botao.closest('li');
          if (botao.dataset.mover === 'cima' && item.previousElementSibling) ul.insertBefore(item, item.previousElementSibling);
          else if (botao.dataset.mover === 'baixo' && item.nextElementSibling) ul.insertBefore(item.nextElementSibling, item);
        });
      });
      bloco.querySelector('[data-salvar]').addEventListener('click', () => {
        const ids = [...ul.querySelectorAll('li')].map(li => li.dataset.id);
        try {
          Store.definirDesempate(ids, ids, bloco.querySelector('[data-justificativa]').value);
          UI.toast('Desempate registrado.');
          montarDesempate();
          renderizarHistorico();
        } catch (erro) {
          UI.toast(erro.message, 'erro');
        }
      });
    });
  }

  /* ------------------------------ configurações ------------------------------ */

  function atualizarConfigUI() {
    const cfg = Store.obterConfig();
    const statusCompeticao = document.getElementById('status-competicao');
    const botaoCompeticao = document.getElementById('btn-competicao');
    const statusPodio = document.getElementById('status-podio');
    const botaoPodio = document.getElementById('btn-podio-config');

    statusCompeticao.textContent = cfg.competicaoEncerrada ? 'Competição encerrada' : 'Competição em andamento';
    botaoCompeticao.textContent = cfg.competicaoEncerrada ? 'Reabrir competição' : 'Encerrar competição';
    botaoCompeticao.className = 'btn btn--mini' + (cfg.competicaoEncerrada ? '' : ' btn--perigo');

    statusPodio.textContent = cfg.podioLiberado ? 'Pódio liberado na página inicial' : 'Pódio oculto na página inicial';
    botaoPodio.textContent = cfg.podioLiberado ? 'Ocultar pódio' : 'Liberar pódio';

    const campoApostas = document.getElementById('apostas-bexigas');
    if (document.activeElement !== campoApostas) campoApostas.value = cfg.apostas.bexigas;
  }

  function iniciarConfig() {
    atualizarConfigUI();
    const cfg = Store.obterConfig();
    const botaoCompeticao = document.getElementById('btn-competicao');
    const botaoPodio = document.getElementById('btn-podio-config');

    botaoCompeticao.addEventListener('click', () => {
      const encerrar = !Store.obterConfig().competicaoEncerrada;
      if (encerrar && !window.confirm('Encerrar a competição? Novos lançamentos serão bloqueados.')) return;
      try {
        Store.atualizarConfig({ competicaoEncerrada: encerrar });
        UI.toast(encerrar ? 'Competição encerrada.' : 'Competição reaberta.');
        UI.montarNavegacao();
        atualizarConfigUI();
        renderizarHistorico();
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      }
    });

    botaoPodio.addEventListener('click', () => {
      try {
        const liberar = !Store.obterConfig().podioLiberado;
        Store.atualizarConfig({ podioLiberado: liberar });
        UI.toast(liberar ? 'Pódio liberado na página inicial.' : 'Pódio ocultado na página inicial.');
        atualizarConfigUI();
        renderizarHistorico();
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      }
    });

    document.getElementById('form-apostas').addEventListener('submit', evento => {
      evento.preventDefault();
      try {
        Store.atualizarConfig({ apostasBexigas: Number(document.getElementById('apostas-bexigas').value) });
        UI.toast('Pontos de aposta atualizados.');
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      }
    });

    document.getElementById('form-senha').addEventListener('submit', async evento => {
      evento.preventDefault();
      const atual = document.getElementById('senha-atual').value;
      const nova = document.getElementById('senha-nova').value;
      const confirmar = document.getElementById('senha-confirmar').value;
      try {
        if (nova !== confirmar) throw new Error('As palavras-chave novas não conferem.');
        await Store.definirSenha(nova, atual);
        evento.target.reset();
        UI.toast('Palavra-chave alterada.');
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      }
    });

    document.getElementById('btn-backup').addEventListener('click', () => {
      try {
        const backup = Store.exportarBackup();
        UI.baixarArquivo('revellion-backup.json', JSON.stringify(backup, null, 2), 'application/json');
        UI.toast('Backup gerado.');
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      }
    });

    const arquivo = document.getElementById('arquivo-backup');
    document.getElementById('btn-importar').addEventListener('click', () => arquivo.click());
    arquivo.addEventListener('change', () => {
      const file = arquivo.files && arquivo.files[0];
      if (!file) return;
      const leitor = new FileReader();
      leitor.onload = () => {
        try {
          Store.importarBackup(JSON.parse(String(leitor.result)));
          UI.toast('Backup importado. Recarregando...');
          setTimeout(() => window.location.reload(), 900);
        } catch (erro) {
          UI.toast('Falha ao importar: ' + erro.message, 'erro');
        }
      };
      leitor.readAsText(file);
      arquivo.value = '';
    });

    document.getElementById('btn-restaurar').addEventListener('click', () => {
      if (!window.confirm('Restaurar os dados iniciais? Todos os lançamentos serão apagados.')) return;
      if (!window.confirm('Confirmar novamente: essa ação não pode ser desfeita.')) return;
      try {
        Store.restaurarInicial();
        UI.toast('Dados iniciais restaurados. Recarregando...');
        setTimeout(() => window.location.reload(), 900);
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      }
    });
  }

  /* ------------------------------ WhatsApp ------------------------------ */

  function preencherWhatsapp() {
    const cfg = Store.obterConfig();
    const w = cfg.whatsapp || {};
    document.getElementById('whatsapp-telefone').value = w.telefone || '';
    const campoChave = document.getElementById('whatsapp-chave');
    campoChave.value = '';
    campoChave.placeholder = w.temChave ? 'Chave salva · deixe em branco para manter' : 'Cole aqui a chave do CallMeBot';
    document.getElementById('whatsapp-data').value = w.data || '';
    document.getElementById('whatsapp-intervalo').value = w.intervaloMin || 90;
    document.getElementById('whatsapp-silencio-inicio').value = w.silencioInicio || '00:00';
    document.getElementById('whatsapp-silencio-fim').value = w.silencioFim || '08:00';
    document.getElementById('whatsapp-ativo').checked = !!w.ativo;
  }

  function atualizarWhatsappStatus() {
    const form = document.getElementById('form-whatsapp');
    if (!form) return;
    const cfg = Store.obterConfig();
    const w = cfg.whatsapp || {};
    const local = Store.modo() !== 'servidor';
    const aviso = document.getElementById('whatsapp-aviso-local');
    if (aviso) aviso.classList.toggle('oculto', !local);
    form.querySelectorAll('input, button').forEach(elemento => { elemento.disabled = local; });
    const status = document.getElementById('status-whatsapp');
    if (!status) return;
    if (local) {
      status.textContent = 'Modo local: os envios automáticos só funcionam com o servidor do computador ligado.';
      return;
    }
    const partes = [];
    partes.push(w.ativo ? 'Envio automático ativado' : 'Envio automático desativado');
    if (w.data) partes.push('data ' + String(w.data).split('-').reverse().join('/'));
    partes.push('a cada ' + (w.intervaloMin || 90) + ' min');
    partes.push('silêncio ' + (w.silencioInicio || '00:00') + '–' + (w.silencioFim || '08:00'));
    let texto = partes.join(' · ');
    if (w.ultimoEnvioISO) texto += ' · último envio: ' + UI.dataHora(w.ultimoEnvioISO);
    if (w.ultimoErro) texto += ' · último erro: ' + w.ultimoErro;
    else if (w.ultimoStatus) texto += ' · ' + w.ultimoStatus;
    status.textContent = texto;
  }

  function iniciarWhatsapp() {
    const form = document.getElementById('form-whatsapp');
    if (!form) return;
    preencherWhatsapp();
    atualizarWhatsappStatus();

    form.addEventListener('submit', async evento => {
      evento.preventDefault();
      const dados = {
        ativo: document.getElementById('whatsapp-ativo').checked,
        telefone: document.getElementById('whatsapp-telefone').value,
        data: document.getElementById('whatsapp-data').value,
        intervaloMin: Number(document.getElementById('whatsapp-intervalo').value),
        silencioInicio: document.getElementById('whatsapp-silencio-inicio').value,
        silencioFim: document.getElementById('whatsapp-silencio-fim').value
      };
      const chave = document.getElementById('whatsapp-chave').value.trim();
      if (chave) dados.chaveApi = chave;
      try {
        await Store.configurarWhatsapp(dados);
        UI.toast('Configurações do WhatsApp salvas.');
        preencherWhatsapp();
        atualizarWhatsappStatus();
        renderizarHistorico();
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      }
    });

    document.getElementById('btn-testar-whatsapp').addEventListener('click', async () => {
      const botao = document.getElementById('btn-testar-whatsapp');
      botao.disabled = true;
      const rotulo = botao.textContent;
      botao.textContent = 'Enviando...';
      try {
        const resp = await Store.testarWhatsapp();
        atualizarWhatsappStatus();
        if (resp && resp.ok) UI.toast('Mensagem de teste enviada para o WhatsApp.');
        else UI.toast('Falha no envio: ' + ((resp && resp.erro) || (resp && resp.whatsapp && resp.whatsapp.ultimoErro) || 'erro desconhecido'), 'erro');
      } catch (erro) {
        UI.toast(erro.message, 'erro');
      } finally {
        botao.disabled = false;
        botao.textContent = rotulo;
      }
    });
  }

  function atualizarPainel() {
    montarNumeros();
    renderizarHistorico();
    montarDesempate();
  }

  window.addEventListener('revellion:sessao-expirada', () => {
    UI.toast('Sessão administrativa expirada. Entre novamente.', 'aviso');
    UI.montarNavegacao();
    montarAcesso();
  });

  Store.aoAtualizar(() => {
    if (!Store.sessaoAtiva()) return;
    montarNumeros();
    preencherAjuste();
    renderizarJogos();
    renderizarHistorico();
    montarDesempate();
    atualizarConfigUI();
    atualizarWhatsappStatus();
  });

  montarAcesso();
})();
