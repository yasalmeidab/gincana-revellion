/* ============================================================
   Gincana Revellion — página de jogos
   ============================================================ */
(function () {
  'use strict';

  const Store = window.Store;
  const UI = window.UI;
  const Formularios = window.FormulariosJogos;

  /* ------------------------------ cartões ------------------------------ */

  function montarCartoes() {
    const admin = Store.sessaoAtiva();
    const grade = document.getElementById('grade-jogos');
    const jogos = Store.listarJogos();
    const encerrada = Store.obterConfig().competicaoEncerrada;
    const aviso = document.getElementById('aviso-admin');
    if (aviso) {
      if (admin) aviso.classList.add('oculto');
      else aviso.classList.remove('oculto');
    }
    if (!jogos.length) {
      grade.innerHTML = '<div class="dica dica--aviso">Nenhuma brincadeira cadastrada no momento. O administrador pode adicionar brincadeiras no painel.</div>';
      return;
    }
    grade.innerHTML = jogos.map(jogo =>
      '<article class="jogo">' +
        '<div class="jogo__topo">' +
          '<span class="jogo__icone" aria-hidden="true">' + UI.esc(jogo.icone || '🎯') + '</span>' +
          '<h2 class="jogo__nome">' + UI.esc(jogo.nome) + '</h2>' +
        '</div>' +
        '<p class="jogo__resumo">' + UI.esc(jogo.resumo) + '</p>' +
        '<ul class="jogo__regras">' + (jogo.regras || []).map(regra => '<li>' + UI.esc(regra) + '</li>').join('') + '</ul>' +
        (admin
          ? '<div class="jogo__acao"><button class="btn btn--mini" type="button" data-registrar="' + UI.esc(jogo.id) + '"' +
              (encerrada ? ' disabled title="Competição encerrada"' : '') + '>Registrar resultado</button></div>'
          : '') +
      '</article>'
    ).join('');

    if (admin) {
      grade.querySelectorAll('[data-registrar]').forEach(botao => {
        botao.addEventListener('click', () => abrirRegistro(Store.buscarJogo(botao.dataset.registrar)));
      });
    }
  }

  /* ------------------------------ registro ------------------------------ */

  function assinatura(jogo, resultado) {
    const pontos = resultado.lancamentos
      .map(item => item.participanteId + ':' + item.pontos)
      .sort()
      .join(',');
    const extras = resultado.extras ? JSON.stringify(resultado.extras) : '';
    return jogo.id + '|' + pontos + '|' + extras;
  }

  function abrirRegistro(jogo) {
    if (!jogo) return;
    if (!Store.sessaoAtiva()) {
      UI.toast('Entre no painel administrativo para continuar.', 'aviso');
      return;
    }
    if (Store.obterConfig().competicaoEncerrada) {
      UI.toast('A competição está encerrada.', 'aviso');
      return;
    }

    UI.modal({
      titulo: jogo.nome,
      subtitulo: jogo.resumo,
      html: Formularios.montar(jogo),
      textoConfirmar: 'Registrar pontos',
      largo: true,
      aoMontar: (corpo, api) => {
        ligarFormulario(corpo, jogo);
        atualizarResumo(corpo, jogo, api.resumo);
      },
      aoConfirmar: async corpo => {
        const resultado = Formularios.coletar(jogo, corpo);
        const total = resultado.lancamentos.reduce((soma, item) => soma + item.pontos, 0);
        const marca = assinatura(jogo, resultado);

        const anterior = Store.existeAssinatura(marca);
        if (anterior) {
          const quando = UI.dataHora(anterior.dataISO);
          if (!window.confirm('Já existe um lançamento idêntico para este jogo em ' + quando + '. Deseja registrar novamente?')) {
            return false;
          }
        }

        await Store.registrarEvento({
          jogoId: jogo.id,
          jogoNome: jogo.nome,
          lancamentos: resultado.lancamentos,
          extras: resultado.extras,
          assinatura: marca
        });

        UI.toast('Resultado registrado: ' + total + ' pontos distribuídos.');
        return true;
      }
    });
  }

  function ligarFormulario(corpo, jogo) {
    corpo.addEventListener('click', evento => {
      const adicionar = evento.target.closest('[data-add-aposta]');
      if (adicionar) {
        const container = corpo.querySelector('[data-papel="apostas"]');
        const modelo = container.querySelector('.linha-aposta');
        if (!modelo) return;
        const nova = modelo.cloneNode(true);
        nova.querySelectorAll('select').forEach(select => { select.value = ''; });
        container.appendChild(nova);
        return;
      }

      const remover = evento.target.closest('[data-remover]');
      if (remover) {
        const linhas = corpo.querySelectorAll('[data-papel="apostas"] .linha-aposta');
        if (linhas.length > 1) remover.closest('.linha-aposta').remove();
        else {
          const linha = remover.closest('.linha-aposta');
          linha.querySelectorAll('select').forEach(select => { select.value = ''; });
        }
      }
    });

    corpo.addEventListener('change', evento => {
      if (evento.target.name === 'bozo-modo') {
        const individual = corpo.querySelector('[data-modo="individual"]');
        const duplas = corpo.querySelector('[data-modo="duplas"]');
        const modo = evento.target.value;
        individual.classList.toggle('oculto', modo !== 'individual');
        duplas.classList.toggle('oculto', modo !== 'duplas');
      }
      atualizarResumo(corpo, jogo);
    });

    corpo.addEventListener('input', () => atualizarResumo(corpo, jogo));
  }

  function atualizarResumo(corpo, jogo, alvoResumo) {
    const resumo = alvoResumo || document.querySelector('.modal [data-resumo]');
    if (!resumo) return;
    try {
      const resultado = Formularios.coletar(jogo, corpo);
      const total = resultado.lancamentos.reduce((soma, item) => soma + item.pontos, 0);
      resumo.textContent = 'Total: ' + UI.pontos(total) + ' pts · ' + resultado.lancamentos.length + ' participante(s)';
    } catch (erro) {
      resumo.textContent = 'Preencha o resultado do jogo.';
    }
  }

  /* ------------------------------ lançamentos recentes ------------------------------ */

  function listarLancamentos() {
    const admin = Store.sessaoAtiva();
    const bloco = document.getElementById('bloco-lancamentos');
    if (!bloco) return;
    if (!admin) {
      bloco.classList.add('oculto');
      return;
    }
    const corpo = document.getElementById('corpo-lancamentos');
    const lancamentos = Store.listarHistorico({ tipo: 'jogo' }).slice(0, 12);
    bloco.classList.remove('oculto');

    if (!lancamentos.length) {
      corpo.innerHTML = '<tr><td colspan="4" class="tabela__vazio">Nenhum lançamento registrado ainda.</td></tr>';
      return;
    }

    corpo.innerHTML = lancamentos.map(item =>
      '<tr>' +
        '<td>' + UI.dataHora(item.dataISO) + '</td>' +
        '<td>' + UI.esc(item.jogoNome || '—') + '</td>' +
        '<td>' + UI.esc(item.participanteNome || '—') + '</td>' +
        '<td class="num pontos">+' + UI.pontos(item.pontos) + '</td>' +
      '</tr>'
    ).join('');
  }

  function atualizarTela() {
    UI.montarNavegacao();
    montarCartoes();
    listarLancamentos();
  }

  Store.aoAtualizar(atualizarTela);
  window.addEventListener('revellion:sessao-expirada', atualizarTela);
  Store.pronto().then(atualizarTela);
})();
