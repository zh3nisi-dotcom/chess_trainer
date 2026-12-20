"""Отбор задач из полной базы Lichess (lichess_db_puzzle.csv.zst, CC0).
Запуск: python3 tools/build_puzzles_lichess.py <путь к .csv.zst>  -> tools/puzzles_lichess.json
Берёт: общий пул по уровням рейтинга + задачи из партий, сыгранных дебютами репертуара."""
import sys, csv, io, json, random
import zstandard

random.seed(42)
FAM = {
    'italian': (['Italian_Game'], 'w'),
    'london': (['London_System', 'Queens_Pawn_Game_London_System'], 'w'),
    'ruy': (['Ruy_Lopez'], 'w'),
    'qg': (['Queens_Gambit_Declined', 'Queens_Gambit_Accepted', 'Slav_Defense', 'Queens_Gambit'], 'w'),
    'caro': (['Caro-Kann_Defense'], 'b'),
    'scandi': (['Scandinavian_Defense'], 'b'),
    'qgd-black': (['Queens_Gambit_Declined'], 'b'),
    'sicilian': (['Sicilian_Defense'], 'b'),
    'french': (['French_Defense'], 'b'),
    'kid': (['Kings_Indian_Defense'], 'b'),
}
GEN_PER_BUCKET = 160          # на каждые 100 пунктов рейтинга (400..2400)
OP_MATCH, OP_OTHER = 100, 30  # задач на дебют: за свою сторону / за соперника

def reservoir(store, key, item, k, seen):
    seen[key] = seen.get(key, 0) + 1
    lst = store.setdefault(key, [])
    if len(lst) < k: lst.append(item)
    else:
        j = random.randrange(seen[key])
        if j < k: lst[j] = item

gen, gseen, ops, oseen = {}, {}, {}, {}
tagcount = {}
with open(sys.argv[1], 'rb') as fh:
    reader = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(fh), encoding='utf-8')
    for r in csv.DictReader(reader):
        try:
            rating, rd, pop, plays = int(r['Rating']), int(r['RatingDeviation']), int(r['Popularity']), int(r['NbPlays'])
        except ValueError:
            continue
        tags = r['OpeningTags'].split()
        for t in tags: tagcount[t] = tagcount.get(t, 0) + 1
        if rd > 90 or pop < 85 or plays < 300: continue
        item = [r['PuzzleId'], r['FEN'], r['Moves'], rating, r['Themes']]
        # сторона решающего: противоположная ходящей в FEN (первый ход — соперника)
        solver = 'b' if r['FEN'].split()[1] == 'w' else 'w'
        if 400 <= rating < 2400 and plays >= 1000 and pop >= 90:
            reservoir(gen, rating // 100, item, GEN_PER_BUCKET, gseen)
        if tags and 900 <= rating <= 2000:
            for op, (fams, side) in FAM.items():
                if any(t in fams for t in tags):
                    if op == 'qg' and solver != 'w': continue
                    if op == 'qgd-black' and solver != 'b': continue
                    reservoir(ops, (op, solver == side), item + [op], OP_MATCH if solver == side else OP_OTHER, oseen)

out = {}
for b, lst in gen.items():
    for it in lst: out[it[0]] = it + ['']
for (op, match), lst in ops.items():
    for it in lst: out[it[0]] = it
json.dump(list(out.values()), open(sys.argv[2] if len(sys.argv) > 2 else 'tools/puzzles_lichess.json', 'w'))
print('total', len(out))
print({k: len(v) for k, v in ops.items()})
print(sorted([(t, c) for t, c in tagcount.items() if 'London' in t or 'Queens_Gambit' in t], key=lambda x: -x[1])[:12])
