/* ============================================================
   Gincana Revellion — página de ranking
   ============================================================ */
(function () {
  'use strict';

  const Store = window.Store;
  const UI = window.UI;

  function montarRanking() {
    const ranking = Store.listarRanking();
    const corpo = document.getElementById('ranking-corpo');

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

  /* ------------------------------ desempate (admin) ------------------------------ */

  function montarDesempate() {
    const bloco = document.getElementById('bloco-desempate');
    if (!Store.sessaoAtiva()) {
      bloco.classList.add('oculto');
      return;
    }
    const lista = document.getElementById('lista-desempate');
    const grupos = Store.gruposEmpate();
    bloco.classList.remove('oculto');

    if (!grupos.length) {
      lista.innerHTML = '<div class="dica">Não há empates na classificação no momento.</div>';
      return;
    }

    lista.innerHTML = grupos.map((grupo, indiceGrupo) => {
      const itens = grupo.itens.map(p =>
        '<li class="item-lista" data-id="' + UI.esc(p.id) + '">' +
          '<span>' + UI.esc(p.nome) + ' <span class="tag">' + UI.pontos(p.pontos) + ' pts</span></span>' +
          '<span>' +
            '<button class="btn btn--fantasma btn--mini" type="button" data-mover="cima" aria-label="Subir">↑</button> ' +
            '<button class="btn btn--fantasma btn--mini" type="button" data-mover="baixo" aria-label="Descer">↓</button>' +
          '</span>' +
        '</li>'
      ).join('');

      const decisao = grupo.decisao;
      return '<div class="item-lista" style="display:block" data-grupo="' + indiceGrupo + '">' +
        '<div class="bloco__topo" style="margin-bottom:10px">' +
          '<strong>' + UI.pontos(grupo.pontos) + ' pontos · ' + grupo.itens.length + ' empatados</strong>' +
          (decisao ? '<span class="tag tag--aprovada">Decisão registrada</span>' : '<span class="tag tag--pendente">Sem decisão</span>') +
        '</div>' +
        '<ul class="lista-simples" style="list-style:none;padding:0;margin:0 0 12px">' + itens + '</ul>' +
        (decisao
          ? '<p class="item-lista__info">Justificativa: ' + UI.esc(decisao.justificativa) + ' · ' + UI.dataHora(decisao.dataISO) + '</p>'
          : '') +
        '<div class="campo" style="margin-bottom:10px">' +
          '<label class="campo__rotulo" for="just-' + indiceGrupo + '">Justificativa da decisão</label>' +
          '<input type="text" id="just-' + indiceGrupo + '" data-justificativa placeholder="Ex.: critério de sorteio, idade, ordem de chegada...">' +
        '</div>' +
        '<button class="btn btn--mini" type="button" data-salvar>Salvar ordem</button>' +
      '</div>';
    }).join('');

    lista.querySelectorAll('[data-grupo]').forEach(blocoGrupo => {
      const ul = blocoGrupo.querySelector('ul');
      blocoGrupo.querySelectorAll('[data-mover]').forEach(botao => {
        botao.addEventListener('click', () => {
          const item = botao.closest('li');
          if (botao.dataset.mover === 'cima' && item.previousElementSibling) {
            ul.insertBefore(item, item.previousElementSibling);
          } else if (botao.dataset.mover === 'baixo' && item.nextElementSibling) {
            ul.insertBefore(item.nextElementSibling, item);
          }
        });
      });

      blocoGrupo.querySelector('[data-salvar]').addEventListener('click', async () => {
        const ids = [...ul.querySelectorAll('li')].map(li => li.dataset.id);
        const justificativa = blocoGrupo.querySelector('[data-justificativa]').value;
        try {
          await Store.definirDesempate(ids, ids, justificativa);
          UI.toast('Desempate registrado.');
          atualizarTela();
        } catch (erro) {
          UI.toast(erro.message, 'erro');
        }
      });
    });
  }

  function atualizarTela() {
    UI.montarNavegacao();
    montarRanking();
    montarDesempate();
  }

  Store.aoAtualizar(atualizarTela);
  Store.pronto().then(atualizarTela);
  window.addEventListener('revellion:sessao-expirada', atualizarTela);
})();
