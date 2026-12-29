/* ============================================================
   Gincana Revellion — página inicial
   ============================================================ */
(function () {
  'use strict';

  const Store = window.Store;
  const UI = window.UI;

  /* ------------------------------ números ------------------------------ */

  function montarNumeros() {
    const stats = Store.estatisticas();
    const dados = [
      { valor: UI.pontos(stats.ativos), rotulo: 'Participantes' },
      { valor: UI.pontos(stats.adultos), rotulo: 'Adultos' },
      { valor: UI.pontos(stats.criancas), rotulo: 'Crianças' },
      { valor: UI.pontos(stats.pontosEmCirculacao), rotulo: 'Pontos em jogo' },
      { valor: UI.pontos(stats.lancamentos), rotulo: 'Lançamentos' }
    ];
    document.getElementById('numeros').innerHTML = dados.map(item =>
      '<div class="numero"><div class="numero__valor">' + item.valor + '</div><div class="numero__rotulo">' + item.rotulo + '</div></div>'
    ).join('');
  }

  /* ------------------------------ ranking público ------------------------------ */

  function montarRankingPublico() {
    const ranking = Store.listarRanking().slice(0, 8);
    const alvo = document.getElementById('ranking-publico');
    const nota = document.getElementById('ranking-nota');

    if (nota) nota.textContent = 'Classificação atualizada ao vivo';

    if (!ranking.length) {
      alvo.innerHTML = '<p class="tabela__vazio">Nenhum participante ativo no momento.</p>';
      return;
    }

    alvo.innerHTML = ranking.map((p, indice) =>
      '<div class="linha-publica' + (indice < 3 ? ' linha-publica--top' : '') + '">' +
        '<span class="linha-publica__nome">' + UI.esc(p.nome) + '</span>' +
        '<span class="linha-publica__pontos">' + UI.pontos(p.pontos) + ' pts</span>' +
      '</div>'
    ).join('');
  }

  /* ------------------------------ pódio ------------------------------ */

  const estadoPodio = { revelando: false, revelado: false };

  function prepararPodio() {
    const cfg = Store.obterConfig();
    const botao = document.getElementById('btn-podio');
    const dica = document.getElementById('podio-dica');
    const status = document.getElementById('podio-status');
    const ranking = Store.listarRanking();

    if (!cfg.podioLiberado) {
      botao.disabled = true;
      botao.textContent = 'Revelar pódio';
      dica.textContent = 'O administrador ainda não liberou a divulgação do pódio.';
      status.textContent = 'Aguardando liberação';
      return;
    }

    if (!ranking.length) {
      botao.disabled = true;
      botao.textContent = 'Revelar pódio';
      dica.textContent = 'Ainda não há participantes com pontuação para revelar.';
      status.textContent = 'Sem dados';
      return;
    }

    botao.disabled = false;
    botao.textContent = estadoPodio.revelado ? 'Revelar novamente' : 'Revelar pódio';
    dica.textContent = 'A revelação acontece do 3º para o 1º lugar.';
    status.textContent = estadoPodio.revelado ? 'Pódio revelado' : 'Pódio liberado';
  }

  async function revelarPodio() {
    if (estadoPodio.revelando) return;
    const ranking = Store.listarRanking();
    const botao = document.getElementById('btn-podio');
    const status = document.getElementById('podio-status');
    const palco = document.getElementById('podio-palco');

    if (!ranking.length) {
      UI.toast('Não há participantes para o pódio.', 'aviso');
      return;
    }

    estadoPodio.revelando = true;
    botao.disabled = true;
    botao.textContent = 'Revelando...';

    palco.querySelectorAll('.podio__lugar').forEach(lugar => {
      lugar.classList.remove('revelado');
      lugar.querySelector('[data-nome-podio]').textContent = '???';
      lugar.querySelector('[data-pontos-podio]').textContent = '— pts';
    });

    for (const posicao of [3, 2, 1]) {
      const participante = ranking[posicao - 1];
      const lugar = palco.querySelector('[data-lugar="' + posicao + '"]');
      if (!participante || !lugar) continue;

      status.textContent = 'Revelando o ' + posicao + 'º lugar...';
      await UI.espera(650);

      lugar.querySelector('[data-nome-podio]').textContent = participante.nome;
      lugar.querySelector('[data-pontos-podio]').textContent = UI.pontos(participante.pontos) + ' pts';
      lugar.classList.add('revelado');

      if (posicao === 1) {
        UI.confete(palco, 70);
        status.textContent = 'Pódio completo!';
      }
      await UI.espera(posicao === 1 ? 900 : 1250);
    }

    estadoPodio.revelando = false;
    estadoPodio.revelado = true;
    botao.disabled = false;
    botao.textContent = 'Revelar novamente';
  }

  /* ------------------------------ início ------------------------------ */

  function atualizarTela() {
    UI.montarNavegacao();
    montarNumeros();
    montarRankingPublico();
    prepararPodio();
  }

  document.getElementById('btn-podio').addEventListener('click', revelarPodio);
  Store.aoAtualizar(() => {
    if (!estadoPodio.revelando) atualizarTela();
  });

  Store.pronto().then(() => {
    UI.montarNavegacao();
    atualizarTela();
  });
})();
