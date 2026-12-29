/* ============================================================
   Gincana Revellion — página de participantes
   ============================================================ */
(function () {
  'use strict';

  const Store = window.Store;
  const UI = window.UI;

  const corpo = document.getElementById('corpo-participantes');
  const busca = document.getElementById('busca');
  const filtro = document.getElementById('filtro-categoria');
  const botaoNovo = document.getElementById('btn-novo');

  function renderizar() {
    const admin = Store.sessaoAtiva();
    botaoNovo.classList.toggle('oculto', !admin);
    document.getElementById('col-acoes').classList.toggle('oculto', !admin);

    const termo = busca.value.trim().toLowerCase();
    const categoria = filtro.value;
    let lista = Store.listarParticipantes();

    if (categoria) lista = lista.filter(p => p.categoria === categoria);
    if (termo) lista = lista.filter(p => p.nome.toLowerCase().includes(termo));

    if (!lista.length) {
      corpo.innerHTML = '<tr><td colspan="' + (admin ? 5 : 4) + '" class="tabela__vazio">Nenhum participante encontrado.</td></tr>';
      return;
    }

    corpo.innerHTML = lista.map(p =>
      '<tr data-id="' + UI.esc(p.id) + '">' +
        '<td><strong>' + UI.esc(p.nome) + '</strong></td>' +
        '<td><span class="tag tag--' + UI.esc(p.categoria) + '">' + UI.categoriaRotulo(p.categoria) + '</span></td>' +
        '<td class="num pontos">' + UI.pontos(p.pontos) + '</td>' +
        '<td>' + (p.ativo ? '<span class="tag">Ativo</span>' : '<span class="tag tag--off">Desativado</span>') + '</td>' +
        (admin
          ? '<td>' +
              '<button class="btn btn--fantasma btn--mini" type="button" data-editar>Editar</button> ' +
              '<button class="btn btn--fantasma btn--mini" type="button" data-alternar>' + (p.ativo ? 'Desativar' : 'Reativar') + '</button>' +
            '</td>'
          : '') +
      '</tr>'
    ).join('');

    if (admin) ligarAcoes();
  }

  function ligarAcoes() {
    corpo.querySelectorAll('tr[data-id]').forEach(linha => {
      const participante = Store.buscarParticipante(linha.dataset.id);
      if (!participante) return;

      const editar = linha.querySelector('[data-editar]');
      const alternar = linha.querySelector('[data-alternar]');

      if (editar) {
        editar.addEventListener('click', () => abrirEdicao(participante));
      }
      if (alternar) {
        alternar.addEventListener('click', async () => {
          const acao = participante.ativo ? 'desativar' : 'reativar';
          if (!window.confirm('Deseja ' + acao + ' ' + participante.nome + '?')) return;
          try {
            await Store.definirAtivo(participante.id, !participante.ativo);
            UI.toast('Participante ' + (participante.ativo ? 'desativado' : 'reativado') + '.');
          } catch (erro) {
            UI.toast(erro.message, 'erro');
          }
        });
      }
    });
  }

  function formularioParticipante(dados) {
    return '<div class="campo">' +
        '<label class="campo__rotulo" for="nome-participante">Nome</label>' +
        '<input type="text" id="nome-participante" maxlength="40" value="' + UI.esc(dados ? dados.nome : '') + '" autocomplete="off">' +
      '</div>' +
      '<div class="campo">' +
        '<label class="campo__rotulo" for="categoria-participante">Categoria</label>' +
        '<select id="categoria-participante">' +
          '<option value="adulto"' + (dados && dados.categoria === 'adulto' ? ' selected' : '') + '>Adulto</option>' +
          '<option value="crianca"' + (dados && dados.categoria === 'crianca' ? ' selected' : '') + '>Criança</option>' +
        '</select>' +
      '</div>' +
      '<div class="dica">Cada participante começa com 0 pontos e recebe um identificador único. Não são permitidos nomes duplicados.</div>';
  }

  function abrirEdicao(participante) {
    UI.modal({
      titulo: 'Editar participante',
      subtitulo: participante.nome,
      html: formularioParticipante(participante),
      textoConfirmar: 'Salvar',
      aoConfirmar: async corpoModal => {
        const nome = corpoModal.querySelector('#nome-participante').value;
        const categoria = corpoModal.querySelector('#categoria-participante').value;
        await Store.editarParticipante(participante.id, { nome, categoria });
        UI.toast('Participante atualizado.');
        return true;
      }
    });
  }

  botaoNovo.addEventListener('click', () => {
    UI.modal({
      titulo: 'Novo participante',
      subtitulo: 'Cadastro manual pelo administrador',
      html: formularioParticipante(null),
      textoConfirmar: 'Cadastrar',
      aoConfirmar: async corpoModal => {
        const nome = corpoModal.querySelector('#nome-participante').value;
        const categoria = corpoModal.querySelector('#categoria-participante').value;
        await Store.adicionarParticipante(nome, categoria);
        UI.toast('Participante cadastrado.');
        return true;
      }
    });
  });

  busca.addEventListener('input', renderizar);
  filtro.addEventListener('change', renderizar);
  Store.aoAtualizar(() => {
    UI.montarNavegacao();
    renderizar();
  });
  window.addEventListener('revellion:sessao-expirada', renderizar);
  Store.pronto().then(() => {
    UI.montarNavegacao();
    renderizar();
  });
})();
