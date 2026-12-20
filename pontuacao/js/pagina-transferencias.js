/* ============================================================
   Gincana Revellion — página de transferências
   ============================================================ */
(function () {
  'use strict';

  const Store = window.Store;
  const UI = window.UI;

  UI.montarNavegacao();

  const formulario = document.getElementById('form-transferencia');
  const remetente = document.getElementById('remetente');
  const destinatario = document.getElementById('destinatario');
  const valor = document.getElementById('valor');
  const senha = document.getElementById('senha');
  const saldoRemetente = document.getElementById('saldo-remetente');
  const botaoTransferir = document.getElementById('btn-solicitar');
  let processando = false;

  function encerrada() {
    return !!Store.obterConfig().competicaoEncerrada;
  }

  /* ------------------------------ selects ------------------------------ */

  function preencherSelects() {
    const ativos = Store.listarParticipantes({ incluirInativos: false });
    const opcoes = '<option value="">Selecione...</option>' + ativos.map(p =>
      '<option value="' + UI.esc(p.id) + '">' + UI.esc(p.nome) + ' · ' + UI.pontos(p.pontos) + ' pts</option>'
    ).join('');
    remetente.innerHTML = opcoes;
    destinatario.innerHTML = opcoes;
  }

  /* ------------------------------ cálculo ------------------------------ */

  function atualizarCalculo() {
    const participante = Store.buscarParticipante(remetente.value);
    const quantidade = Math.round(Number(valor.value) || 0);

    saldoRemetente.textContent = participante
      ? 'Saldo disponível: ' + UI.pontos(participante.pontos) + ' pontos · ' + UI.categoriaRotulo(participante.categoria)
      : 'Selecione o remetente para ver o saldo.';

    const campos = {
      enviado: document.getElementById('calc-enviado'),
      taxa: document.getElementById('calc-taxa'),
      liquido: document.getElementById('calc-liquido'),
      fora: document.getElementById('calc-fora')
    };

    if (!participante || quantidade <= 0) {
      campos.enviado.textContent = '—';
      campos.taxa.textContent = '—';
      campos.liquido.textContent = '—';
      campos.fora.textContent = '—';
      return;
    }

    const calculo = Store.calcularTransferencia(participante.categoria, quantidade);
    campos.enviado.textContent = UI.pontos(quantidade) + ' pts';
    campos.taxa.textContent = Math.round(calculo.percentual * 100) + '% (' + UI.pontos(calculo.taxa) + ' pts)';
    campos.liquido.textContent = UI.pontos(calculo.liquido) + ' pts';
    campos.fora.textContent = UI.pontos(calculo.taxa) + ' pts';
  }

  /* ------------------------------ transferência ------------------------------ */

  formulario.addEventListener('submit', async evento => {
    evento.preventDefault();
    if (processando) return;
    try {
      if (encerrada()) throw new Error('A competição está encerrada. Não é possível transferir pontos.');
      if (!remetente.value) throw new Error('Selecione quem vai enviar os pontos.');
      if (!destinatario.value) throw new Error('Selecione quem vai receber os pontos.');
      if (!senha.value) throw new Error('Informe a palavra-chave administrativa.');

      processando = true;
      botaoTransferir.disabled = true;
      const rotulo = botaoTransferir.textContent;
      botaoTransferir.textContent = 'Conferindo palavra-chave...';
      try {
        const transferencia = await Store.realizarTransferencia({
          remetenteId: remetente.value,
          destinatarioId: destinatario.value,
          valor: valor.value,
          senha: senha.value
        });
        UI.toast('Transferência liberada: ' + UI.pontos(transferencia.liquido) + ' pts para ' + transferencia.destinatarioNome + '.');
        formulario.reset();
        valor.value = 10;
      } finally {
        processando = false;
        botaoTransferir.textContent = rotulo;
        if (encerrada()) {
          botaoTransferir.disabled = true;
          botaoTransferir.textContent = 'Competição encerrada';
        } else {
          botaoTransferir.disabled = false;
        }
      }
      renderizar();
    } catch (erro) {
      UI.toast(erro.message, 'erro');
    }
  });

  /* ------------------------------ histórico ------------------------------ */

  function renderizarHistorico() {
    const lista = Store.listarTransferencias();
    const corpo = document.getElementById('corpo-historico');
    const nota = document.getElementById('nota-historico');
    if (nota) nota.textContent = lista.length ? lista.length + ' transferência(s) registrada(s)' : 'Nenhuma transferência ainda';

    if (!lista.length) {
      corpo.innerHTML = '<tr><td colspan="7" class="tabela__vazio">Nenhuma transferência realizada ainda.</td></tr>';
      return;
    }

    corpo.innerHTML = lista.map(t =>
      '<tr>' +
        '<td>' + UI.dataHora(t.criadaEm) + '</td>' +
        '<td>' + UI.esc(t.remetenteNome) + '<br><span class="campo__dica">' + UI.categoriaRotulo(t.remetenteCategoria) + '</span></td>' +
        '<td>' + UI.esc(t.destinatarioNome) + '</td>' +
        '<td class="num">' + UI.pontos(t.valor) + '</td>' +
        '<td class="num">' + UI.pontos(t.taxa) + '</td>' +
        '<td class="num pontos">' + UI.pontos(t.liquido) + '</td>' +
        '<td><span class="tag tag--' + UI.esc(t.status) + '">' + UI.esc(t.status) + '</span></td>' +
      '</tr>'
    ).join('');
  }

  function renderizar() {
    preencherSelects();
    atualizarCalculo();
    renderizarHistorico();
  }

  remetente.addEventListener('change', atualizarCalculo);
  valor.addEventListener('input', atualizarCalculo);

  if (encerrada()) {
    botaoTransferir.disabled = true;
    botaoTransferir.textContent = 'Competição encerrada';
  }

  renderizar();
})();
