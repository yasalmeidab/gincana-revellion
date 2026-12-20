/* ============================================================
   Gincana Revellion — interface compartilhada
   ============================================================ */
(function (global) {
  'use strict';

  const Store = global.Store;

  const MENU = [
    { id: 'inicio', rotulo: 'Início', arquivo: 'index.html' },
    { id: 'ranking', rotulo: 'Ranking', arquivo: 'ranking.html' },
    { id: 'participantes', rotulo: 'Participantes', arquivo: 'participantes.html' },
    { id: 'jogos', rotulo: 'Jogos', arquivo: 'jogos.html' },
    { id: 'transferencias', rotulo: 'Transferências', arquivo: 'transferencias.html' },
    { id: 'admin', rotulo: 'Admin', arquivo: 'admin.html' }
  ];

  const GLITCH = '!<>-_\\/[]{}=+*^?#$%&@0123456789ABCDEFGHXYZ';

  function esc(valor) {
    return String(valor === null || valor === undefined ? '' : valor).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  const formatador = new Intl.NumberFormat('pt-BR');

  function pontos(valor) {
    return formatador.format(Number(valor) || 0);
  }

  function dataHora(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
      ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function dataCurta(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  function categoriaRotulo(categoria) {
    return (Store.CATEGORIAS[categoria] || { rotulo: categoria }).rotulo;
  }

  function espera(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /* ------------------------------ toasts ------------------------------ */

  function toast(mensagem, tipo) {
    let area = document.querySelector('.toasts');
    if (!area) {
      area = document.createElement('div');
      area.className = 'toasts';
      area.setAttribute('aria-live', 'polite');
      document.body.appendChild(area);
    }
    const item = document.createElement('div');
    item.className = 'toast toast--' + (tipo || 'ok');
    item.innerHTML = '<span class="toast__marca"></span><span>' + esc(mensagem) + '</span>';
    area.appendChild(item);
    setTimeout(() => {
      item.classList.add('saindo');
      setTimeout(() => item.remove(), 260);
    }, 4600);
  }

  /* ------------------------------ modal ------------------------------ */

  function modal(opcoes) {
    const overlay = document.createElement('div');
    overlay.className = 'modal';
    overlay.innerHTML =
      '<div class="modal__caixa ' + (opcoes.largo ? 'modal__caixa--largo' : '') + '" role="dialog" aria-modal="true">' +
        '<header class="modal__topo">' +
          '<div>' +
            '<h2 class="modal__titulo">' + esc(opcoes.titulo) + '</h2>' +
            (opcoes.subtitulo ? '<p class="modal__sub">' + esc(opcoes.subtitulo) + '</p>' : '') +
          '</div>' +
          '<button class="modal__fechar" type="button" data-fechar aria-label="Fechar">×</button>' +
        '</header>' +
        '<div class="modal__corpo">' + (opcoes.html || '') + '</div>' +
        '<footer class="modal__rodape">' +
          '<span class="modal__resumo" data-resumo></span>' +
          '<span class="modal__acoes">' +
            '<button class="btn btn--fantasma" type="button" data-cancelar>Cancelar</button>' +
            (opcoes.textoConfirmar ? '<button class="btn" type="button" data-confirmar>' + esc(opcoes.textoConfirmar) + '</button>' : '') +
          '</span>' +
        '</footer>' +
      '</div>';
    document.body.appendChild(overlay);
    document.body.classList.add('sem-rolagem');

    const corpo = overlay.querySelector('.modal__corpo');
    const botaoConfirmar = overlay.querySelector('[data-confirmar]');
    const resumo = overlay.querySelector('[data-resumo]');
    let fechando = false;

    function fechar(dispararCancelamento) {
      if (fechando) return;
      fechando = true;
      overlay.classList.add('saindo');
      document.body.classList.remove('sem-rolagem');
      setTimeout(() => overlay.remove(), 180);
      if (dispararCancelamento && opcoes.aoCancelar) opcoes.aoCancelar();
    }

    overlay.querySelectorAll('[data-fechar], [data-cancelar]').forEach(botao => {
      botao.addEventListener('click', () => fechar(true));
    });
    overlay.addEventListener('click', evento => {
      if (evento.target === overlay) fechar(true);
    });
    document.addEventListener('keydown', function aoEscapar(evento) {
      if (evento.key === 'Escape') {
        document.removeEventListener('keydown', aoEscapar);
        fechar(true);
      }
    });

    if (botaoConfirmar && opcoes.aoConfirmar) {
      botaoConfirmar.addEventListener('click', async () => {
        botaoConfirmar.disabled = true;
        const rotulo = botaoConfirmar.textContent;
        botaoConfirmar.textContent = 'Processando...';
        try {
          const resultado = await opcoes.aoConfirmar(corpo, { fechar, resumo });
          if (resultado !== false) fechar(false);
        } catch (erro) {
          toast(erro.message || 'Não foi possível concluir a ação.', 'erro');
        } finally {
          botaoConfirmar.disabled = false;
          botaoConfirmar.textContent = rotulo;
        }
      });
    }

    if (opcoes.aoMontar) opcoes.aoMontar(corpo, { resumo, overlay, fechar });

    return { overlay, corpo, resumo, fechar };
  }

  /* ------------------------------ navegação ------------------------------ */

  function montarNavegacao() {
    const alvo = document.getElementById('topo');
    if (!alvo) return;
    const pagina = document.body.dataset.pagina || '';
    const admin = Store.sessaoAtiva();
    const cfg = Store.obterConfig();

    alvo.innerHTML =
      '<div class="faixa faixa--topo"></div>' +
      '<div class="topo">' +
        '<div class="topo__interno container">' +
          '<a class="marca" href="index.html">' +
            '<span class="marca__nome">REVELLION</span>' +
            '<span class="marca__tag">Gincana · Dia 31</span>' +
          '</a>' +
          '<button class="topo__botao" type="button" aria-expanded="false" aria-controls="menu-principal" aria-label="Abrir menu">☰</button>' +
          '<nav class="menu" id="menu-principal">' +
            MENU.map(item =>
              '<a class="menu__link' + (item.id === pagina ? ' ativo' : '') + '" href="' + item.arquivo + '">' +
                item.rotulo +
                (item.id === 'admin' && admin ? '<span class="menu__ponto" title="Sessão administrativa ativa"></span>' : '') +
              '</a>'
            ).join('') +
          '</nav>' +
          '<span class="selo ' + (cfg.competicaoEncerrada ? 'selo--fim' : '') + '">' +
            (cfg.competicaoEncerrada ? 'Encerrada' : 'Em andamento') +
          '</span>' +
        '</div>' +
      '</div>';

    const botao = alvo.querySelector('.topo__botao');
    const interno = alvo.querySelector('.topo__interno');
    botao.addEventListener('click', () => {
      const aberto = interno.classList.toggle('aberto');
      botao.setAttribute('aria-expanded', String(aberto));
    });
  }

  /* ------------------------------ efeitos ------------------------------ */

  function aplicarGlitch(elemento) {
    const real = elemento.dataset.nome || elemento.textContent || '';
    if (!real) return;
    function quadro() {
      let saida = '';
      for (let i = 0; i < real.length; i++) {
        const caractere = real[i];
        if (caractere === ' ') { saida += ' '; continue; }
        saida += Math.random() < 0.12 ? caractere : GLITCH[Math.floor(Math.random() * GLITCH.length)];
      }
      elemento.textContent = saida;
    }
    quadro();
    const intervalo = setInterval(quadro, 90 + Math.random() * 120);
    elemento._intervaloGlitch = intervalo;
  }

  function confete(alvo, quantidade) {
    const cores = ['#ff2d9b', '#ffd400', '#22c8ff', '#ffffff'];
    for (let i = 0; i < (quantidade || 60); i++) {
      const pedaco = document.createElement('span');
      pedaco.className = 'confete';
      pedaco.style.left = Math.random() * 100 + '%';
      pedaco.style.background = cores[Math.floor(Math.random() * cores.length)];
      pedaco.style.animationDelay = (Math.random() * 0.5).toFixed(2) + 's';
      pedaco.style.animationDuration = (1.8 + Math.random() * 1.4).toFixed(2) + 's';
      pedaco.style.transform = 'rotate(' + Math.floor(Math.random() * 360) + 'deg)';
      alvo.appendChild(pedaco);
      setTimeout(() => pedaco.remove(), 3800);
    }
  }

  /* ------------------------------ auxiliares ------------------------------ */

  function opcoesParticipantes(selecionado) {
    return Store.listarParticipantes({ incluirInativos: false })
      .map(p => '<option value="' + esc(p.id) + '"' + (p.id === selecionado ? ' selected' : '') + '>' + esc(p.nome) + '</option>')
      .join('');
  }

  function exigirLogin() {
    if (Store.sessaoAtiva()) return true;
    toast('Entre no painel administrativo para continuar.', 'aviso');
    return false;
  }

  function baixarArquivo(nome, conteudo, tipo) {
    const blob = new Blob([conteudo], { type: tipo || 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nome;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  global.UI = {
    esc, pontos, dataHora, dataCurta, categoriaRotulo, espera,
    toast, modal, montarNavegacao, aplicarGlitch, confete,
    opcoesParticipantes, exigirLogin, baixarArquivo
  };
})(typeof window !== 'undefined' ? window : globalThis);
