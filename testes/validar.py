#!/usr/bin/env python3
"""Confere os estudos antes de publicar. Uso: python3 testes/validar.py d011 d012   (sem nomes: confere todos)"""
import json, re, sys, glob, os, unicodedata
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dados')
ler = lambda p: json.load(open(os.path.join(R, p), encoding='utf-8'))
plano = {d['id']: (s, d) for s in ler('plano.json')['semanas'] for d in s['dias']}
guia = ler('guia.json')
norm = lambda t: re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', t.lower()).encode('ascii', 'ignore').decode()).strip()
BIBLIA = ' '.join(norm(' '.join(ler('texto/' + os.path.basename(f))['v'].values())) for f in glob.glob(os.path.join(R, 'texto', '*.json')))
DIAS = r'\b(ontem|amanhã|segunda-feira|terça-feira|quarta-feira|quinta-feira|sexta-feira|sábado de manhã|janeiro|fevereiro|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b'

def conferir(i):
    e, erros, avisos = ler(f'estudos/{i}.json'), [], []
    s, d = plano[i]
    for k in ('id', 'n', 'ref', 'titulo', 'marca'):
        if e.get(k) != d[k]: erros.append(f'{k} diferente do plano: {e.get(k)!r}')
    if e.get('semana') != s['n']: erros.append('semana diferente do plano')
    for k in ('leitura', 'oracao', 'fecharOracao', 'fecharPratica'):
        if not isinstance(e.get(k), str) or len(e[k]) < 15: erros.append(f'{k} vazio ou curto')
    if not e.get('oracao', '').rstrip().endswith('Amém.'): erros.append('oracao não termina em Amém.')
    c = e.get('contexto') or []
    if not 5 <= len(c) <= 7: erros.append(f'contexto com {len(c)} blocos (de 5 a 7)')
    if any(b.get('k') not in ('ctx', 'volte', 'teo', 'interp') or not b.get('t') or not b.get('x') for b in c): erros.append('bloco de contexto incompleto')
    if not any(b.get('k') == 'volte' for b in c): erros.append('falta um bloco "volte"')
    if sum(b.get('k') == 'teo' for b in c) > 1: erros.append('mais de um bloco de teologia')
    n = sum(len((b.get('t', '') + ' ' + b.get('x', '')).split()) for b in c)
    lidos = sum(int(m[2] or m[1]) - int(m[1]) + 1 for m in re.finditer(r'\.(\d+)(?:-(\d+))?', d['ref']))
    lo, hi = (95, 150) if lidos > 30 else (160, 215)
    if not lo <= n <= hi: (avisos if guia.get('ajustes') else erros).append(f'contexto com {n} palavras (de {lo} a {hi}); se um ajuste do guia pede outro tamanho, siga o ajuste')
    p = e.get('perguntas') or []
    if len(p) != 3 or any(not x.get('p') or not x.get('dica') for x in p): erros.append('são três perguntas, todas com dica')
    elif not p[2]['dica'].startswith('Se travar, comece por'): erros.append('a terceira dica começa com "Se travar, comece por"')
    q = (e.get('noite') or {}).get('perguntas') or []
    if len(q) != 2 or any(not x.get('p') or not x.get('r') for x in q): erros.append('a noite tem duas perguntas com resposta')
    if len((e.get('noite') or {}).get('spoiler', '')) < 40: erros.append('spoiler vazio ou curto')
    f = e.get('fontes') or []
    if not f or any(not re.match(r'https://', x.get('u', '')) or not x.get('t') for x in f): erros.append('fontes sem título ou sem link https')
    if e.get('guiaVersao') != guia['versao']: avisos.append(f"guiaVersao {e.get('guiaVersao')}, guia {guia['versao']}")
    txt = json.dumps({k: v for k, v in e.items() if k not in ('fontes', 'geradoEm', 'titulo')}, ensure_ascii=False).replace('\\"', '"')
    for m in re.finditer(DIAS, txt, re.I): erros.append(f'palavra que depende da data: {m[0]}')
    for b in [*(x.get('x', '') for x in c), e.get('fecharOracao', ''), *(x.get('r', '') + ' | ' + x.get('p', '') for x in q)]:
        for m in re.findall(r'["“]([^"”]{12,})["”]', b):
            for parte in re.split(r'…|\.\.\.', m):
                if len(parte.split()) >= 3 and norm(parte) not in BIBLIA: avisos.append(f'aspas que não batem com a Bíblia Livre: "{parte.strip()}"')
    return erros, avisos

ids = sys.argv[1:] or sorted(os.path.basename(f)[:-5] for f in glob.glob(os.path.join(R, 'estudos', 'd*.json')))
ruim = 0
for i in ids:
    er, av = conferir(i)
    ruim += bool(er)
    print(i, 'ERRO' if er else 'ok', '' if not er + av else '\n  - ' + '\n  - '.join(er + ['aviso: ' + a for a in av]))
sys.exit(1 if ruim else 0)
