#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Gincana Revellion — servidor local
==================================
Serve o site (pasta `pontuacao/`) e mantém os dados compartilhados em
`dados/dados.json`, para que todos os aparelhos conectados à mesma rede
vejam as mesmas informações em tempo real.

Também envia, no dia configurado (padrão: 1º de janeiro), mensagens com o
top 5 do ranking para o WhatsApp do administrador usando o CallMeBot.

Uso:
    py servidor.py                 (porta 8080)
    py servidor.py --porta 8090
    py servidor.py --dados C:\\caminho\\dados

Requisitos: Python 3.9+ (somente biblioteca padrão).
"""

import argparse
import base64
import copy
import getpass
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import socket
import sys
import threading
import time
import traceback
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, time as hora_obj, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

# --------------------------------------------------------------------------- #
# Constantes e caminhos
# --------------------------------------------------------------------------- #

BASE_DIR = Path(__file__).resolve().parent
PASTA_SITE = BASE_DIR / "pontuacao"
PASTA_DADOS_PADRAO = BASE_DIR / "dados"
ARQUIVO_JOGOS = PASTA_SITE / "js" / "jogos.js"

PORTA_PADRAO = 8080
HOST_PADRAO = "0.0.0.0"
DURACAO_SESSAO_SEGUNDOS = 2 * 60 * 60
INTERVALO_VERIFICACAO_PADRAO = 15.0
MAX_CORPO_BYTES = 8 * 1024 * 1024
CALLMEBOT_URL_PADRAO = "https://api.callmebot.com/whatsapp.php"
TIMEOUT_CALLMEBOT = 15

TIPOS_MIME = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".mp3": "audio/mpeg",
    ".mp4": "video/mp4",
    ".pdf": "application/pdf",
}

PARTICIPANTES_INICIAIS = [
    ("Alice", "crianca"), ("Aldeir", "adulto"), ("Ana", "adulto"),
    ("Ana Cláudia", "adulto"), ("Augusto", "crianca"), ("Aurora", "crianca"),
    ("Cláudio", "adulto"), ("Denise", "adulto"), ("Ene", "adulto"),
    ("Gesiel", "adulto"), ("Gilberto", "adulto"), ("Guilherme", "adulto"),
    ("Gustavo", "adulto"), ("Hugo", "adulto"), ("Luciana", "adulto"),
    ("Natália", "adulto"), ("Neia", "adulto"), ("Oseas", "adulto"),
    ("Queila", "adulto"), ("Robson", "adulto"), ("Stephanny", "adulto"),
    ("Suliane", "adulto"), ("Théo", "crianca"), ("Uderson", "adulto"),
    ("William", "adulto"), ("Yasmin", "adulto"), ("Zefinha", "adulto"),
]

# --------------------------------------------------------------------------- #
# Estado em memória e arquivos
# --------------------------------------------------------------------------- #

TRAVA = threading.RLock()
ESTADO = {}
SESSOES = {}
ARQUIVO_DADOS = None
VERBOSO = bool(os.environ.get("REVELLION_LOG"))


class ErroApi(Exception):
    def __init__(self, status, mensagem):
        super().__init__(mensagem)
        self.status = status
        self.mensagem = mensagem


def log(mensagem):
    try:
        print(mensagem, flush=True)
    except Exception:
        pass


def log_erro(mensagem):
    try:
        print(mensagem, file=sys.stderr, flush=True)
    except Exception:
        pass


def agora_iso():
    return datetime.now().isoformat(timespec="seconds")


# --------------------------------------------------------------------------- #
# Utilidades de dados
# --------------------------------------------------------------------------- #

def normalizar_nome(nome):
    texto = unicodedata.normalize("NFD", str(nome or ""))
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    return " ".join(texto.casefold().split())


def chave_nome(participante):
    return (normalizar_nome(participante.get("nome")), str(participante.get("id") or ""))


def proxima_data_ano_novo(agora=None):
    hoje = (agora or datetime.now()).date()
    if hoje.month == 1 and hoje.day == 1:
        return hoje.isoformat()
    return date(hoje.year + 1, 1, 1).isoformat()


def whatsapp_padrao():
    return {
        "ativo": False,
        "telefone": "",
        "chaveApi": "",
        "data": proxima_data_ano_novo(),
        "silencioInicio": "00:00",
        "silencioFim": "08:00",
        "intervaloMin": 90,
        "ultimaTentativaISO": None,
        "ultimoEnvioISO": None,
        "ultimoStatus": "",
        "ultimoErro": "",
    }


def config_padrao():
    return {
        "versao": 1,
        "criadoEm": agora_iso(),
        "competicaoEncerrada": False,
        "podioLiberado": False,
        "senha": None,
        "apostas": {"bexigas": 10},
        "desempates": {},
        "whatsapp": whatsapp_padrao(),
    }


def semente_participantes():
    criado = agora_iso()
    lista = []
    for nome, categoria in PARTICIPANTES_INICIAIS:
        slug = re.sub(r"[^a-z0-9]+", "-", normalizar_nome(nome)).strip("-")
        lista.append({
            "id": "p_" + slug,
            "nome": nome,
            "categoria": categoria,
            "pontos": 0,
            "ativo": True,
            "criadoEm": criado,
        })
    lista.sort(key=chave_nome)
    return lista


def semente_jogos():
    try:
        texto = ARQUIVO_JOGOS.read_text(encoding="utf-8")
        achado = re.search(r"const\s+JOGOS\s*=\s*(\[[\s\S]*?\]);", texto)
        if not achado:
            raise ValueError("bloco JOGOS não encontrado em js/jogos.js")
        jogos = json.loads(achado.group(1))
        if not isinstance(jogos, list) or not jogos:
            raise ValueError("lista de jogos vazia")
        return jogos
    except Exception as erro:
        log_erro("[aviso] Não foi possível ler os jogos padrão de js/jogos.js: " + str(erro))
        return []


def normalizar_config(salva):
    base = config_padrao()
    if isinstance(salva, dict):
        for chave, valor in salva.items():
            if chave in ("apostas", "whatsapp"):
                continue
            base[chave] = copy.deepcopy(valor)
        if isinstance(salva.get("apostas"), dict):
            base["apostas"] = {"bexigas": salva["apostas"].get("bexigas", base["apostas"]["bexigas"])}
        if isinstance(salva.get("desempates"), dict):
            base["desempates"] = copy.deepcopy(salva["desempates"])
        else:
            base["desempates"] = {}
        if isinstance(salva.get("whatsapp"), dict):
            w = whatsapp_padrao()
            for chave, valor in salva["whatsapp"].items():
                if chave in w:
                    w[chave] = copy.deepcopy(valor)
            w["chaveApi"] = str(w.get("chaveApi") or "")
            w["ativo"] = bool(w.get("ativo"))
            w["telefone"] = re.sub(r"\D", "", str(w.get("telefone") or ""))
            try:
                w["intervaloMin"] = max(1, int(w.get("intervaloMin") or 90))
            except (TypeError, ValueError):
                w["intervaloMin"] = 90
            base["whatsapp"] = w
    return base


def estado_inicial():
    return {
        "versao": 1,
        "revisao": 0,
        "atualizadoEm": None,
        "config": config_padrao(),
        "participantes": semente_participantes(),
        "lancamentos": [],
        "jogos": semente_jogos(),
    }


def arquivo_dados():
    return ARQUIVO_DADOS


def salvar_estado():
    """Grava o estado atual em disco de forma atômica. Chamar com TRAVA."""
    destino = arquivo_dados()
    destino.parent.mkdir(parents=True, exist_ok=True)
    temporario = destino.with_name(destino.name + ".tmp")
    conteudo = json.dumps(ESTADO, ensure_ascii=False, indent=2)
    with open(temporario, "w", encoding="utf-8", newline="\n") as arquivo:
        arquivo.write(conteudo)
        arquivo.flush()
        try:
            os.fsync(arquivo.fileno())
        except OSError:
            pass
    if destino.exists():
        try:
            shutil.copy2(destino, destino.with_name(destino.name + ".bak"))
        except OSError:
            pass
    os.replace(temporario, destino)


def marcar_revisao():
    """Incrementa a revisão do estado. Chamar com TRAVA."""
    ESTADO["revisao"] = int(ESTADO.get("revisao") or 0) + 1
    ESTADO["atualizadoEm"] = agora_iso()
    return ESTADO["revisao"]


def carregar_ou_criar_estado():
    global ESTADO
    destino = arquivo_dados()
    if destino.exists():
        try:
            bruto = json.loads(destino.read_text(encoding="utf-8"))
            if not isinstance(bruto, dict):
                raise ValueError("formato inválido")
            novo = {
                "versao": 1,
                "revisao": int(bruto.get("revisao") or 0),
                "atualizadoEm": bruto.get("atualizadoEm"),
                "config": normalizar_config(bruto.get("config")),
                "participantes": bruto.get("participantes") if isinstance(bruto.get("participantes"), list) else [],
                "lancamentos": bruto.get("lancamentos") if isinstance(bruto.get("lancamentos"), list) else [],
                "jogos": bruto.get("jogos") if isinstance(bruto.get("jogos"), list) else semente_jogos(),
            }
            ESTADO = novo
            salvar_estado()
            return
        except Exception as erro:
            log_erro("[aviso] Não foi possível ler " + str(destino) + ": " + str(erro))
            if destino.exists():
                try:
                    quebrado = destino.with_name(destino.name + ".corrompido-" + datetime.now().strftime("%Y%m%d-%H%M%S"))
                    shutil.copy2(destino, quebrado)
                    log_erro("[aviso] Cópia do arquivo com problema guardada em " + str(quebrado))
                except OSError:
                    pass
    ESTADO = estado_inicial()
    salvar_estado()


# --------------------------------------------------------------------------- #
# Senhas (compatível com js/seguranca.js)
# --------------------------------------------------------------------------- #

def derivar_senha(senha, salt_base64, iteracoes, algoritmo):
    iteracoes = int(iteracoes or 0)
    if algoritmo == "pbkdf2-sha256":
        salt = base64.b64decode(salt_base64)
        derivado = hashlib.pbkdf2_hmac("sha256", senha.encode("utf-8"), salt, iteracoes, dklen=32)
        return base64.b64encode(derivado).decode("ascii")
    if algoritmo == "sha256-iterado":
        estado = base64.b64decode(salt_base64).hex()
        senha_hex = senha.encode("utf-8").hex()
        for i in range(iteracoes):
            estado = hashlib.sha256((estado + senha_hex + ":" + str(i)).encode("utf-8")).hexdigest()
        return estado
    raise ErroApi(400, "Formato de credencial desconhecido.")


def criar_credencial(senha):
    salt = base64.b64encode(secrets.token_bytes(16)).decode("ascii")
    iteracoes = 150000
    return {
        "algoritmo": "pbkdf2-sha256",
        "iteracoes": iteracoes,
        "salt": salt,
        "hash": derivar_senha(senha, salt, iteracoes, "pbkdf2-sha256"),
    }


def conferir_credencial(senha, credencial):
    if not isinstance(credencial, dict) or not credencial.get("hash"):
        return False
    try:
        calculado = derivar_senha(senha, credencial.get("salt", ""), credencial.get("iteracoes", 0), credencial.get("algoritmo", ""))
    except Exception:
        return False
    return hmac.compare_digest(str(calculado), str(credencial.get("hash")))


def criar_sessao():
    token = secrets.token_urlsafe(32)
    with TRAVA:
        SESSOES[token] = time.time() + DURACAO_SESSAO_SEGUNDOS
    return token


def sessao_valida(token):
    if not token:
        return False
    with TRAVA:
        expira = SESSOES.get(token)
        if not expira:
            return False
        if expira < time.time():
            SESSOES.pop(token, None)
            return False
        return True


def limpar_sessoes_expiradas():
    agora = time.time()
    with TRAVA:
        for token in [t for t, e in SESSOES.items() if e < agora]:
            SESSOES.pop(token, None)


# --------------------------------------------------------------------------- #
# Estado público (sem segredos) e mesclagem
# --------------------------------------------------------------------------- #

def whatsapp_publico(w):
    w = w if isinstance(w, dict) else {}
    base = whatsapp_padrao()
    saida = {chave: w.get(chave, base[chave]) for chave in (
        "ativo", "telefone", "data", "silencioInicio", "silencioFim", "intervaloMin",
        "ultimaTentativaISO", "ultimoEnvioISO", "ultimoStatus", "ultimoErro",
    )}
    saida["temChave"] = bool(w.get("chaveApi"))
    return saida


def config_publica(cfg):
    copia = copy.deepcopy(cfg or {})
    copia.pop("senha", None)
    copia["whatsapp"] = whatsapp_publico((cfg or {}).get("whatsapp"))
    return copia


def estado_publico():
    """Monta o estado sem segredos. Chamar com TRAVA."""
    cfg = ESTADO.get("config") or {}
    return {
        "temSenha": bool(cfg.get("senha") and cfg["senha"].get("hash")),
        "config": config_publica(cfg),
        "participantes": copy.deepcopy(ESTADO.get("participantes") or []),
        "lancamentos": copy.deepcopy(ESTADO.get("lancamentos") or []),
        "jogos": copy.deepcopy(ESTADO.get("jogos") or []),
    }


def mesclar_config(atual, recebida):
    """Aceita apenas campos públicos editáveis; senha e whatsapp ficam como no servidor."""
    nova = copy.deepcopy(atual)
    if not isinstance(recebida, dict):
        return nova
    if isinstance(recebida.get("competicaoEncerrada"), bool):
        nova["competicaoEncerrada"] = recebida["competicaoEncerrada"]
    if isinstance(recebida.get("podioLiberado"), bool):
        nova["podioLiberado"] = recebida["podioLiberado"]
    if isinstance(recebida.get("apostas"), dict):
        try:
            bexigas = int(recebida["apostas"].get("bexigas", nova["apostas"].get("bexigas", 10)))
            if bexigas >= 1:
                nova["apostas"]["bexigas"] = bexigas
        except (TypeError, ValueError):
            pass
    if isinstance(recebida.get("desempates"), dict):
        nova["desempates"] = copy.deepcopy(recebida["desempates"])
    return nova


def validar_estado_recebido(recebido, atual):
    if not isinstance(recebido, dict):
        raise ErroApi(400, "Estado inválido.")
    novo = {"config": mesclar_config(atual["config"], recebido.get("config"))}
    for campo, rotulo in (("participantes", "participantes"), ("lancamentos", "lançamentos"), ("jogos", "jogos")):
        valor = recebido.get(campo)
        if not isinstance(valor, list):
            raise ErroApi(400, "Estado inválido: " + rotulo + ".")
        if len(valor) > 50000:
            raise ErroApi(400, "Estado inválido: " + rotulo + " em excesso.")
        if not all(isinstance(item, dict) for item in valor):
            raise ErroApi(400, "Estado inválido: " + rotulo + ".")
        novo[campo] = copy.deepcopy(valor)
    for participante in novo["participantes"]:
        if not participante.get("id") or not isinstance(participante.get("nome"), str):
            raise ErroApi(400, "Participante inválido no estado.")
        try:
            participante["pontos"] = int(round(float(participante.get("pontos") or 0)))
        except (TypeError, ValueError):
            raise ErroApi(400, "Pontuação inválida para " + str(participante.get("nome")) + ".")
        participante["ativo"] = bool(participante.get("ativo", True))
        if participante.get("categoria") not in ("adulto", "crianca"):
            raise ErroApi(400, "Categoria inválida para " + str(participante.get("nome")) + ".")
    return novo


# --------------------------------------------------------------------------- #
# Ranking e WhatsApp
# --------------------------------------------------------------------------- #

def listar_ranking(estado):
    participantes = [p for p in (estado.get("participantes") or []) if p.get("ativo")]
    grupos = {}
    for p in participantes:
        try:
            pontos = int(round(float(p.get("pontos") or 0)))
        except (TypeError, ValueError):
            pontos = 0
        grupos.setdefault(pontos, []).append(p)
    desempates = ((estado.get("config") or {}).get("desempates")) or {}
    resultado = []
    for pontos in sorted(grupos.keys(), reverse=True):
        grupo = grupos[pontos]
        ids = sorted(str(p.get("id") or "") for p in grupo)
        chave = "|".join(ids)
        decisao = desempates.get(chave) if isinstance(desempates, dict) else None
        por_id = {str(p.get("id") or ""): p for p in grupo}
        ordenado = []
        if isinstance(decisao, dict) and isinstance(decisao.get("ordem"), list):
            vistos = set()
            for pid in decisao["ordem"]:
                pid = str(pid)
                if pid in por_id and pid not in vistos:
                    ordenado.append(por_id[pid])
                    vistos.add(pid)
            for p in sorted(grupo, key=chave_nome):
                pid = str(p.get("id") or "")
                if pid not in vistos:
                    ordenado.append(p)
                    vistos.add(pid)
        else:
            ordenado = sorted(grupo, key=chave_nome)
        for p in ordenado:
            item = copy.deepcopy(p)
            item["pontos"] = pontos
            resultado.append(item)
    return resultado


def montar_mensagem_ranking(estado, agora=None):
    ranking = listar_ranking(estado)[:5]
    if not ranking:
        return None
    agora = agora or datetime.now()
    medalhas = ["🥇", "🥈", "🥉"]
    linhas = [
        "🏆 *Gincana Revellion — Ranking de Ano Novo*",
        "Atualização de " + agora.strftime("%d/%m/%Y") + " às " + agora.strftime("%H:%M"),
        "",
    ]
    for indice, p in enumerate(ranking):
        prefixo = medalhas[indice] if indice < 3 else str(indice + 1) + "º"
        linhas.append(prefixo + " " + str(indice + 1) + "º " + str(p.get("nome") or "?") + " — " + str(int(p.get("pontos") or 0)) + " pts")
    linhas.extend(["", "Acompanhe o ranking completo no site da gincana! 🎉"])
    return "\n".join(linhas)


def montar_mensagem_teste(cfg, agora=None):
    agora = agora or datetime.now()
    w = (cfg or {}).get("whatsapp") or {}
    linhas = [
        "✅ *Gincana Revellion* — teste do WhatsApp",
        "As notificações de ranking estão configuradas (" + agora.strftime("%d/%m/%Y às %H:%M") + ").",
    ]
    if w.get("ativo") and w.get("data"):
        try:
            dia = datetime.strptime(str(w["data"]), "%Y-%m-%d")
            linhas.append(
                "Próximo envio automático: " + dia.strftime("%d/%m/%Y") + ", a cada "
                + str(w.get("intervaloMin") or 90) + " min."
            )
        except ValueError:
            pass
    return "\n".join(linhas)


def _minutos_do_dia(valor, padrao):
    try:
        partes = str(valor or "").split(":")
        hora = int(partes[0])
        minuto = int(partes[1])
        if 0 <= hora <= 23 and 0 <= minuto <= 59:
            return hora * 60 + minuto
    except (ValueError, IndexError):
        pass
    return padrao


def esta_em_silencio(hora, inicio, fim):
    i = _minutos_do_dia(inicio, 0)
    f = _minutos_do_dia(fim, 8 * 60)
    atual = hora.hour * 60 + hora.minute
    if i == f:
        return False
    if i < f:
        return i <= atual < f
    return atual >= i or atual < f


def _interpretar_iso(valor):
    if not valor:
        return None
    try:
        texto = str(valor).replace("Z", "+00:00")
        momento = datetime.fromisoformat(texto)
        if momento.tzinfo is not None:
            momento = momento.astimezone().replace(tzinfo=None)
        return momento
    except (ValueError, TypeError):
        return None


def deve_enviar_agora(w, agora):
    if not w.get("ativo"):
        return False, "envio automático desativado"
    if not w.get("telefone") or not w.get("chaveApi"):
        return False, "telefone ou chave não configurados"
    if str(w.get("data") or "") != agora.date().isoformat():
        return False, "fora da data configurada"
    if esta_em_silencio(agora.time(), w.get("silencioInicio"), w.get("silencioFim")):
        return False, "horário de silêncio"
    try:
        intervalo_min = int(w.get("intervaloMin") or 90)
    except (TypeError, ValueError):
        intervalo_min = 90
    intervalo = timedelta(minutes=max(1, intervalo_min))
    referencias = []
    for campo in ("ultimaTentativaISO", "ultimoEnvioISO"):
        momento = _interpretar_iso(w.get(campo))
        if momento and momento <= agora:
            referencias.append(momento)
    if referencias:
        ultima = max(referencias)
        if agora - ultima < intervalo:
            return False, "aguardando o intervalo"
    return True, "ok"


def enviar_whatsapp(telefone, chave, texto, timeout=TIMEOUT_CALLMEBOT):
    base = os.environ.get("REVELLION_CALLMEBOT_URL") or CALLMEBOT_URL_PADRAO
    parametros = urllib.parse.urlencode({"phone": telefone, "text": texto, "apikey": chave})
    url = base + ("&" if "?" in base else "?") + parametros
    requisicao = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (compatible; GincanaRevellion/1.0)",
        "Accept": "text/plain, */*",
    })
    try:
        with urllib.request.urlopen(requisicao, timeout=timeout) as resposta:
            status = getattr(resposta, "status", 200)
            corpo = resposta.read(3000).decode("utf-8", errors="replace").strip()
    except urllib.error.HTTPError as erro:
        try:
            corpo = erro.read(1500).decode("utf-8", errors="replace").strip()
        except Exception:
            corpo = ""
        detalhe = "O CallMeBot respondeu HTTP " + str(erro.code)
        if corpo:
            detalhe += ": " + corpo[:200]
        return False, detalhe
    except urllib.error.URLError as erro:
        return False, "Não foi possível conectar ao CallMeBot (" + str(erro.reason) + "). Verifique a internet do computador."
    except Exception as erro:
        return False, "Falha ao enviar pelo CallMeBot (" + str(erro) + ")."

    minusculo = corpo.lower()
    marcadores_falha = (
        "error", "erro", "invalid", "inválid", "not registered", "not allowed",
        "unauthorized", "forbidden", "missing", "incorrect", "not sent",
        "failed", "falhou", "denied", "blocked",
    )
    if status >= 400 or any(marcador in minusculo for marcador in marcadores_falha):
        detalhe = corpo[:240] if corpo else "HTTP " + str(status)
        return False, "O CallMeBot recusou o envio: " + detalhe
    return True, (corpo[:200] or "Mensagem enviada.")


def verificar_agendamento():
    """Verifica se é hora de enviar o ranking e faz o envio. Retorna True se tentou enviar."""
    agora = datetime.now()
    with TRAVA:
        w = (ESTADO.get("config") or {}).get("whatsapp") or {}
        pode, _motivo = deve_enviar_agora(w, agora)
        if not pode:
            return False
        ranking = listar_ranking(ESTADO)
        if not ranking:
            w["ultimaTentativaISO"] = agora.isoformat(timespec="seconds")
            w["ultimoStatus"] = "Envio ignorado: nenhum participante ativo."
            w["ultimoErro"] = ""
            marcar_revisao()
            salvar_estado()
            return False
        texto = montar_mensagem_ranking(ESTADO, agora)
        telefone = str(w.get("telefone") or "")
        chave = str(w.get("chaveApi") or "")
        w["ultimaTentativaISO"] = agora.isoformat(timespec="seconds")
        marcar_revisao()
        salvar_estado()

    ok, detalhe = enviar_whatsapp(telefone, chave, texto)
    fim = datetime.now()
    with TRAVA:
        w = (ESTADO.get("config") or {}).get("whatsapp") or {}
        if ok:
            w["ultimoEnvioISO"] = fim.isoformat(timespec="seconds")
            w["ultimoErro"] = ""
            w["ultimoStatus"] = "Ranking enviado com sucesso."
        else:
            w["ultimoErro"] = detalhe[:300]
            w["ultimoStatus"] = "Falha no envio do ranking."
        marcar_revisao()
        salvar_estado()
    log("[WhatsApp] " + ("ranking enviado para " + telefone if ok else "falha no envio: " + detalhe))
    return True


def laco_agendador(parar_evento, intervalo):
    while not parar_evento.is_set():
        try:
            verificar_agendamento()
        except Exception:
            log_erro("[erro] Falha ao verificar o agendamento do WhatsApp:")
            traceback.print_exc()
        if parar_evento.wait(intervalo):
            break


# --------------------------------------------------------------------------- #
# Servidor HTTP
# --------------------------------------------------------------------------- #

class ServidorRevellion(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class Manipulador(BaseHTTPRequestHandler):
    server_version = "GincanaRevellion/1.0"
    protocol_version = "HTTP/1.0"

    # ------------------------------ utilidades de resposta ------------------------------ #

    def log_message(self, formato, *args):
        if VERBOSO:
            log("[http] " + (formato % args))

    def _enviar_bytes(self, status, corpo, tipo, cabecalhos_extras=None):
        try:
            self.send_response(status)
            self.send_header("Content-Type", tipo)
            self.send_header("Content-Length", str(len(corpo)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            if cabecalhos_extras:
                for nome, valor in cabecalhos_extras.items():
                    self.send_header(nome, valor)
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(corpo)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def _json(self, status, dados):
        corpo = json.dumps(dados, ensure_ascii=False).encode("utf-8")
        self._enviar_bytes(status, corpo, "application/json; charset=utf-8")

    def _html(self, status, titulo, mensagem):
        corpo = (
            "<!DOCTYPE html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">"
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
            "<title>" + titulo + "</title></head>"
            "<body style=\"font-family:sans-serif;background:#1c1c1c;color:#f4f4f4;padding:40px\">"
            "<h1>" + titulo + "</h1><p>" + mensagem + "</p>"
            "<p><a style=\"color:#22c8ff\" href=\"/\">Voltar para o início</a></p></body></html>"
        ).encode("utf-8")
        self._enviar_bytes(status, corpo, "text/html; charset=utf-8")

    def _ler_corpo(self):
        bruto = self.headers.get("Content-Length")
        if bruto is None:
            return {}
        try:
            tamanho = int(bruto)
        except (TypeError, ValueError):
            raise ErroApi(400, "Requisição inválida.")
        if tamanho <= 0:
            return {}
        if tamanho > MAX_CORPO_BYTES:
            raise ErroApi(413, "Requisição muito grande.")
        dados = self.rfile.read(tamanho)
        try:
            valor = json.loads(dados.decode("utf-8"))
        except Exception:
            raise ErroApi(400, "Requisição inválida: JSON malformado.")
        if not isinstance(valor, dict):
            raise ErroApi(400, "Requisição inválida.")
        return valor

    def _token(self):
        return (self.headers.get("X-Admin-Token") or "").strip()

    def _exigir_admin(self):
        token = self._token()
        if not sessao_valida(token):
            raise ErroApi(401, "Sessão administrativa expirada. Entre novamente no painel.")
        return token

    # ------------------------------ rotas HTTP ------------------------------ #

    def do_GET(self):
        caminho = urllib.parse.urlsplit(self.path).path
        if caminho == "/api" or caminho.startswith("/api/"):
            self._tratar_api("GET", caminho)
            return
        self._servir_estatico(caminho)

    def do_HEAD(self):
        caminho = urllib.parse.urlsplit(self.path).path
        if caminho == "/api" or caminho.startswith("/api/"):
            self._json(405, {"erro": "Método não permitido."})
            return
        self._servir_estatico(caminho)

    def do_POST(self):
        caminho = urllib.parse.urlsplit(self.path).path
        if caminho == "/api" or caminho.startswith("/api/"):
            self._tratar_api("POST", caminho)
            return
        self._json(405, {"erro": "Método não permitido."})

    def do_PUT(self):
        caminho = urllib.parse.urlsplit(self.path).path
        if caminho == "/api" or caminho.startswith("/api/"):
            self._tratar_api("PUT", caminho)
            return
        self._json(405, {"erro": "Método não permitido."})

    def do_DELETE(self):
        caminho = urllib.parse.urlsplit(self.path).path
        if caminho == "/api" or caminho.startswith("/api/"):
            self._tratar_api("DELETE", caminho)
            return
        self._json(405, {"erro": "Método não permitido."})

    # ------------------------------ arquivos estáticos ------------------------------ #

    def _servir_estatico(self, caminho_url):
        try:
            caminho_texto = urllib.parse.unquote(caminho_url or "/").replace("\\", "/")
            partes = [parte for parte in caminho_texto.split("/") if parte not in ("", ".")]
            if any(parte == ".." for parte in partes):
                raise ValueError("caminho inválido")
            base = PASTA_SITE.resolve()
            alvo = base.joinpath(*partes) if partes else base
            alvo = alvo.resolve()
            if alvo != base and base not in alvo.parents:
                raise ValueError("fora da pasta do site")
            if alvo.is_dir():
                alvo = alvo / "index.html"
            if not alvo.is_file():
                self._html(404, "Página não encontrada", "O endereço informado não existe neste site.")
                return
            conteudo = alvo.read_bytes()
            tipo = TIPOS_MIME.get(alvo.suffix.lower(), "application/octet-stream")
            self._enviar_bytes(200, conteudo, tipo)
        except (ValueError, OSError):
            self._html(404, "Página não encontrada", "O endereço informado não existe neste site.")

    # ------------------------------ API ------------------------------ #

    def _tratar_api(self, metodo, caminho_bruto):
        caminho = caminho_bruto.rstrip("/") or "/"
        try:
            if caminho == "/api/estado":
                if metodo == "GET":
                    with TRAVA:
                        resposta = {"revisao": int(ESTADO.get("revisao") or 0), "estado": estado_publico()}
                    self._json(200, resposta)
                elif metodo == "PUT":
                    self._atualizar_estado()
                else:
                    raise ErroApi(405, "Método não permitido.")
                return

            if caminho == "/api/login":
                if metodo != "POST":
                    raise ErroApi(405, "Método não permitido.")
                self._login()
                return

            if caminho == "/api/logout":
                if metodo != "POST":
                    raise ErroApi(405, "Método não permitido.")
                token = self._token()
                if token:
                    with TRAVA:
                        SESSOES.pop(token, None)
                self._json(200, {"ok": True})
                return

            if caminho == "/api/senha":
                if metodo != "POST":
                    raise ErroApi(405, "Método não permitido.")
                self._definir_senha()
                return

            if caminho == "/api/whatsapp":
                if metodo != "POST":
                    raise ErroApi(405, "Método não permitido.")
                self._configurar_whatsapp()
                return

            if caminho == "/api/whatsapp/teste":
                if metodo != "POST":
                    raise ErroApi(405, "Método não permitido.")
                self._testar_whatsapp()
                return

            raise ErroApi(404, "Rota não encontrada.")
        except ErroApi as erro:
            self._json(erro.status, {"erro": erro.mensagem})
        except Exception:
            log_erro("[erro] Falha ao processar " + metodo + " " + caminho_bruto + ":")
            traceback.print_exc()
            self._json(500, {"erro": "Erro interno do servidor."})

    def _login(self):
        corpo = self._ler_corpo()
        senha = str(corpo.get("senha") or "")
        with TRAVA:
            credencial = (ESTADO.get("config") or {}).get("senha")
        if not credencial or not credencial.get("hash"):
            raise ErroApi(400, "Ainda não existe palavra-chave cadastrada.")
        if not conferir_credencial(senha, credencial):
            time.sleep(0.35)
            raise ErroApi(401, "Palavra-chave incorreta.")
        limpar_sessoes_expiradas()
        token = criar_sessao()
        self._json(200, {
            "ok": True,
            "token": token,
            "expiraEm": (datetime.now() + timedelta(seconds=DURACAO_SESSAO_SEGUNDOS)).isoformat(timespec="seconds"),
        })

    def _definir_senha(self):
        corpo = self._ler_corpo()
        nova = str(corpo.get("nova") or "")
        atual = str(corpo.get("atual") or "")
        if len(nova) < 6:
            raise ErroApi(400, "A palavra-chave deve ter pelo menos 6 caracteres.")

        with TRAVA:
            cfg = ESTADO["config"]
            credencial = cfg.get("senha")
            primeira_vez = not (isinstance(credencial, dict) and credencial.get("hash"))
            if primeira_vez:
                cfg["senha"] = criar_credencial(nova)
                SESSOES.clear()
                token = criar_sessao()
                marcar_revisao()
                salvar_estado()
                self._json(200, {"ok": True, "token": token, "revisao": int(ESTADO["revisao"])})
                return

        token_atual = self._exigir_admin()
        if not conferir_credencial(atual, credencial):
            time.sleep(0.35)
            raise ErroApi(400, "Palavra-chave atual incorreta.")

        nova_credencial = criar_credencial(nova)
        with TRAVA:
            credencial_agora = (ESTADO.get("config") or {}).get("senha") or {}
            if credencial_agora.get("hash") != credencial.get("hash"):
                raise ErroApi(409, "A palavra-chave foi alterada em outro aparelho. Entre novamente.")
            ESTADO["config"]["senha"] = nova_credencial
            SESSOES.clear()
            token = criar_sessao()
            salvar_estado()
            revisao = int(ESTADO.get("revisao") or 0)
        self._json(200, {
            "ok": True,
            "token": token,
            "revisao": revisao,
            "tokenAnterior": token_atual,
        })

    def _atualizar_estado(self):
        self._exigir_admin()
        corpo = self._ler_corpo()
        base_revisao = corpo.get("baseRevisao")
        estado_recebido = corpo.get("estado")
        with TRAVA:
            revisao_atual = int(ESTADO.get("revisao") or 0)
            try:
                base_numero = int(base_revisao)
            except (TypeError, ValueError):
                raise ErroApi(400, "Revisão inválida.")
            if base_numero != revisao_atual:
                raise ErroApi(409, "Os dados foram alterados em outro aparelho. A tela foi atualizada com as informações mais recentes; tente novamente.")
            novo = validar_estado_recebido(estado_recebido, {
                "config": ESTADO.get("config") or config_padrao(),
            })
            ESTADO["config"] = novo["config"]
            ESTADO["participantes"] = novo["participantes"]
            ESTADO["lancamentos"] = novo["lancamentos"]
            ESTADO["jogos"] = novo["jogos"]
            revisao = marcar_revisao()
            salvar_estado()
        self._json(200, {"ok": True, "revisao": revisao})

    def _configurar_whatsapp(self):
        self._exigir_admin()
        corpo = self._ler_corpo()
        with TRAVA:
            w = ESTADO["config"].setdefault("whatsapp", whatsapp_padrao())
            w = normalizar_config({"whatsapp": w})["whatsapp"]
            data_anterior = w.get("data")
            if "ativo" in corpo:
                w["ativo"] = bool(corpo.get("ativo"))
            if "telefone" in corpo:
                digitos = re.sub(r"\D", "", str(corpo.get("telefone") or ""))
                if digitos and not (10 <= len(digitos) <= 15):
                    raise ErroApi(400, "Informe o telefone com DDI + DDD + número, somente números (ex.: 5564999999999).")
                w["telefone"] = digitos
            if "chaveApi" in corpo:
                chave = str(corpo.get("chaveApi") or "").strip()
                if chave:
                    w["chaveApi"] = chave
            if "data" in corpo:
                data = str(corpo.get("data") or "").strip()
                if data:
                    try:
                        datetime.strptime(data, "%Y-%m-%d")
                    except ValueError:
                        raise ErroApi(400, "Data inválida. Use o formato AAAA-MM-DD.")
                w["data"] = data
            if "intervaloMin" in corpo:
                try:
                    intervalo = int(corpo.get("intervaloMin"))
                except (TypeError, ValueError):
                    raise ErroApi(400, "Intervalo inválido.")
                if intervalo < 10 or intervalo > 1440:
                    raise ErroApi(400, "O intervalo deve ficar entre 10 e 1440 minutos.")
                w["intervaloMin"] = intervalo
            for campo, rotulo, padrao in (
                ("silencioInicio", "início", "00:00"),
                ("silencioFim", "fim", "08:00"),
            ):
                if campo in corpo:
                    valor = str(corpo.get(campo) or "").strip()
                    if valor and not re.match(r"^([01]\d|2[0-3]):[0-5]\d$", valor):
                        raise ErroApi(400, "Horário de " + rotulo + " do silêncio inválido (use HH:MM).")
                    w[campo] = valor or padrao
            if w.get("ativo"):
                if not w.get("telefone"):
                    raise ErroApi(400, "Informe o telefone do WhatsApp antes de ativar os envios.")
                if not w.get("data"):
                    raise ErroApi(400, "Informe a data do envio antes de ativar os envios.")
                if not w.get("chaveApi"):
                    raise ErroApi(400, "Informe a chave da API do CallMeBot antes de ativar os envios.")
            if w.get("data") != data_anterior:
                w["ultimaTentativaISO"] = None
                w["ultimoEnvioISO"] = None
                w["ultimoStatus"] = ""
                w["ultimoErro"] = ""
            ESTADO["config"]["whatsapp"] = w
            revisao = marcar_revisao()
            salvar_estado()
            resposta_w = whatsapp_publico(w)
        self._json(200, {"ok": True, "revisao": revisao, "whatsapp": resposta_w})

    def _testar_whatsapp(self):
        self._exigir_admin()
        self._ler_corpo()
        with TRAVA:
            w = (ESTADO.get("config") or {}).get("whatsapp") or {}
            telefone = str(w.get("telefone") or "")
            chave = str(w.get("chaveApi") or "")
            texto = montar_mensagem_teste(ESTADO.get("config") or {})
            if not telefone or not chave:
                self._json(200, {
                    "ok": False,
                    "erro": "Salve o telefone e a chave da API do CallMeBot antes de testar.",
                    "whatsapp": whatsapp_publico(w),
                    "revisao": int(ESTADO.get("revisao") or 0),
                })
                return
        ok, detalhe = enviar_whatsapp(telefone, chave, texto)
        with TRAVA:
            w = (ESTADO.get("config") or {}).get("whatsapp") or {}
            if ok:
                w["ultimoErro"] = ""
                w["ultimoStatus"] = "Mensagem de teste enviada com sucesso."
            else:
                w["ultimoErro"] = detalhe[:300]
                w["ultimoStatus"] = "Falha na mensagem de teste."
            revisao = marcar_revisao()
            salvar_estado()
            resposta_w = whatsapp_publico(w)
        self._json(200, {
            "ok": ok,
            "erro": None if ok else detalhe,
            "detalhe": detalhe,
            "whatsapp": resposta_w,
            "revisao": revisao,
        })


# --------------------------------------------------------------------------- #
# Início do servidor
# --------------------------------------------------------------------------- #

def ips_da_rede():
    ips = []
    try:
        sonda = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            sonda.connect(("8.8.8.8", 80))
            ip = sonda.getsockname()[0]
            if ip and not ip.startswith("127."):
                ips.append(ip)
        finally:
            sonda.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except OSError:
        pass
    return ips


def descrever_whatsapp(cfg):
    w = (cfg or {}).get("whatsapp") or {}
    if not w.get("ativo"):
        return "envio automático desativado"
    data = str(w.get("data") or "")
    try:
        data_fmt = datetime.strptime(data, "%Y-%m-%d").strftime("%d/%m/%Y")
    except ValueError:
        data_fmt = data or "sem data"
    return (
        "ativo para " + data_fmt + " (a cada " + str(w.get("intervaloMin") or 90)
        + " min, silêncio " + str(w.get("silencioInicio") or "00:00")
        + "–" + str(w.get("silencioFim") or "08:00") + ")"
    )


def imprimir_cabecalho(porta, cfg):
    linhas = []
    linhas.append("=" * 62)
    linhas.append("  Gincana Revellion — servidor local")
    linhas.append("=" * 62)
    linhas.append("  Neste computador:  http://localhost:" + str(porta) + "/")
    for ip in ips_da_rede():
        linhas.append("  Na rede local:     http://" + ip + ":" + str(porta) + "/")
        linhas.append("  Painel admin:      http://" + ip + ":" + str(porta) + "/admin.html")
    linhas.append("  Dados salvos em:   " + str(arquivo_dados()))
    linhas.append("  WhatsApp:          " + descrever_whatsapp(cfg))
    linhas.append("  Pressione Ctrl+C nesta janela para parar o servidor.")
    linhas.append("=" * 62)
    for linha in linhas:
        log(linha)


def servidor_local_ativo(porta):
    try:
        with urllib.request.urlopen("http://127.0.0.1:" + str(porta) + "/api/estado", timeout=1.0) as resposta:
            return resposta.status == 200
    except Exception:
        return False


def redefinir_senha_cli(args, nova_senha):
    if servidor_local_ativo(args.porta):
        log_erro("O servidor da Gincana Revellion parece estar aberto na porta " + str(args.porta) + ".")
        log_erro("Feche a janela preta do servidor (iniciar-servidor.bat) e rode a redefinição de novo.")
        return 1
    if not nova_senha:
        try:
            nova_senha = getpass.getpass("Nova palavra-chave (mínimo 6 caracteres): ")
            confirmacao = getpass.getpass("Repita a nova palavra-chave: ")
        except (EOFError, KeyboardInterrupt):
            log("")
            return 1
        if nova_senha != confirmacao:
            log_erro("As palavras-chave digitadas não são iguais.")
            return 1
    nova_senha = str(nova_senha)
    if len(nova_senha) < 6:
        log_erro("A palavra-chave deve ter pelo menos 6 caracteres.")
        return 1
    with TRAVA:
        carregar_ou_criar_estado()
        ESTADO["config"]["senha"] = criar_credencial(nova_senha)
        SESSOES.clear()
        marcar_revisao()
        salvar_estado()
    log("Palavra-chave do administrador redefinida com sucesso.")
    log("Abra o servidor (iniciar-servidor.bat) e entre no painel com a nova palavra-chave.")
    return 0


def principal():
    global ARQUIVO_DADOS, VERBOSO

    parser = argparse.ArgumentParser(description="Servidor local da Gincana Revellion")
    parser.add_argument("--porta", type=int, default=int(os.environ.get("REVELLION_PORTA") or PORTA_PADRAO),
                        help="Porta do servidor (padrão: 8080)")
    parser.add_argument("--host", default=os.environ.get("REVELLION_HOST") or HOST_PADRAO,
                        help="Endereço de escuta (padrão: 0.0.0.0, toda a rede local)")
    parser.add_argument("--dados", default=os.environ.get("REVELLION_DADOS") or str(PASTA_DADOS_PADRAO),
                        help="Pasta onde fica o arquivo dados.json (padrão: ./dados)")
    parser.add_argument("--redefinir-senha", nargs="?", const="", default=None, metavar="NOVA_SENHA",
                        help="Redefine a palavra-chave do administrador e sai (sem valor, pergunta no terminal)")
    args = parser.parse_args()

    for fluxo in (sys.stdout, sys.stderr):
        try:
            fluxo.reconfigure(errors="replace")
        except Exception:
            pass

    if not PASTA_SITE.is_dir():
        log_erro("Pasta do site não encontrada: " + str(PASTA_SITE))
        log_erro("Coloque o servidor.py na mesma pasta da pasta 'pontuacao'.")
        return 1

    pasta_dados = Path(args.dados).expanduser()
    if not pasta_dados.is_absolute():
        pasta_dados = (Path.cwd() / pasta_dados).resolve()
    pasta_dados.mkdir(parents=True, exist_ok=True)
    ARQUIVO_DADOS = pasta_dados / "dados.json"

    if args.redefinir_senha is not None:
        return redefinir_senha_cli(args, args.redefinir_senha)

    with TRAVA:
        carregar_ou_criar_estado()

    try:
        servidor = ServidorRevellion((args.host, args.porta), Manipulador)
    except OSError as erro:
        log_erro("Não foi possível abrir a porta " + str(args.porta) + ": " + str(erro))
        log_erro("A porta pode estar em uso por outro programa. Tente outro valor, por exemplo:")
        log_erro("    py servidor.py --porta 8090")
        return 1

    porta_real = servidor.server_address[1]
    try:
        intervalo = float(os.environ.get("REVELLION_AGENDADOR_SEGUNDOS") or INTERVALO_VERIFICACAO_PADRAO)
    except ValueError:
        intervalo = INTERVALO_VERIFICACAO_PADRAO
    intervalo = max(0.2, intervalo)

    parar = threading.Event()
    agendador = threading.Thread(target=laco_agendador, args=(parar, intervalo), name="agendador-whatsapp", daemon=True)
    agendador.start()

    with TRAVA:
        cfg = copy.deepcopy(ESTADO.get("config") or {})
    imprimir_cabecalho(porta_real, cfg)

    try:
        servidor.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        log("")
        log("Servidor encerrado.")
    finally:
        parar.set()
        try:
            servidor.server_close()
        except Exception:
            pass
    return 0


if __name__ == "__main__":
    sys.exit(principal())
