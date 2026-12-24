#!/usr/bin/env python3
"""Exporta o espaço Estudos para Concursos para este repositório (staging).

Copia o código-fonte do espaço e exporta, somente leitura do app.db, todo o
conteúdo do espaço, organizado em conteudo/: aulas dos flashcards, roteiros
das aulas em voz (sem os MP3, binários), mapas mentais, concursos
disponíveis, packs de frases, questões extras das aulas e flashcards brutos
importados (por grupo). Pedido do Marcos em 24/12/2026: mandar tudo que
falta, exceto histórico de respostas e progresso — progresso, respostas,
simulados e chat continuam fora por decisão dele. Não exporta credenciais,
tokens de tarefas nem os MP3.

Uso: python3 scripts/exportar-conteudo.py
Variáveis opcionais: ESPACO_DIR (padrão ~/workspace/ts-spaces/estudos-para-concursos)
e REPO_DIR (padrão: a raiz deste repositório).
Saída: uma linha JSON com as contagens exportadas.
"""
import json
import os
import re
import shutil
import sqlite3
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

ESPACO = Path(os.environ.get(
    "ESPACO_DIR", Path.home() / "workspace/ts-spaces/estudos-para-concursos"))
REPO = Path(os.environ.get("REPO_DIR", Path(__file__).resolve().parent.parent))

ARQUIVOS_CODIGO = [
    "AGENTS.md", "bun.lock", "bunfig.toml", "package.json", "space.json",
    "tsconfig.base.json",
    "client/build.mjs", "client/index.html", "client/tsconfig.json",
    "server/tsconfig.json",
]
PASTAS_CODIGO = ["client/src", "server/src", "drizzle"]


def slug(texto: str, limite: int = 60) -> str:
    texto = unicodedata.normalize("NFKD", texto or "")
    texto = texto.encode("ascii", "ignore").decode().lower()
    texto = re.sub(r"[^a-z0-9]+", "-", texto).strip("-")
    return (texto[:limite].strip("-") or "sem-titulo")


def escrever(caminho: Path, conteudo: str) -> None:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    if not caminho.exists() or caminho.read_text(encoding="utf-8") != conteudo:
        caminho.write_text(conteudo, encoding="utf-8")


def limpar_gerados(pasta: Path, manter: set[Path]) -> None:
    if not pasta.exists():
        return
    for arquivo in pasta.rglob("*"):
        if arquivo.is_file() and arquivo not in manter:
            arquivo.unlink()
    for diretorio in sorted(pasta.rglob("*"), reverse=True):
        if diretorio.is_dir() and not any(diretorio.iterdir()):
            diretorio.rmdir()


def copiar_codigo() -> None:
    for rel in ARQUIVOS_CODIGO:
        origem = ESPACO / rel
        if origem.exists():
            destino = REPO / rel
            destino.parent.mkdir(parents=True, exist_ok=True)
            if not destino.exists() or destino.read_bytes() != origem.read_bytes():
                shutil.copyfile(origem, destino)
    for rel in PASTAS_CODIGO:
        origem_dir = ESPACO / rel
        manter = set()
        for origem in sorted(origem_dir.rglob("*")):
            if not origem.is_file() or origem.name.startswith(".tsbuildinfo"):
                continue
            destino = REPO / rel / origem.relative_to(origem_dir)
            manter.add(destino)
            destino.parent.mkdir(parents=True, exist_ok=True)
            if not destino.exists() or destino.read_bytes() != origem.read_bytes():
                shutil.copyfile(origem, destino)
        limpar_gerados(REPO / rel, manter)


def data_iso(ms) -> str:
    if not ms:
        return ""
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).date().isoformat()


def questoes_md(questoes) -> str:
    linhas = []
    for i, q in enumerate(questoes or [], 1):
        linhas.append(f"### Questão {i}\n")
        if q.get("topic"):
            linhas.append(f"*Tema: {q['topic']}*\n")
        linhas.append(f"{q.get('q', '')}\n")
        for j, opcao in enumerate(q.get("options") or []):
            linhas.append(f"- **{chr(65 + j)})** {opcao}")
        resposta = q.get("answer")
        if isinstance(resposta, int) and 0 <= resposta < 26:
            linhas.append(f"\n**Resposta: {chr(65 + resposta)}**")
        if q.get("explain"):
            linhas.append(f"\n{q['explain']}")
        linhas.append("")
    return "\n".join(linhas)


def exportar() -> dict:
    copiar_codigo()
    con = sqlite3.connect(f"file:{ESPACO / 'app.db'}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA query_only = ON")
    conteudo = REPO / "conteudo"
    resumo = {}

    # Aulas dos flashcards
    pasta = conteudo / "aulas-flashcards"
    manter, indice_aulas = set(), []
    for r in con.execute(
            "SELECT * FROM flashcard_lessons ORDER BY group_name, topic, id"):
        corpo = json.loads(r["body_json"] or "[]")
        pontos = json.loads(r["key_points_json"] or "[]")
        questoes = json.loads(r["questions_json"] or "[]")
        caminho = pasta / slug(r["group_name"]) / f"{r['id']}-{slug(r['topic'])}.md"
        manter.add(caminho)
        texto = [f"# {r['title']}", "",
                 f"- Matéria/grupo: {r['group_name']}",
                 f"- Tema: {r['topic']}",
                 f"- Duração estimada: {r['minutes']} min",
                 f"- Flashcards cobertos: {r['cards_covered']}",
                 f"- Gerada em: {data_iso(r['created_at'])}", ""]
        texto += [str(parte) + "\n" for parte in corpo]
        if pontos:
            texto += ["## Pontos-chave", ""] + [f"- {p}" for p in pontos] + [""]
        if questoes:
            texto += ["## Questões comentadas", "", questoes_md(questoes)]
        escrever(caminho, "\n".join(texto).rstrip() + "\n")
        indice_aulas.append({
            "id": r["id"], "grupo": r["group_name"], "tema": r["topic"],
            "titulo": r["title"],
            "arquivo": str(caminho.relative_to(REPO))})
    limpar_gerados(pasta, manter)
    resumo["aulas_flashcards"] = len(indice_aulas)

    # Roteiros das aulas em voz (sem MP3, sem selo de ouvida)
    pasta = conteudo / "aulas-em-voz"
    manter, indice_voz = set(), []
    for r in con.execute(
            "SELECT * FROM voice_lessons WHERE script != '' ORDER BY subject, topic, id"):
        caminho = pasta / f"{r['id']}-{slug(r['topic'] or r['title'])}.md"
        manter.add(caminho)
        duracao = (f"{r['duration_seconds'] // 60}min{r['duration_seconds'] % 60:02d}s"
                   if r["duration_seconds"] else "—")
        texto = [f"# {r['title'] or r['topic']}", "",
                 f"- Matéria: {r['subject']}",
                 f"- Tema: {r['topic']}",
                 f"- Duração do áudio: {duracao}",
                 f"- Status: {r['status']}", "",
                 "## Roteiro / transcrição", "", r["script"].strip(), ""]
        escrever(caminho, "\n".join(texto))
        indice_voz.append({
            "id": r["id"], "materia": r["subject"], "tema": r["topic"],
            "titulo": r["title"], "status": r["status"],
            "arquivo": str(caminho.relative_to(REPO))})
    limpar_gerados(pasta, manter)
    resumo["aulas_em_voz"] = len(indice_voz)

    # Mapas mentais das aulas
    pasta = conteudo / "mapas-mentais"
    manter = set()
    for r in con.execute(
            "SELECT lesson_key, mindmap_json FROM lesson_mindmaps "
            "WHERE mindmap_json != '' ORDER BY lesson_key"):
        caminho = pasta / f"{slug(r['lesson_key'], 80)}.json"
        manter.add(caminho)
        try:
            dados = json.loads(r["mindmap_json"])
            texto = json.dumps(dados, ensure_ascii=False, indent=2) + "\n"
        except json.JSONDecodeError:
            texto = r["mindmap_json"].rstrip() + "\n"
        escrever(caminho, texto)
    limpar_gerados(pasta, manter)
    resumo["mapas_mentais"] = len(manter)

    # Concursos disponíveis (só campos substantivos, sem carimbos de busca)
    concursos = []
    for r in con.execute(
            "SELECT org, role, city, uf, scope, registration_start, "
            "registration_end, exam_date, registration_url, source_url, "
            "source_name FROM available_exams "
            "ORDER BY registration_end IS NULL, registration_end, org, role"):
        concursos.append(dict(r))
    escrever(conteudo / "concursos-disponiveis.json",
             json.dumps(concursos, ensure_ascii=False, indent=2) + "\n")
    resumo["concursos_disponiveis"] = len(concursos)

    # Packs de frases (sem a resposta marcada pelo aluno)
    frases = []
    for r in con.execute(
            "SELECT pack, topic, phrase, question, options_json, answer, "
            "explanation FROM phrase_questions ORDER BY pack, id"):
        item = dict(r)
        item["options"] = json.loads(item.pop("options_json") or "[]")
        frases.append(item)
    escrever(conteudo / "frases.json",
             json.dumps(frases, ensure_ascii=False, indent=2) + "\n")
    resumo["frases"] = len(frases)

    # Questões geradas para as aulas (base + extras), sem respostas do aluno
    extras = []
    for r in con.execute(
            "SELECT lesson_key, base_questions_json, extra_questions_json "
            "FROM lesson_question_state ORDER BY lesson_key"):
        base = json.loads(r["base_questions_json"] or "[]")
        novas = json.loads(r["extra_questions_json"] or "[]")
        if base or novas:
            extras.append({"aula": r["lesson_key"], "base": base, "extras": novas})
    escrever(conteudo / "questoes-das-aulas.json",
             json.dumps(extras, ensure_ascii=False, indent=2) + "\n")
    resumo["aulas_com_questoes"] = len(extras)

    # Flashcards brutos importados, um JSON por grupo (sem progresso pessoal)
    pasta = conteudo / "flashcards-importados"
    manter, indice_grupos, total_cartoes = set(), [], 0
    grupos = {}
    for r in con.execute(
            "SELECT id, deck, group_name, topic, front, back, image, "
            "image_back, tags, notetype FROM anki_flashcards "
            "ORDER BY group_name, topic, id"):
        grupos.setdefault(r["group_name"], []).append(dict(r))
    for grupo in sorted(grupos):
        caminho = pasta / f"{slug(grupo)}.json"
        manter.add(caminho)
        escrever(caminho, json.dumps(
            {"grupo": grupo, "total": len(grupos[grupo]),
             "cartoes": grupos[grupo]},
            ensure_ascii=False, indent=2) + "\n")
        indice_grupos.append({
            "grupo": grupo, "total": len(grupos[grupo]),
            "arquivo": str(caminho.relative_to(REPO))})
        total_cartoes += len(grupos[grupo])
    limpar_gerados(pasta, manter)
    resumo["flashcards_importados"] = total_cartoes

    escrever(conteudo / "indice.json", json.dumps({
        "contagens": resumo,
        "aulas_flashcards": indice_aulas,
        "aulas_em_voz": indice_voz,
        "flashcards_importados_por_grupo": indice_grupos,
        "pastas": {
            "aulas-flashcards": "aulas geradas dos flashcards, por matéria",
            "aulas-em-voz": "roteiros/transcrições das aulas em voz (MP3 fora, binário)",
            "mapas-mentais": "mapas mentais das aulas",
            "flashcards-importados": "flashcards brutos importados, JSON por grupo",
        },
    }, ensure_ascii=False, indent=2) + "\n")
    con.close()
    return resumo


if __name__ == "__main__":
    print(json.dumps(exportar(), ensure_ascii=False))
