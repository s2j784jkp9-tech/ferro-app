"""Packs the AUSNUT 2023 spreadsheets into lib/food/ausnut2023.json. Only needed if the data is ever updated.

Download "All files" from https://www.foodstandards.gov.au/science-data/food-nutrient-databases/ausnut/data-files,
unzip it, then run: pip install openpyxl && python scripts/ausnut.py "path/to/AUSNUT 2023 - All Files"
"""
import json, os, re, sys
import openpyxl

folder = sys.argv[1]
# Milks, soft drinks, tea, coffee, juice and alcohol: the groups where a 250 ml glass is a sensible serve.
DRINKS = ('11', '191', '201', '29')


def sheet(name):
    book = openpyxl.load_workbook(os.path.join(folder, f'AUSNUT 2023 - {name}.xlsx'), read_only=True, data_only=True)
    rows = list(book.worksheets[1].iter_rows(values_only=True))
    head = next(i for i, r in enumerate(rows) if r[0] == 'Survey ID')
    return rows[head], [r for r in rows[head + 1:] if str(r[0]).isdigit()]


tidy = lambda s: re.sub(r'\s+', ' ', str(s)).strip()
short = lambda n: '%.4g' % n if n < 10000 else str(round(n))

head, foods = sheet('Food nutrient profiles')
nutrients = [re.fullmatch(r'(.*) \((\w+)\)', tidy(h)).groups() for h in head[4:]]
serves, density = {}, {}
for r in sheet('Food measures')[1]:
    key, words, grams, ml = r[1], [tidy(x) for x in r[5:9] if x], r[9], r[10]
    if words[0] == 'density':
        density.setdefault(key, grams)
        continue
    label = ', '.join(words)
    if ml and ml > 1 and words[0] not in ('cup', 'tablespoon', 'teaspoon'):
        label += f' {short(ml)} ml'
    label = f'{short(ml)} ml' if words[0] == 'millilitres' else '1 ' + label
    if grams and label not in [s[0] for s in serves.setdefault(key, [])]:
        serves[key].append((label, round(grams, 1)))

out = []
for r in foods:
    key, name = r[1], tidy(r[3])
    if not serves.get(key) and str(r[0]).startswith(DRINKS) and density.get(key):
        serves[key] = [('250 ml', round(density[key] * 250, 1))]
    row = [key, name, ','.join(short(v) for v in r[4:]), ';'.join(f'{g:g}={s.replace(";", ",")}' for s, g in serves.get(key, []))]
    assert not any('\t' in c or '\n' in c for c in row)
    out.append('\t'.join(row))
assert len({r[1] for r in foods}) == len(foods) and len(nutrients) == 58

path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'lib', 'food', 'ausnut2023.json')
json.dump({'nutrients': nutrients, 'foods': '\n'.join(out)}, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'foods,', sum(map(len, serves.values())), 'serves,', os.path.getsize(path), 'bytes')
