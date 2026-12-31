#!/usr/bin/env python3
"""Confere os estudos antes de publicar. Uso: python3 testes/validar.py d011 d012   (sem nomes: confere todos)"""
import json, re, sys, glob, os, unicodedata
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dados')
ler = lambda p: json.load(open(os.path.join(R, p), encoding='utf-8'))
plano = {d['id']: (s, d) for s in ler('plano.json')['semanas'] for d in s['dias']}
guia = ler('guia.json')
norm = lambda t: re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', t.lower()).encode('ascii', 'ignore').decode()).strip()
BIBLIA = ' '.join(norm(' '.join(ler('texto/' + os.path.basename(f))['v'].values())) for f in glob.glob(os.path.join(R, 'texto', '*.json')))
TEXTO = {os.path.basename(f)[:-5]: ler('texto/' + os.path.basename(f))['v'] for f in glob.glob(os.path.join(R, 'texto', '*.json'))}
SIGLA = {'Mateus': 'mt', 'Marcos': 'mc', 'Lucas': 'lc', 'João': 'jo', '2 Coríntios': '2co', 'Gálatas': 'gl', 'Filipenses': 'fp'}
LIVROS = '''Gênesis|Êxodo|Levítico|Números|Deuteronômio|Josué|Juízes|Rute|1 Samuel|2 Samuel|1 Reis|2 Reis|1 Crônicas|2 Crônicas|Esdras|Neemias|Ester|Jó|Salmos?|Provérbios|Eclesiastes|Cântico dos Cânticos|Isaías|Jeremias|Lamentações|Ezequiel|Daniel|Oseias|Joel|Amós|Obadias|Jonas|Miqueias|Naum|Habacuque|Sofonias|Ageu|Zacarias|Malaquias|Mateus|Marcos|Lucas|João|Atos|Romanos|1 Coríntios|2 Coríntios|Gálatas|Efésios|Filipenses|Colossenses|1 Tessalonicenses|2 Tessalonicenses|1 Timóteo|2 Timóteo|Tito|Filemom|Hebreus|Tiago|1 Pedro|2 Pedro|1 João|2 João|3 João|Judas|Apocalipse'''
COMPLETA = re.compile(rf'(?<![\w.])({LIVROS}) (\d+)\.(\d+)(?:-(\d+))?(?!\.?\d)')

def referencias(t):
    """Referência sempre inteira: livro, capítulo e versículo."""
    ruins = [m[0] for m in re.finditer(r'\b(?:vers[íi]culos?|vv?\.|cap[íi]tulos?|cap\.) ?\d+(?:[-–]\d+)?', t, re.I)]
    ok = [m.span() for m in COMPLETA.finditer(t)]
    ruins += [m[0] for m in re.finditer(r'(?<![\w.])\d{1,3}\.\d{1,3}(?:-\d+)?(?!\.?\d)', t) if not any(a <= m.start() < b for a, b in ok)]
    return ruins

def citacoes(t):
    """Toda citação da Bíblia Livre com duas palavras ou mais traz perto a referência certa."""
    ps, pos, ruins = re.split(r'["“”]', t), 0, []
    for k, q in enumerate(ps):
        ini, pos = pos, pos + len(q) + 1
        if k % 2 == 0: continue
        for parte in re.split(r'…|\.\.\.', q):
            if len(parte.split()) < 2 or f' {norm(parte)} ' not in f' {BIBLIA} ': continue
            perto = [m for m in COMPLETA.finditer(t) if ini - 110 <= m.start() <= ini + len(q) + 60]
            def bate(m):
                v = TEXTO.get(SIGLA.get(m[1], '') + m[2])
                return True if v is None else f' {norm(parte)} ' in ' ' + norm(' '.join(v.get(str(n), '') for n in range(int(m[3]), int(m[4] or m[3]) + 1))) + ' '
            if not any(bate(m) for m in perto): ruins.append(parte.strip())
    return ruins
DIAS = r'\b(ontem|amanhã|segunda-feira|terça-feira|quarta-feira|quinta-feira|sexta-feira|sábado de manhã|janeiro|fevereiro|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b'

def confiavel(u):
    m = re.match(r'https://([^/?#]+)([^?#]*)', u or '')
    if not m: return False
    host, alvo = m[1].lower(), (m[1] + m[2]).lower()
    for c in guia['fontesConfiaveis']:
        if c.startswith('.'):
            if host.endswith(c): return True
        elif '/' in c:
            d, _, cam = c.partition('/')
            if (host == d or host.endswith('.' + d)) and alvo[len(host) + 1:].startswith(cam): return True
        elif host == c or host.endswith('.' + c): return True
    return False

def revisao(i, fontes):
    """Sem revisão registrada, com fonte confiável para cada fato, o estudo não passa."""
    er = [f"fonte fora da lista de confiáveis: {x.get('u')}" for x in fontes if not confiavel(x.get('u'))]
    try: r = ler(f'revisoes/{i}.json')
    except FileNotFoundError: return er + ['falta a revisão em dados/revisoes']
    it = r.get('itens') or []
    if r.get('id') != i or len(it) < 4: er.append('revisão com menos de quatro itens')
    for x in it:
        a = (x.get('afirmacao') or '')[:60]
        if x.get('veredito') not in ('confirmada', 'ajustada', 'interpretação sinalizada'): er.append(f'revisão sem veredito válido: "{a}"')
        if x.get('tipo') not in ('histórico', 'linguístico', 'teológico', 'bíblico'): er.append(f'revisão sem tipo: "{a}"')
        if x.get('tipo') != 'bíblico' and not x.get('fontes'): er.append(f'revisão sem fonte: "{a}"')
        if x.get('tipo') == 'bíblico' and not x.get('fontes') and not COMPLETA.search(x.get('nota', '')): er.append(f'revisão sem referência bíblica: "{a}"')
        if x.get('veredito') == 'ajustada' and not x.get('nota'): er.append(f'ajuste sem explicação: "{a}"')
        if x.get('conferida') not in ('página aberta', 'texto bíblico') and not (x.get('conferida') == 'trecho da busca' and i <= 'd010'): er.append(f'fonte não aberta na revisão: "{a}"')
        er += [f'fonte fora da lista de confiáveis: {u}' for u in x.get('fontes') or [] if not confiavel(u)]
    return er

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
    lo, hi = guia['limites']['contextoLeituraLonga' if lidos > 30 else 'contexto']
    if not lo <= n <= hi: erros.append(f'contexto com {n} palavras (de {lo} a {hi}, em guia.json, limites)')
    p = e.get('perguntas') or []
    if len(p) != 3 or any(not x.get('p') or not x.get('dica') for x in p): erros.append('são três perguntas, todas com dica')
    elif not p[2]['dica'].startswith('Se travar, comece por'): erros.append('a terceira dica começa com "Se travar, comece por"')
    q = (e.get('noite') or {}).get('perguntas') or []
    if len(q) != 2 or any(not x.get('p') or not x.get('r') for x in q): erros.append('a noite tem duas perguntas com resposta')
    if len((e.get('noite') or {}).get('spoiler', '')) < 40: erros.append('spoiler vazio ou curto')
    f = e.get('fontes') or []
    if not f or any(not re.match(r'https://', x.get('u', '')) or not x.get('t') for x in f): erros.append('fontes sem título ou sem link https')
    erros += revisao(i, f)
    corpo = json.dumps({k: v for k, v in e.items() if k != 'fontes'}, ensure_ascii=False)
    for m in re.finditer(r'(?:Gênesis|Êxodo|Salmos?|Isaías|Jeremias|Ezequiel|Mateus|Marcos|Lucas|João|Atos|Romanos|Coríntios|Gálatas|Efésios|Filipenses|Colossenses|Hebreus|Tiago|Pedro|Apocalipse) \d+(?!\d|\.\d)', corpo):
        erros.append(f'referência sem versículo: "{m[0]}"')
    if e.get('guiaVersao') != guia['versao']: avisos.append(f"guiaVersao {e.get('guiaVersao')}, guia {guia['versao']}")
    txt = json.dumps({k: v for k, v in e.items() if k not in ('fontes', 'geradoEm', 'titulo')}, ensure_ascii=False).replace('\\"', '"')
    for m in re.finditer(DIAS, txt, re.I): erros.append(f'palavra que depende da data: {m[0]}')
    campos = [*((x.get('t', '') + '. ' + x.get('x', '')) for x in c), e.get('leitura', ''), e.get('oracao', ''), e.get('fecharOracao', ''), e.get('fecharPratica', ''),
              *(x.get('p', '') + ' ' + x.get('dica', '') for x in p), *(x.get('p', '') + ' ' + x.get('r', '') for x in q), (e.get('noite') or {}).get('spoiler', '')]
    for t in campos:
        erros += [f'referência incompleta: "{r}"' for r in referencias(t)]
        erros += [f'citação sem a referência certa por perto: "{r}"' for r in citacoes(t)]
        for k, m in enumerate(re.split(r'["“”]', t)):
            if k % 2 and len(m.split()) >= 4 and '…' not in m and norm(m) not in BIBLIA: avisos.append(f'aspas que não estão na Bíblia Livre: "{m}"')
    return erros, avisos

ids = sys.argv[1:] or sorted(os.path.basename(f)[:-5] for f in glob.glob(os.path.join(R, 'estudos', 'd*.json')))
ruim = 0
for i in ids:
    er, av = conferir(i)
    ruim += bool(er)
    print(i, 'ERRO' if er else 'ok', '' if not er + av else '\n  - ' + '\n  - '.join(er + ['aviso: ' + a for a in av]))
sys.exit(1 if ruim else 0)
