/* ============================================================
   Gincana Revellion — camada de dados (localStorage)
   ============================================================ */
(function (global) {
  'use strict';

  const Seguranca = global.Seguranca;

  const CHAVE = {
    instalado: 'revellion:instalado',
    participantes: 'revellion:participantes',
    lancamentos: 'revellion:lancamentos',
    transferencias: 'revellion:transferencias',
    config: 'revellion:config',
    jogos: 'revellion:jogos',
    sessao: 'revellion:sessao'
  };

  const CHAVE_SESSAO = 'revellion:sessao-admin';
  const DURACAO_SESSAO = 2 * 60 * 60 * 1000;

  const CATEGORIAS = {
    adulto: { rotulo: 'Adulto', taxa: 0.25 },
    crianca: { rotulo: 'Criança', taxa: 0.20 }
  };

  const PARTICIPANTES_INICIAIS = [
    ['Alice', 'crianca'], ['Aldeir', 'adulto'], ['Ana', 'adulto'], ['Ana Cláudia', 'adulto'],
    ['Augusto', 'crianca'], ['Aurora', 'crianca'], ['Cláudio', 'adulto'], ['Denise', 'adulto'],
    ['Ene', 'adulto'], ['Gesiel', 'adulto'], ['Gilberto', 'adulto'], ['Guilherme', 'adulto'],
    ['Gustavo', 'adulto'], ['Hugo', 'adulto'], ['Luciana', 'adulto'], ['Natália', 'adulto'],
    ['Neia', 'adulto'], ['Oseas', 'adulto'], ['Queila', 'adulto'], ['Robson', 'adulto'],
    ['Stephanny', 'adulto'], ['Suliane', 'adulto'], ['Théo', 'crianca'], ['Uderson', 'adulto'],
    ['William', 'adulto'], ['Yasmin', 'adulto'], ['Zefinha', 'adulto']
  ];

  /* --------------------------- utilidades --------------------------- */

  function criarId(prefixo) {
    return prefixo + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function ler(chave, padrao) {
    try {
      const bruto = global.localStorage.getItem(chave);
      if (bruto === null) return padrao;
      const valor = JSON.parse(bruto);
      return valor === null || valor === undefined ? padrao : valor;
    } catch (erro) {
      console.warn('Falha ao ler', chave, erro);
      return padrao;
    }
  }

  function gravar(chave, valor) {
    try {
      global.localStorage.setItem(chave, JSON.stringify(valor));
    } catch (erro) {
      throw new Error('Não foi possível salvar no navegador. O armazenamento pode estar cheio ou bloqueado.');
    }
  }

  function normalizarNome(nome) {
    return String(nome || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function configPadrao() {
    return {
      versao: 1,
      criadoEm: new Date().toISOString(),
      competicaoEncerrada: false,
      podioLiberado: false,
      rankingLiberado: false,
      senha: null,
      apostas: { bexigas: 10 },
      desempates: {}
    };
  }

  function obterConfig() {
    const salvo = ler(CHAVE.config, null);
    const base = configPadrao();
    if (!salvo) return base;
    const cfg = Object.assign({}, base, salvo);
    cfg.apostas = Object.assign({}, base.apostas, salvo.apostas || {});
    cfg.desempates = salvo.desempates || {};
    return cfg;
  }

  function salvarConfig(cfg) { gravar(CHAVE.config, cfg); }

  function sementeParticipantes() {
    return PARTICIPANTES_INICIAIS
      .map(([nome, categoria]) => ({
        id: 'p_' + normalizarNome(nome).replace(/[^a-z0-9]+/g, '-'),
        nome, categoria, pontos: 0, ativo: true, criadoEm: new Date().toISOString()
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  function iniciar() {
    const jaInstalado = global.localStorage.getItem(CHAVE.instalado) !== null;
    if (!jaInstalado) {
      gravar(CHAVE.participantes, sementeParticipantes());
      gravar(CHAVE.lancamentos, []);
      gravar(CHAVE.transferencias, []);
      gravar(CHAVE.config, configPadrao());
      global.localStorage.setItem(CHAVE.instalado, new Date().toISOString());
      return;
    }
    if (global.localStorage.getItem(CHAVE.config) === null) gravar(CHAVE.config, configPadrao());
    if (global.localStorage.getItem(CHAVE.participantes) === null) gravar(CHAVE.participantes, []);
    if (global.localStorage.getItem(CHAVE.lancamentos) === null) gravar(CHAVE.lancamentos, []);
    if (global.localStorage.getItem(CHAVE.transferencias) === null) gravar(CHAVE.transferencias, []);
  }

  /* ------------------------- autenticação ------------------------- */

  function abrirSessao() {
    try { global.sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify({ em: Date.now() })); } catch (e) { /* ignora */ }
  }

  function sessaoAtiva() {
    try {
      const bruto = global.sessionStorage.getItem(CHAVE_SESSAO);
      if (!bruto) return false;
      const dados = JSON.parse(bruto);
      if (!dados || !dados.em || Date.now() - dados.em > DURACAO_SESSAO) {
        global.sessionStorage.removeItem(CHAVE_SESSAO);
        return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function sair() {
    try { global.sessionStorage.removeItem(CHAVE_SESSAO); } catch (e) { /* ignora */ }
  }

  function exigirAdmin() {
    if (!sessaoAtiva()) throw new Error('Ação administrativa: faça login no painel administrativo.');
  }

  function temSenha() {
    const cfg = obterConfig();
    return !!(cfg.senha && cfg.senha.hash);
  }

  async function verificarSenha(senha) {
    const cfg = obterConfig();
    if (!cfg.senha) return false;
    return Seguranca.conferirCredencial(String(senha || ''), cfg.senha);
  }

  async function entrar(senha) {
    const cfg = obterConfig();
    if (!cfg.senha) throw new Error('Ainda não existe palavra-chave cadastrada.');
    const ok = await Seguranca.conferirCredencial(String(senha || ''), cfg.senha);
    if (!ok) throw new Error('Palavra-chave incorreta.');
    abrirSessao();
    return true;
  }

  async function definirSenha(novaSenha, senhaAtual) {
    novaSenha = String(novaSenha || '');
    if (novaSenha.length < 6) throw new Error('A palavra-chave deve ter pelo menos 6 caracteres.');
    const cfg = obterConfig();
    if (cfg.senha) {
      const ok = await Seguranca.conferirCredencial(String(senhaAtual || ''), cfg.senha);
      if (!ok) throw new Error('Palavra-chave atual incorreta.');
    }
    cfg.senha = await Seguranca.criarCredencial(novaSenha);
    salvarConfig(cfg);
    abrirSessao();
    return true;
  }

  /* ------------------------- participantes ------------------------- */

  function listarParticipantes(opcoes) {
    const todos = ler(CHAVE.participantes, []);
    const filtrados = (opcoes && opcoes.incluirInativos === false) ? todos.filter(p => p.ativo) : todos;
    return filtrados.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  function buscarParticipante(id) {
    return ler(CHAVE.participantes, []).find(p => p.id === id) || null;
  }

  function adicionarParticipante(nome, categoria) {
    exigirAdmin();
    nome = String(nome || '').trim().replace(/\s+/g, ' ');
    if (nome.length < 2) throw new Error('Informe o nome do participante.');
    if (!CATEGORIAS[categoria]) throw new Error('Categoria inválida.');
    const lista = ler(CHAVE.participantes, []);
    const chave = normalizarNome(nome);
    if (lista.some(p => normalizarNome(p.nome) === chave)) {
      throw new Error('Já existe um participante com esse nome.');
    }
    const novo = {
      id: criarId('p'), nome, categoria, pontos: 0, ativo: true, criadoEm: new Date().toISOString()
    };
    lista.push(novo);
    gravar(CHAVE.participantes, lista);
    registrarLog('participante', 'Participante adicionado: ' + nome + ' (' + CATEGORIAS[categoria].rotulo + ').');
    return novo;
  }

  function editarParticipante(id, dados) {
    exigirAdmin();
    const lista = ler(CHAVE.participantes, []);
    const p = lista.find(x => x.id === id);
    if (!p) throw new Error('Participante não encontrado.');
    const nome = String((dados && dados.nome) || '').trim().replace(/\s+/g, ' ');
    const categoria = dados && dados.categoria;
    if (nome.length < 2) throw new Error('Informe o nome do participante.');
    if (!CATEGORIAS[categoria]) throw new Error('Categoria inválida.');
    const chave = normalizarNome(nome);
    if (lista.some(x => x.id !== id && normalizarNome(x.nome) === chave)) {
      throw new Error('Já existe um participante com esse nome.');
    }
    const antes = p.nome + ' (' + CATEGORIAS[p.categoria].rotulo + ')';
    p.nome = nome;
    p.categoria = categoria;
    gravar(CHAVE.participantes, lista);
    registrarLog('participante', 'Participante editado: ' + antes + ' → ' + nome + ' (' + CATEGORIAS[categoria].rotulo + ').');
    return p;
  }

  function definirAtivo(id, ativo) {
    exigirAdmin();
    const lista = ler(CHAVE.participantes, []);
    const p = lista.find(x => x.id === id);
    if (!p) throw new Error('Participante não encontrado.');
    p.ativo = !!ativo;
    gravar(CHAVE.participantes, lista);
    registrarLog('participante', (p.ativo ? 'Participante reativado: ' : 'Participante desativado: ') + p.nome + '.');
    return p;
  }

  /* ------------------------- histórico ------------------------- */

  function registrarLog(tipo, descricao) {
    const historico = ler(CHAVE.lancamentos, []);
    historico.push({
      id: criarId('l'), eventoId: null, dataISO: new Date().toISOString(),
      tipo, jogoId: null, jogoNome: null, participanteId: null, participanteNome: null,
      pontos: 0, motivo: descricao, admin: 'Administrador', extras: null, assinatura: null
    });
    gravar(CHAVE.lancamentos, historico);
  }

  function listarHistorico(filtros) {
    filtros = filtros || {};
    let lista = ler(CHAVE.lancamentos, []).slice();
    if (filtros.tipo) lista = lista.filter(l => l.tipo === filtros.tipo);
    if (filtros.jogoId) lista = lista.filter(l => l.jogoId === filtros.jogoId);
    if (filtros.participanteId) lista = lista.filter(l => l.participanteId === filtros.participanteId || (l.extras && Array.isArray(l.extras.integrantes) && l.extras.integrantes.includes(filtros.participanteId)));
    if (filtros.termo) {
      const termo = normalizarNome(filtros.termo);
      lista = lista.filter(l =>
        normalizarNome(l.participanteNome || '').includes(termo) ||
        normalizarNome(l.motivo || '').includes(termo) ||
        normalizarNome(l.jogoNome || '').includes(termo) ||
        normalizarNome(l.admin || '').includes(termo)
      );
    }
    lista.sort((a, b) => (b.dataISO || '').localeCompare(a.dataISO || ''));
    if (filtros.limite) lista = lista.slice(0, filtros.limite);
    return lista;
  }

  function existeAssinatura(assinatura) {
    if (!assinatura) return null;
    const historico = ler(CHAVE.lancamentos, []);
    for (let i = historico.length - 1; i >= 0; i--) {
      if (historico[i].assinatura === assinatura) return historico[i];
    }
    return null;
  }

  /* ------------------------- lançamentos ------------------------- */

  function registrarEvento(dados) {
    exigirAdmin();
    const cfg = obterConfig();
    if (cfg.competicaoEncerrada) throw new Error('A competição está encerrada. Reabra no painel para lançar pontos.');
    const itens = (dados && dados.lancamentos) || [];
    if (!itens.length) throw new Error('Nenhum ponto para registrar.');

    const participantes = ler(CHAVE.participantes, []);
    const porId = new Map(participantes.map(p => [p.id, p]));
    const historico = ler(CHAVE.lancamentos, []);
    const eventoId = criarId('ev');
    const dataISO = new Date().toISOString();
    const aplicados = [];

    itens.forEach(item => {
      const p = porId.get(item.participanteId);
      if (!p) throw new Error('Participante não encontrado no lançamento.');
      if (!p.ativo) throw new Error(p.nome + ' está desativado e não pode receber pontos.');
      const pontos = Math.round(Number(item.pontos) || 0);
      if (!pontos) return;
      p.pontos += pontos;
      historico.push({
        id: criarId('l'), eventoId, dataISO, tipo: 'jogo',
        jogoId: dados.jogoId || null, jogoNome: dados.jogoNome || null,
        participanteId: p.id, participanteNome: p.nome,
        pontos, motivo: item.motivo || dados.jogoNome || 'Lançamento de jogo',
        admin: dados.admin || 'Administrador',
        extras: item.extras || dados.extras || null,
        assinatura: dados.assinatura || null
      });
      aplicados.push({ participanteId: p.id, nome: p.nome, pontos, motivo: item.motivo || '' });
    });

    if (!aplicados.length) throw new Error('Nenhum ponto para registrar.');
    gravar(CHAVE.participantes, participantes);
    gravar(CHAVE.lancamentos, historico);
    return { eventoId, dataISO, aplicados };
  }

  function ajustarPontos(participanteId, pontos, justificativa) {
    exigirAdmin();
    const cfg = obterConfig();
    if (cfg.competicaoEncerrada) throw new Error('A competição está encerrada. Reabra no painel para corrigir pontos.');
    justificativa = String(justificativa || '').trim();
    if (justificativa.length < 3) throw new Error('Toda correção administrativa exige justificativa.');
    const valor = Math.round(Number(pontos));
    if (!Number.isFinite(valor) || valor === 0) throw new Error('Informe uma quantidade de pontos diferente de zero.');
    const participantes = ler(CHAVE.participantes, []);
    const p = participantes.find(x => x.id === participanteId);
    if (!p) throw new Error('Participante não encontrado.');
    const novoSaldo = p.pontos + valor;
    if (novoSaldo < 0) throw new Error('O saldo não pode ficar negativo (' + p.nome + ' tem ' + p.pontos + ' pontos).');
    p.pontos = novoSaldo;
    gravar(CHAVE.participantes, participantes);
    const historico = ler(CHAVE.lancamentos, []);
    historico.push({
      id: criarId('l'), eventoId: criarId('ev'), dataISO: new Date().toISOString(),
      tipo: 'ajuste', jogoId: 'ajuste', jogoNome: 'Correção administrativa',
      participanteId: p.id, participanteNome: p.nome,
      pontos: valor, motivo: justificativa, admin: 'Administrador', extras: null, assinatura: null
    });
    gravar(CHAVE.lancamentos, historico);
    return { participante: p, saldoAnterior: novoSaldo - valor, saldoNovo: novoSaldo };
  }

  /* ------------------------- transferências ------------------------- */

  function taxaDaCategoria(categoria) {
    return (CATEGORIAS[categoria] || CATEGORIAS.adulto).taxa;
  }

  function calcularTransferencia(categoria, valor) {
    valor = Math.round(Number(valor) || 0);
    const percentual = taxaDaCategoria(categoria);
    const liquido = Math.floor(valor * (1 - percentual));
    const taxa = valor - liquido;
    return { percentual, taxa, liquido };
  }

  function listarTransferencias() {
    return ler(CHAVE.transferencias, []).slice().sort((a, b) => (b.criadaEm || '').localeCompare(a.criadaEm || ''));
  }

  function criarTransferencia(dados) {
    const cfg = obterConfig();
    if (cfg.competicaoEncerrada) throw new Error('A competição está encerrada. Não é possível solicitar transferências.');
    const participantes = ler(CHAVE.participantes, []);
    const remetente = participantes.find(p => p.id === (dados && dados.remetenteId));
    const destinatario = participantes.find(p => p.id === (dados && dados.destinatarioId));
    if (!remetente || !destinatario) throw new Error('Selecione remetente e destinatário.');
    if (remetente.id === destinatario.id) throw new Error('O destinatário deve ser outro participante.');
    if (!remetente.ativo) throw new Error(remetente.nome + ' está desativado e não pode enviar pontos.');
    if (!destinatario.ativo) throw new Error(destinatario.nome + ' está desativado e não pode receber pontos.');
    const valor = Math.round(Number(dados.valor));
    if (!Number.isFinite(valor) || valor <= 0) throw new Error('Informe uma quantidade de pontos inteira e maior que zero.');
    if (valor > remetente.pontos) throw new Error('Saldo insuficiente: ' + remetente.nome + ' possui ' + remetente.pontos + ' pontos.');
    const { percentual, taxa, liquido } = calcularTransferencia(remetente.categoria, valor);
    const solicitacao = {
      id: criarId('tr'),
      remetenteId: remetente.id, remetenteNome: remetente.nome, remetenteCategoria: remetente.categoria,
      destinatarioId: destinatario.id, destinatarioNome: destinatario.nome, destinatarioCategoria: destinatario.categoria,
      valor, percentual, taxa, liquido,
      status: 'pendente', criadaEm: new Date().toISOString(),
      decididaEm: null, admin: null, justificativa: null
    };
    const lista = ler(CHAVE.transferencias, []);
    lista.push(solicitacao);
    gravar(CHAVE.transferencias, lista);
    return solicitacao;
  }

  function decidirTransferencia(id, status, dados) {
    exigirAdmin();
    dados = dados || {};
    const lista = ler(CHAVE.transferencias, []);
    const t = lista.find(x => x.id === id);
    if (!t) throw new Error('Solicitação não encontrada.');
    if (t.status !== 'pendente') throw new Error('Esta solicitação já foi processada (' + t.status + ').');
    if (!['aprovada', 'rejeitada', 'cancelada'].includes(status)) throw new Error('Status inválido.');

    if (status === 'aprovada') {
      const cfg = obterConfig();
      if (cfg.competicaoEncerrada) throw new Error('A competição está encerrada.');
      const participantes = ler(CHAVE.participantes, []);
      const remetente = participantes.find(p => p.id === t.remetenteId);
      const destinatario = participantes.find(p => p.id === t.destinatarioId);
      if (!remetente || !destinatario) throw new Error('Participante da transferência não existe mais.');
      if (!remetente.ativo || !destinatario.ativo) throw new Error('Há participante desativado nesta solicitação. Rejeite-a.');
      if (remetente.pontos < t.valor) {
        throw new Error('Saldo insuficiente no momento da aprovação: ' + remetente.nome + ' tem ' + remetente.pontos + ' pontos.');
      }
      remetente.pontos -= t.valor;
      destinatario.pontos += t.liquido;
      gravar(CHAVE.participantes, participantes);

      const historico = ler(CHAVE.lancamentos, []);
      const dataISO = new Date().toISOString();
      historico.push({
        id: criarId('l'), eventoId: t.id, dataISO, tipo: 'transferencia', jogoId: 'transferencia', jogoNome: 'Transferência de pontos',
        participanteId: remetente.id, participanteNome: remetente.nome,
        pontos: -t.valor, motivo: 'Transferência enviada para ' + destinatario.nome + ' (taxa de ' + t.taxa + ' pts retirada de circulação)',
        admin: dados.admin || 'Administrador', extras: { transferenciaId: t.id, papel: 'remetente', destinatarioId: destinatario.id }, assinatura: null
      });
      historico.push({
        id: criarId('l'), eventoId: t.id, dataISO, tipo: 'transferencia', jogoId: 'transferencia', jogoNome: 'Transferência de pontos',
        participanteId: destinatario.id, participanteNome: destinatario.nome,
        pontos: t.liquido, motivo: 'Transferência recebida de ' + remetente.nome + ' (valor líquido após taxa)',
        admin: dados.admin || 'Administrador', extras: { transferenciaId: t.id, papel: 'destinatario', remetenteId: remetente.id }, assinatura: null
      });
      gravar(CHAVE.lancamentos, historico);
    }

    t.status = status;
    t.decididaEm = new Date().toISOString();
    t.admin = dados.admin || 'Administrador';
    t.justificativa = String(dados.justificativa || '').trim() || null;
    gravar(CHAVE.transferencias, lista);
    return t;
  }

  function cancelarTransferencia(id) {
    const cfg = obterConfig();
    const lista = ler(CHAVE.transferencias, []);
    const t = lista.find(x => x.id === id);
    if (!t) throw new Error('Solicitação não encontrada.');
    if (t.status !== 'pendente') throw new Error('Somente solicitações pendentes podem ser canceladas.');
    t.status = 'cancelada';
    t.decididaEm = new Date().toISOString();
    t.admin = cfg.competicaoEncerrada ? 'Sistema' : 'Solicitante';
    t.justificativa = 'Cancelada antes da análise administrativa.';
    gravar(CHAVE.transferencias, lista);
    return t;
  }

  /* Transferência liberada diretamente pela palavra-chave administrativa,
     sem fila de aprovação: valida a senha e movimenta os pontos na hora. */
  async function realizarTransferencia(dados) {
    dados = dados || {};
    const cfg = obterConfig();
    if (cfg.competicaoEncerrada) throw new Error('A competição está encerrada. Não é possível transferir pontos.');
    if (!cfg.senha) throw new Error('A palavra-chave administrativa ainda não foi definida.');
    const senha = String(dados.senha || '');
    if (!senha) throw new Error('Informe a palavra-chave administrativa.');
    const ok = await Seguranca.conferirCredencial(senha, cfg.senha);
    if (!ok) throw new Error('Palavra-chave incorreta.');

    const participantes = ler(CHAVE.participantes, []);
    const remetente = participantes.find(p => p.id === dados.remetenteId);
    const destinatario = participantes.find(p => p.id === dados.destinatarioId);
    if (!remetente || !destinatario) throw new Error('Selecione remetente e destinatário.');
    if (remetente.id === destinatario.id) throw new Error('O destinatário deve ser outro participante.');
    if (!remetente.ativo) throw new Error(remetente.nome + ' está desativado e não pode enviar pontos.');
    if (!destinatario.ativo) throw new Error(destinatario.nome + ' está desativado e não pode receber pontos.');
    const valor = Math.round(Number(dados.valor));
    if (!Number.isFinite(valor) || valor <= 0) throw new Error('Informe uma quantidade de pontos inteira e maior que zero.');
    if (valor > remetente.pontos) throw new Error('Saldo insuficiente: ' + remetente.nome + ' possui ' + remetente.pontos + ' pontos.');

    const { percentual, taxa, liquido } = calcularTransferencia(remetente.categoria, valor);
    const dataISO = new Date().toISOString();
    const transferencia = {
      id: criarId('tr'),
      remetenteId: remetente.id, remetenteNome: remetente.nome, remetenteCategoria: remetente.categoria,
      destinatarioId: destinatario.id, destinatarioNome: destinatario.nome, destinatarioCategoria: destinatario.categoria,
      valor, percentual, taxa, liquido,
      status: 'aprovada', criadaEm: dataISO, decididaEm: dataISO,
      admin: 'Administrador (palavra-chave)', justificativa: 'Liberada por palavra-chave administrativa.'
    };

    remetente.pontos -= valor;
    destinatario.pontos += liquido;
    gravar(CHAVE.participantes, participantes);

    const historico = ler(CHAVE.lancamentos, []);
    historico.push({
      id: criarId('l'), eventoId: transferencia.id, dataISO, tipo: 'transferencia', jogoId: 'transferencia', jogoNome: 'Transferência de pontos',
      participanteId: remetente.id, participanteNome: remetente.nome,
      pontos: -valor, motivo: 'Transferência enviada para ' + destinatario.nome + ' (taxa de ' + taxa + ' pts retirada de circulação)',
      admin: transferencia.admin, extras: { transferenciaId: transferencia.id, papel: 'remetente', destinatarioId: destinatario.id }, assinatura: null
    });
    historico.push({
      id: criarId('l'), eventoId: transferencia.id, dataISO, tipo: 'transferencia', jogoId: 'transferencia', jogoNome: 'Transferência de pontos',
      participanteId: destinatario.id, participanteNome: destinatario.nome,
      pontos: liquido, motivo: 'Transferência recebida de ' + remetente.nome + ' (valor líquido após taxa)',
      admin: transferencia.admin, extras: { transferenciaId: transferencia.id, papel: 'destinatario', remetenteId: remetente.id }, assinatura: null
    });
    gravar(CHAVE.lancamentos, historico);

    const lista = ler(CHAVE.transferencias, []);
    lista.push(transferencia);
    gravar(CHAVE.transferencias, lista);
    return transferencia;
  }

  /* ------------------------- jogos (brincadeiras) ------------------------- */

  function sementeJogos() {
    const base = Array.isArray(global.JOGOS) ? global.JOGOS : [];
    return base.map(jogo => JSON.parse(JSON.stringify(jogo)));
  }

  function listarJogos() {
    const salvos = ler(CHAVE.jogos, null);
    if (Array.isArray(salvos)) return salvos;
    const semente = sementeJogos();
    gravar(CHAVE.jogos, semente);
    return semente;
  }

  function buscarJogo(id) {
    return listarJogos().find(jogo => jogo.id === id) || null;
  }

  function adicionarJogo(dados) {
    exigirAdmin();
    dados = dados || {};
    const nome = String(dados.nome || '').trim().replace(/\s+/g, ' ');
    if (nome.length < 2) throw new Error('Informe o nome da brincadeira.');
    const icone = String(dados.icone || '').trim() || '🎯';
    const modo = dados.modo === 'livre' ? 'livre' : 'colocacao';
    const inteiro = (valor, padrao) => {
      const numero = Math.round(Number(valor));
      return Number.isFinite(numero) && numero > 0 ? numero : padrao;
    };

    let config, formulario, resumo, regras;
    if (modo === 'livre') {
      const pontos = inteiro(dados.pontos, 0);
      if (!pontos) throw new Error('Informe quantos pontos cada participante selecionado recebe.');
      config = { pontos };
      formulario = 'livre';
      resumo = 'Cada selecionado recebe ' + pontos + ' pontos';
      regras = ['Cada participante marcado recebe ' + pontos + ' pontos.', 'O administrador seleciona quem pontua no lançamento.'];
    } else {
      const participacao = Math.max(0, Math.round(Number(dados.participacao) || 0));
      const colocacao = {};
      [1, 2, 3].forEach(pos => {
        const valor = Math.round(Number((dados.colocacao || {})[pos]) || 0);
        if (valor > 0) colocacao[pos] = valor;
      });
      if (!Object.keys(colocacao).length) throw new Error('Informe a pontuação de pelo menos uma colocação (1º, 2º ou 3º).');
      if (!participacao && !Object.keys(colocacao).length) throw new Error('Informe a pontuação da brincadeira.');
      config = { participacao, colocacao };
      formulario = 'colocacao';
      const partes = [];
      if (participacao > 0) partes.push('Participação ' + participacao);
      Object.keys(colocacao).forEach(pos => partes.push(pos + 'º ' + colocacao[pos]));
      resumo = partes.join(' · ');
      regras = [];
      if (participacao > 0) regras.push('Participação: ' + participacao + ' pontos.');
      Object.keys(colocacao).forEach(pos => regras.push(pos + 'º lugar: ' + colocacao[pos] + ' pontos.'));
      if (participacao > 0) regras.push('Os pontos de participação são acumulativos com a colocação.');
    }

    if (Array.isArray(dados.regras) && dados.regras.length) {
      const extras = dados.regras.map(r => String(r || '').trim()).filter(Boolean);
      if (extras.length) regras = extras;
    }

    const lista = listarJogos();
    const slug = normalizarNome(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'brincadeira';
    let id = slug;
    let sufixo = 2;
    while (lista.some(j => j.id === id)) { id = slug + '-' + sufixo; sufixo++; }

    const jogo = {
      id, nome, icone, formulario, resumo, regras, config,
      personalizado: true, criadoEm: new Date().toISOString()
    };
    lista.push(jogo);
    gravar(CHAVE.jogos, lista);
    registrarLog('jogo', 'Brincadeira adicionada: ' + nome + ' (' + resumo + ').');
    return jogo;
  }

  function removerJogo(id) {
    exigirAdmin();
    const lista = listarJogos();
    const indice = lista.findIndex(j => j.id === id);
    if (indice < 0) throw new Error('Brincadeira não encontrada.');
    const [removido] = lista.splice(indice, 1);
    gravar(CHAVE.jogos, lista);
    registrarLog('jogo', 'Brincadeira removida: ' + removido.nome + '.');
    return removido;
  }

  function restaurarJogos() {
    exigirAdmin();
    try { global.localStorage.removeItem(CHAVE.jogos); } catch (e) { /* ignora */ }
    const lista = sementeJogos();
    gravar(CHAVE.jogos, lista);
    registrarLog('jogo', 'Catálogo padrão de brincadeiras restaurado (' + lista.length + ' jogos).');
    return lista;
  }

  /* ------------------------- ranking e desempate ------------------------- */

  function listarRanking() {
    const participantes = ler(CHAVE.participantes, []).filter(p => p.ativo);
    const cfg = obterConfig();
    const grupos = new Map();
    participantes.forEach(p => {
      if (!grupos.has(p.pontos)) grupos.set(p.pontos, []);
      grupos.get(p.pontos).push(p);
    });
    const pontuacoes = [...grupos.keys()].sort((a, b) => b - a);
    const resultado = [];
    pontuacoes.forEach(pontos => {
      const grupo = grupos.get(pontos).slice();
      const chave = grupo.map(p => p.id).sort().join('|');
      const decisao = cfg.desempates[chave];
      if (decisao && Array.isArray(decisao.ordem)) {
        const ordem = decisao.ordem.filter(id => grupo.some(p => p.id === id));
        const restantes = grupo.filter(p => !ordem.includes(p.id))
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
          .map(p => p.id);
        ordem.concat(restantes).forEach(id => {
          const p = grupo.find(x => x.id === id);
          if (p) resultado.push(Object.assign({}, p, { desempate: true, justificativaDesempate: decisao.justificativa }));
        });
      } else {
        grupo.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
          .forEach(p => resultado.push(Object.assign({}, p, { desempate: false })));
      }
    });
    return resultado;
  }

  function gruposEmpate() {
    const ranking = listarRanking();
    const cfg = obterConfig();
    const grupos = [];
    let atual = null;
    ranking.forEach(p => {
      if (atual && atual.pontos === p.pontos) atual.itens.push(p);
      else { atual = { pontos: p.pontos, itens: [p] }; grupos.push(atual); }
    });
    return grupos.filter(g => g.itens.length > 1).map(g => {
      const chave = g.itens.map(p => p.id).sort().join('|');
      return { pontos: g.pontos, itens: g.itens, chave, decisao: cfg.desempates[chave] || null };
    });
  }

  function definirDesempate(ids, ordem, justificativa) {
    exigirAdmin();
    justificativa = String(justificativa || '').trim();
    if (justificativa.length < 5) throw new Error('Registre a justificativa da decisão de desempate (mínimo 5 caracteres).');
    if (!Array.isArray(ids) || !Array.isArray(ordem) || ids.length !== ordem.length) {
      throw new Error('Ordem de desempate inválida.');
    }
    const idsOrdenados = ids.slice().sort();
    const ordemOrdenada = ordem.slice().sort();
    if (idsOrdenados.join('|') !== ordemOrdenada.join('|')) throw new Error('A ordem precisa conter exatamente os participantes empatados.');
    const cfg = obterConfig();
    const chave = idsOrdenados.join('|');
    cfg.desempates[chave] = {
      ordem: ordem.slice(), justificativa, dataISO: new Date().toISOString(), admin: 'Administrador'
    };
    salvarConfig(cfg);
    const nomes = ordem.map(id => (buscarParticipante(id) || {}).nome || id).join(' > ');
    registrarLog('desempate', 'Critério de desempate definido para ' + ids.length + ' participantes: ' + nomes + '. Justificativa: ' + justificativa);
    return cfg.desempates[chave];
  }

  /* ------------------------- configuração ------------------------- */

  function atualizarConfig(alteracoes) {
    exigirAdmin();
    const cfg = obterConfig();
    const antes = Object.assign({}, cfg);
    alteracoes = alteracoes || {};
    if (typeof alteracoes.apostasBexigas === 'number') {
      if (!Number.isFinite(alteracoes.apostasBexigas) || alteracoes.apostasBexigas < 1) throw new Error('Os pontos de aposta devem ser um número maior que zero.');
      cfg.apostas.bexigas = Math.round(alteracoes.apostasBexigas);
    }
    if (typeof alteracoes.podioLiberado === 'boolean') cfg.podioLiberado = alteracoes.podioLiberado;
    if (typeof alteracoes.rankingLiberado === 'boolean') cfg.rankingLiberado = alteracoes.rankingLiberado;
    if (typeof alteracoes.competicaoEncerrada === 'boolean') cfg.competicaoEncerrada = alteracoes.competicaoEncerrada;
    salvarConfig(cfg);
    if (antes.competicaoEncerrada !== cfg.competicaoEncerrada) {
      registrarLog('sistema', cfg.competicaoEncerrada ? 'Competição encerrada pelo administrador.' : 'Competição reaberta pelo administrador.');
    }
    if (antes.podioLiberado !== cfg.podioLiberado) {
      registrarLog('sistema', cfg.podioLiberado ? 'Divulgação do pódio liberada na página inicial.' : 'Divulgação do pódio ocultada na página inicial.');
    }
    if (antes.rankingLiberado !== cfg.rankingLiberado) {
      registrarLog('sistema', cfg.rankingLiberado ? 'Ranking total liberado para o público.' : 'Ranking total bloqueado para o público.');
    }
    return cfg;
  }

  function estatisticas() {
    const participantes = ler(CHAVE.participantes, []);
    const ativos = participantes.filter(p => p.ativo);
    const cfg = obterConfig();
    const historico = ler(CHAVE.lancamentos, []);
    const transferencias = ler(CHAVE.transferencias, []);
    return {
      totalParticipantes: participantes.length,
      ativos: ativos.length,
      adultos: ativos.filter(p => p.categoria === 'adulto').length,
      criancas: ativos.filter(p => p.categoria === 'crianca').length,
      inativos: participantes.length - ativos.length,
      pontosEmCirculacao: ativos.reduce((soma, p) => soma + p.pontos, 0),
      lancamentos: historico.filter(l => l.tipo === 'jogo' || l.tipo === 'ajuste').length,
      transferencias: transferencias.length,
      transferenciasPendentes: transferencias.filter(t => t.status === 'pendente').length,
      jogos: listarJogos().length,
      competicaoEncerrada: !!cfg.competicaoEncerrada
    };
  }

  /* ------------------------- backup ------------------------- */

  function exportarBackup() {
    exigirAdmin();
    return {
      geradoEm: new Date().toISOString(),
      config: obterConfig(),
      participantes: ler(CHAVE.participantes, []),
      lancamentos: ler(CHAVE.lancamentos, []),
      transferencias: ler(CHAVE.transferencias, []),
      jogos: listarJogos()
    };
  }

  function importarBackup(dados) {
    exigirAdmin();
    if (!dados || !Array.isArray(dados.participantes) || !dados.config) throw new Error('Arquivo de backup inválido.');
    gravar(CHAVE.config, Object.assign(configPadrao(), dados.config));
    gravar(CHAVE.participantes, dados.participantes);
    gravar(CHAVE.lancamentos, Array.isArray(dados.lancamentos) ? dados.lancamentos : []);
    gravar(CHAVE.transferencias, Array.isArray(dados.transferencias) ? dados.transferencias : []);
    if (Array.isArray(dados.jogos)) gravar(CHAVE.jogos, dados.jogos);
    else { try { global.localStorage.removeItem(CHAVE.jogos); } catch (e) { /* ignora */ } }
    global.localStorage.setItem(CHAVE.instalado, new Date().toISOString());
  }

  function restaurarInicial() {
    exigirAdmin();
    gravar(CHAVE.participantes, sementeParticipantes());
    gravar(CHAVE.lancamentos, []);
    gravar(CHAVE.transferencias, []);
    try { global.localStorage.removeItem(CHAVE.jogos); } catch (e) { /* ignora */ }
    const cfg = configPadrao();
    const atual = obterConfig();
    cfg.senha = atual.senha;
    gravar(CHAVE.config, cfg);
  }

  /* ------------------------- exposição ------------------------- */

  iniciar();

  global.Store = {
    CATEGORIAS,
    iniciar,
    temSenha, verificarSenha, entrar, sair, definirSenha, sessaoAtiva, exigirAdmin,
    listarParticipantes, buscarParticipante, adicionarParticipante, editarParticipante, definirAtivo,
    listarHistorico, existeAssinatura, registrarEvento, ajustarPontos,
    taxaDaCategoria, calcularTransferencia, listarTransferencias, criarTransferencia, decidirTransferencia, cancelarTransferencia, realizarTransferencia,
    listarJogos, buscarJogo, adicionarJogo, removerJogo, restaurarJogos,
    listarRanking, gruposEmpate, definirDesempate,
    obterConfig, atualizarConfig, estatisticas,
    exportarBackup, importarBackup, restaurarInicial, registrarLog
  };
})(typeof window !== 'undefined' ? window : globalThis);
