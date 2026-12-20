"""Checks the '+' stress marks of every Russian clip against a stress dictionary.

Run before voicing (the Voice-over workflow does it and stops if anything is wrong):
    curl -sSLo /tmp/acc.zip https://raw.githubusercontent.com/Koziev/NLP_Datasets/master/Stress/all_accents.zip
    unzip -o /tmp/acc.zip -d /tmp
    npx tsx tools/ru_clips.ts > /tmp/clips.json
    python3 tools/stress_check.py /tmp/all_accents.tsv /tmp/clips.json

A word whose stress differs from the dictionary fails the check, unless it is listed in
content/stress-ok.txt. The dictionary is wrong on homographs and forms like «пот+ом», «уж+е»,
«б+очка», so a person reviews each new mismatch by its sentence: a real error is fixed in
phrases.json (and added to WRONG in tests/stress.test.ts); a correct stress goes into stress-ok.txt.
"""
import collections
import json
import os
import re
import sys

VOWELS = 'аеёиоуыэюя'
HERE = os.path.dirname(os.path.abspath(__file__))


def load_dict(path):
    d = collections.defaultdict(set)
    with open(path, encoding='utf-8') as f:
        for line in f:
            p = line.rstrip('\n').split('\t')
            if len(p) < 2 or ' ' in p[0] or '-' in p[0]:
                continue
            i = p[1].find('^')
            if i >= 0:
                d[p[0].lower().replace('ё', 'е')].add(i)
    return d


def main(dict_path, clips_path):
    d = load_dict(dict_path)
    ok_path = os.path.join(HERE, '..', 'content', 'stress-ok.txt')
    ok = set()
    with open(ok_path, encoding='utf-8') as f:
        for line in f:
            w = line.split('#')[0].strip().lower()
            if w:
                ok.add(w)
    bad = collections.defaultdict(list)
    for cid, text in json.load(open(clips_path, encoding='utf-8')):
        for tok in re.findall(r'[А-Яа-яЁё+]+', text):
            t = tok.lower()
            plain = t.replace('+', '')
            if sum(c in VOWELS for c in plain) < 2:
                continue
            if 'ё' in plain:  # ё is always the stressed vowel: no '+' or '+' right before it
                if '+' in t and '+ё' not in t:
                    bad[(t, 'ударение на ё')].append(cid)
                continue
            key = plain.replace('ё', 'е')
            if '+' not in t:
                bad[(t, 'нет ударения')].append(cid)
                continue
            if t in ok or key not in d or t.find('+') in d[key]:
                continue
            want = '/'.join(key[:i] + '+' + key[i:] for i in sorted(d[key]))
            bad[(t, want)].append(cid)
    for (w, want), ids in sorted(bad.items()):
        print(f'{w}\tсловарь: {want}\t{", ".join(ids[:5])}')
    if bad:
        print(f'\n{len(bad)} words to review: fix phrases.json or add the word to content/stress-ok.txt.')
        sys.exit(1)
    print('All Russian stresses match the dictionary or the reviewed list.')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
