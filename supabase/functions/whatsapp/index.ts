// ============================================================
// Gincana Revellion — Edge Function do WhatsApp (CallMeBot)
// Ações:
//   { "acao": "verificar" } -> agendador (chamado pelo pg_cron)
//   { "acao": "teste" }     -> envia mensagem de teste (só admin)
// ============================================================

import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const TZ = 'America/Sao_Paulo';
const ADMIN_EMAIL_PADRAO = 'yasmin.a.bernardes@gmail.com';
const CALLMEBOT_URL_PADRAO = 'https://api.callmebot.com/whatsapp.php';

function responder(status: number, corpo: Record<string, unknown>) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function partesLocais(data: Date) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const partes: Record<string, string> = {};
  fmt.formatToParts(data).forEach(p => {
    if (p.type !== 'literal') partes[p.type] = p.value;
  });
  return {
    ano: partes.year || '0000',
    mes: partes.month || '00',
    dia: partes.day || '00',
    hora: partes.hour || '00',
    minuto: partes.minute || '00'
  };
}

function dataLocalISO(data: Date) {
  const p = partesLocais(data);
  return p.ano + '-' + p.mes + '-' + p.dia;
}

function dataHoraLocal(data: Date) {
  const p = partesLocais(data);
  return p.dia + '/' + p.mes + '/' + p.ano + ' às ' + p.hora + ':' + p.minuto;
}

function dataBR(dataISO: string) {
  const m = String(dataISO || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? m[3] + '/' + m[2] + '/' + m[1] : String(dataISO || '');
}

function minutosDoDia(valor: unknown, padrao: number) {
  const partes = String(valor || '').split(':');
  const hora = Number(partes[0]);
  const minuto = Number(partes[1]);
  if (Number.isInteger(hora) && Number.isInteger(minuto) && hora >= 0 && hora <= 23 && minuto >= 0 && minuto <= 59) {
    return hora * 60 + minuto;
  }
  return padrao;
}

function estaEmSilencio(data: Date, inicio: unknown, fim: unknown) {
  const i = minutosDoDia(inicio, 0);
  const f = minutosDoDia(fim, 8 * 60);
  const p = partesLocais(data);
  const atual = Number(p.hora) * 60 + Number(p.minuto);
  if (i === f) return false;
  if (i < f) return atual >= i && atual < f;
  return atual >= i || atual < f;
}

function interpretarIso(valor: unknown): Date | null {
  if (!valor) return null;
  const d = new Date(String(valor));
  return isNaN(d.getTime()) ? null : d;
}

function deveEnviarAgora(w: Record<string, any>, chave: string, agora: Date) {
  if (!w.ativo) return { pode: false, motivo: 'envio automático desativado' };
  if (!w.telefone || !chave) return { pode: false, motivo: 'telefone ou chave não configurados' };
  const dataConfig = String(w.data || '').slice(0, 10);
  if (dataConfig !== dataLocalISO(agora)) return { pode: false, motivo: 'fora da data configurada' };
  if (estaEmSilencio(agora, w.silencio_inicio, w.silencio_fim)) {
    return { pode: false, motivo: 'horário de silêncio' };
  }
  const intervaloMin = Math.max(1, Number(w.intervalo_min) || 90);
  const referencias: Date[] = [];
  for (const campo of ['ultima_tentativa_iso', 'ultimo_envio_iso']) {
    const momento = interpretarIso(w[campo]);
    if (momento && momento.getTime() <= agora.getTime()) referencias.push(momento);
  }
  if (referencias.length) {
    const ultima = Math.max(...referencias.map(d => d.getTime()));
    if (agora.getTime() - ultima < intervaloMin * 60 * 1000) {
      return { pode: false, motivo: 'aguardando o intervalo' };
    }
  }
  return { pode: true, motivo: 'ok' };
}

function montarMensagemRanking(ranking: any[], agora: Date) {
  const top = ranking.slice(0, 5);
  if (!top.length) return null;
  const medalhas = ['🥇', '🥈', '🥉'];
  const linhas = [
    '🏆 *Gincana Revellion — Ranking de Ano Novo*',
    'Atualização de ' + dataHoraLocal(agora),
    ''
  ];
  top.forEach((p, indice) => {
    const prefixo = indice < 3 ? medalhas[indice] : String(indice + 1) + 'º';
    linhas.push(
      prefixo + ' ' + String(indice + 1) + 'º ' + String(p.nome || '?') +
      ' — ' + String(Math.trunc(Number(p.pontos) || 0)) + ' pts'
    );
  });
  linhas.push('', 'Acompanhe o ranking completo no site da gincana! 🎉');
  return linhas.join('\n');
}

function montarMensagemTeste(w: Record<string, any>, agora: Date) {
  const linhas = [
    '✅ *Gincana Revellion* — teste do WhatsApp',
    'As notificações de ranking estão configuradas (' + dataHoraLocal(agora) + ').'
  ];
  if (w.ativo && w.data) {
    linhas.push(
      'Próximo envio automático: ' + dataBR(String(w.data)) + ', a cada ' +
      String(w.intervalo_min || 90) + ' min.'
    );
  }
  return linhas.join('\n');
}

async function enviarWhatsapp(telefone: string, chave: string, texto: string) {
  const base = Deno.env.get('CALLMEBOT_URL') || CALLMEBOT_URL_PADRAO;
  const parametros = new URLSearchParams({ phone: telefone, text: texto, apikey: chave });
  const url = base + (base.includes('?') ? '&' : '?') + parametros.toString();
  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), 15000);
  let status = 0;
  let corpo = '';
  try {
    const resposta = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GincanaRevellion/1.0)',
        'Accept': 'text/plain, */*'
      },
      signal: controlador.signal
    });
    status = resposta.status;
    corpo = (await resposta.text()).slice(0, 3000).trim();
  } catch (erro) {
    clearTimeout(timer);
    const nome = (erro as Error)?.name || '';
    if (nome === 'AbortError') {
      return { ok: false, detalhe: 'Tempo esgotado ao conectar ao CallMeBot.' };
    }
    return { ok: false, detalhe: 'Não foi possível conectar ao CallMeBot (' + String((erro as Error)?.message || erro) + ').' };
  }
  clearTimeout(timer);
  const minusculo = corpo.toLowerCase();
  const marcadoresFalha = [
    'error', 'erro', 'invalid', 'inválid', 'not registered', 'not allowed',
    'unauthorized', 'forbidden', 'missing', 'incorrect', 'not sent',
    'failed', 'falhou', 'denied', 'blocked'
  ];
  if (status >= 400 || marcadoresFalha.some(m => minusculo.includes(m))) {
    const detalhe = corpo ? corpo.slice(0, 240) : 'HTTP ' + String(status);
    return { ok: false, detalhe: 'O CallMeBot recusou o envio: ' + detalhe };
  }
  return { ok: true, detalhe: corpo.slice(0, 200) || 'Mensagem enviada.' };
}

function whatsappPublico(w: Record<string, any>) {
  return {
    ativo: !!w.ativo,
    telefone: String(w.telefone || ''),
    data: w.data ? String(w.data).slice(0, 10) : '',
    silencioInicio: String(w.silencio_inicio || '00:00'),
    silencioFim: String(w.silencio_fim || '08:00'),
    intervaloMin: Number(w.intervalo_min) || 90,
    temChave: !!String(w.chave_api || ''),
    ultimaTentativaISO: w.ultima_tentativa_iso || null,
    ultimoEnvioISO: w.ultimo_envio_iso || null,
    ultimoStatus: String(w.ultimo_status || ''),
    ultimoErro: String(w.ultimo_erro || '')
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return responder(405, { ok: false, erro: 'Método não permitido.' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!supabaseUrl || !serviceKey) {
    return responder(500, { ok: false, erro: 'Configuração interna do Supabase ausente.' });
  }
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  let corpoReq: Record<string, any> = {};
  try {
    corpoReq = await req.json();
  } catch (_erro) {
    corpoReq = {};
  }
  const acao = String(corpoReq?.acao || 'verificar');

  async function marcarRevisao() {
    const { error } = await admin.rpc('marcar_revisao');
    if (error) console.error('Falha ao marcar revisão:', error.message);
  }

  async function lerWhatsapp() {
    const { data, error } = await admin.from('whatsapp_config').select('*').eq('id', 1).maybeSingle();
    if (error) throw error;
    return data as Record<string, any> | null;
  }

  async function atualizarWhatsapp(campos: Record<string, unknown>) {
    const { error } = await admin
      .from('whatsapp_config')
      .update({ ...campos, atualizado_em: new Date().toISOString() })
      .eq('id', 1);
    if (error) throw error;
  }

  async function ehAdmin(requisicao: Request) {
    const cabecalho = requisicao.headers.get('Authorization') || '';
    const token = cabecalho.replace(/^Bearer\s+/i, '').trim();
    if (!token) return false;
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data?.user) return false;
    const { data: admins, error: erroAdmins } = await admin
      .from('admins')
      .select('user_id')
      .limit(5);
    if (erroAdmins) return false;
    if (admins && admins.length) {
      return admins.some((a: { user_id: string }) => a.user_id === data.user.id);
    }
    const emailAdmin = Deno.env.get('ADMIN_EMAIL') || ADMIN_EMAIL_PADRAO;
    return String(data.user.email || '').toLowerCase() === emailAdmin.toLowerCase();
  }

  try {
    if (acao === 'teste') {
      if (!(await ehAdmin(req))) {
        return responder(401, { ok: false, erro: 'Apenas o administrador pode testar o WhatsApp.' });
      }
      const w = await lerWhatsapp();
      if (!w) return responder(200, { ok: false, erro: 'Configuração do WhatsApp não encontrada.' });
      const chave = Deno.env.get('CALLMEBOT_API_KEY') || String(w.chave_api || '');
      const telefone = String(w.telefone || '');
      if (!telefone || !chave) {
        return responder(200, {
          ok: false,
          erro: 'Salve o telefone e a chave da API do CallMeBot antes de testar.',
          whatsapp: whatsappPublico(w)
        });
      }
      const texto = montarMensagemTeste(w, new Date());
      const resultado = await enviarWhatsapp(telefone, chave, texto);
      const campos: Record<string, unknown> = resultado.ok
        ? { ultimo_erro: '', ultimo_status: 'Mensagem de teste enviada com sucesso.' }
        : { ultimo_erro: resultado.detalhe.slice(0, 300), ultimo_status: 'Falha na mensagem de teste.' };
      await atualizarWhatsapp(campos);
      await marcarRevisao();
      return responder(200, {
        ok: resultado.ok,
        erro: resultado.ok ? null : resultado.detalhe,
        detalhe: resultado.detalhe,
        whatsapp: whatsappPublico({ ...w, ...campos })
      });
    }

    if (acao === 'verificar') {
      const w = await lerWhatsapp();
      if (!w) return responder(200, { ok: true, tentou: false, motivo: 'configuração ausente' });
      const chave = Deno.env.get('CALLMEBOT_API_KEY') || String(w.chave_api || '');
      const agora = new Date();
      const decisao = deveEnviarAgora(w, chave, agora);
      if (!decisao.pode) {
        return responder(200, { ok: true, tentou: false, motivo: decisao.motivo });
      }
      const { data: ranking, error: erroRanking } = await admin.rpc('ranking');
      if (erroRanking) throw erroRanking;
      if (!ranking || !ranking.length) {
        await atualizarWhatsapp({
          ultima_tentativa_iso: agora.toISOString(),
          ultimo_status: 'Envio ignorado: nenhum participante ativo.',
          ultimo_erro: ''
        });
        await marcarRevisao();
        return responder(200, { ok: true, tentou: true, enviado: false, motivo: 'nenhum participante ativo' });
      }
      const texto = montarMensagemRanking(ranking, agora);
      await atualizarWhatsapp({ ultima_tentativa_iso: agora.toISOString() });
      const resultado = await enviarWhatsapp(String(w.telefone), chave, texto as string);
      const fim = new Date().toISOString();
      const campos: Record<string, unknown> = resultado.ok
        ? { ultimo_envio_iso: fim, ultimo_erro: '', ultimo_status: 'Ranking enviado com sucesso.' }
        : { ultimo_erro: resultado.detalhe.slice(0, 300), ultimo_status: 'Falha no envio do ranking.' };
      await atualizarWhatsapp(campos);
      await marcarRevisao();
      console.log('[WhatsApp]', resultado.ok ? 'ranking enviado' : 'falha: ' + resultado.detalhe);
      return responder(200, { ok: true, tentou: true, enviado: resultado.ok });
    }

    return responder(400, { ok: false, erro: 'Ação desconhecida.' });
  } catch (erro) {
    console.error('[WhatsApp] erro:', erro);
    return responder(500, { ok: false, erro: 'Erro interno ao processar o WhatsApp.' });
  }
});
