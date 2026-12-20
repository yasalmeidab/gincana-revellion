/* ============================================================
   Gincana Revellion — página inicial
   ============================================================ */
(function () {
  'use strict';

  const Store = window.Store;
  const UI = window.UI;

  UI.montarNavegacao();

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

  /* ------------------------------ ranking censurado ------------------------------ */

  function montarRankingPublico() {
    const ranking = Store.listarRanking().slice(0, 8);
    const alvo = document.getElementById('ranking-publico');
    const nota = document.getElementById('ranking-nota');
    const cfg = Store.obterConfig();

    if (nota) {
      nota.textContent = cfg.rankingLiberado
        ? 'Ranking total liberado pelo administrador · nomes protegidos nesta página'
        : 'Ranking total aguardando liberação do administrador';
    }

    if (!ranking.length) {
      alvo.innerHTML = '<p class="tabela__vazio">Nenhum participante ativo no momento.</p>';
      return;
    }

    alvo.innerHTML = ranking.map(p =>
      '<div class="linha-publica">' +
        '<span class="nome-glitch" data-nome="' + UI.esc(p.nome) + '" aria-hidden="true">' + UI.esc(p.nome) + '</span>' +
        '<span class="sr-apenas">Nome protegido até a revelação do pódio</span>' +
        '<span class="linha-publica__pontos">' + UI.pontos(p.pontos) + ' pts</span>' +
      '</div>'
    ).join('');

    alvo.querySelectorAll('.nome-glitch').forEach(UI.aplicarGlitch);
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
      dica.textContent = 'O administrador ainda não liberou a divulgação do pódio.';
      status.textContent = 'Aguardando liberação';
      return;
    }

    if (!ranking.length) {
      botao.disabled = true;
      dica.textContent = 'Ainda não há participantes com pontuação para revelar.';
      status.textContent = 'Sem dados';
      return;
    }

    botao.disabled = false;
    dica.textContent = 'A revelação acontece do 3º para o 1º lugar.';
    status.textContent = 'Pódio liberado';

    botao.addEventListener('click', revelarPodio);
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

  montarNumeros();
  montarRankingPublico();
  prepararPodio();
})();
