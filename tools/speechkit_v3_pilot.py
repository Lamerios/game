"""Bounded listening pilot for SpeechKit v3. Never modifies public/audio."""
import base64
import html
import json
import os
import pathlib
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
import wave

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "speechkit-pilot"
URL = "https://tts.api.cloud.yandex.net/tts/v3/utteranceSynthesis"
# id, caption, (model, voice, role, speed), (model, voice, role, speed)
CASES = [
    ("rumb.intro.1", "Румб", ("livetts", "sofia", "casual", 1.05), ("general", "masha", "friendly", 1.0)),
    ("kettle.galley.hello", "Пыхтелкин", ("livetts", "vasily", "support", 0.95), ("general", "alexander", "good", 0.95)),
    ("raccoon.race.rules", "Болтик", ("livetts", "denis", "casual", 1.0), ("general", "anton", "good", 1.0)),
    ("blot.intro.6", "Клякса", ("livetts", "sergey", "support", 0.95), ("general", "kirill", "good", 0.95)),
    ("walrus.arrive.2b", "Пломбир", ("livetts", "vasily", "support", 0.9), ("general", "alexander", "neutral", 0.9)),
    ("general.arrive.6", "Ладья", ("livetts", "denis", "formal", 0.95), ("general", "kirill", "strict", 0.95)),
    ("strelka.find.7b", "Стрелка", ("livetts", "vera", "casual", 1.0), ("general", "julia", "neutral", 1.0)),
    ("beard.letter", "Борода", ("livetts", "sergey", "support", 0.9), ("general", "anton", "neutral", 0.9)),
    ("magpie.crew.tom2.blue", "Сорока", ("livetts", "sofia", "casual", 1.15), ("general", "dasha", "good", 1.1)),
    ("hold.load", "Задание: число внутри предложения", ("livetts", "irina", "narrator", 0.95), ("general", "marina", "friendly", 0.95)),
]
def make_request(text, profile):
    model, voice, role, speed = profile
    return {"model": model, "text": text, "hints": [{"voice": voice}, {"role": role}, {"speed": speed}],
            "loudnessNormalizationType": "LUFS", "outputAudioSpec": {"containerAudio": {"containerAudioType": "WAV"}}}

def synthesize(key, text, profile, destination):
    request = urllib.request.Request(URL, data=json.dumps(make_request(text, profile), ensure_ascii=False).encode(),
                                     headers={"Authorization": "Api-Key " + key, "Content-Type": "application/json"}, method="POST")
    chunks = []
    with urllib.request.urlopen(request, timeout=60) as response:
        for line in response:
            if not line.strip():
                continue
            item = json.loads(line)
            if item.get("error"):
                raise ValueError("API returned a stream error")
            data = ((item.get("result") or {}).get("audioChunk") or {}).get("data")
            if data:
                chunks.append(base64.b64decode(data, validate=True))
    audio = b"".join(chunks)
    if not audio.startswith(b"RIFF") or audio[8:12] != b"WAVE":
        raise ValueError("No valid WAV returned")
    destination.write_bytes(audio)
    # ffprobe checks real decoded duration, including streamed WAV headers.
    subprocess.run(["ffmpeg", "-v", "error", "-i", str(destination), "-f", "null", "-"], check=True, capture_output=True)

def old_audio(phrase_id, dest):
    src = ROOT / "public" / "audio"
    if phrase_id == "hold.load":
        files = [src / (i + ".mp3") for i in ["hold.load.0", "num.nom.7", "hold.load.1"]]
        # Mirror the existing player's explicit 60 ms gap between fragments.
        args = ["ffmpeg", "-v", "error", "-y"]
        for f in files:
            args += ["-i", str(f)]
        filters = "[0:a]apad=pad_dur=0.06[a];[1:a]apad=pad_dur=0.06[b];[a][b][2:a]concat=n=3:v=0:a=1[out]"
        subprocess.run(args + ["-filter_complex", filters, "-map", "[out]", str(dest)], check=True, capture_output=True)
    else:
        shutil.copyfile(src / (phrase_id + ".mp3"), dest)

def esc(value):
    return html.escape(str(value), quote=True)

def render(rows):
    cards = []
    for row in rows:
        options = []
        for option in row["options"]:
            player = f'<audio controls preload="none" src="{esc(option["file"])}"></audio>' if option.get("file") else f'<p class="missing">{esc(option["error"])}</p>'
            options.append(f'<div class="option"><strong>{esc(option["label"])}</strong>{player}</div>')
        cards.append(f'<section><h2>{esc(row["name"])}</h2><p>{esc(row["text"])}</p>{"".join(options)}</section>')
    page = '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Голосовые пробы</title><style>body{font:16px system-ui;background:#f5f2eb;color:#17354a;max-width:850px;margin:auto;padding:24px}section{background:#fff;border:1px solid #dccdb8;border-radius:16px;padding:20px;margin:16px 0}h2{margin-top:0}.option{margin:14px 0;display:grid;gap:6px}audio{width:100%}.missing{color:#9b2226}p{line-height:1.5}</style><h1>Голосовые пробы</h1><p>Сравните произношение, естественность и характер. Для каждой фразы выберите лучший вариант. Это отдельная демонстрация, игра не изменена.</p>' + ''.join(cards) + '<script>document.addEventListener("play",e=>{if(e.target.tagName==="AUDIO")document.querySelectorAll("audio").forEach(a=>{if(a!==e.target)a.pause()})},true)</script></html>'
    (OUT / "index.html").write_text(page, encoding="utf-8")
    (OUT / "manifest.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")

def main():
    phrases = json.loads((ROOT / "content" / "phrases.json").read_text(encoding="utf-8"))
    planned = []
    for phrase_id, name, *profiles in CASES:
        source = phrases["phrases"][phrase_id].replace("{name}", phrases["child"]["say"]).replace("{n}", "семь")
        assert "{" not in source, phrase_id
        planned.append((phrase_id, name, source, profiles))
    if "--dry-run" in sys.argv:
        print(f"{len(planned)} phrases; {sum(len(p[3]) for p in planned)} requests maximum")
        for phrase_id, _, text, profiles in planned:
            print(phrase_id, [make_request(text, p) for p in profiles])
        return
    key = os.environ.get("YANDEX_SPEECHKIT_API_KEY")
    if not key:
        raise SystemExit("YANDEX_SPEECHKIT_API_KEY is missing")
    OUT.mkdir(exist_ok=True)
    rows = []
    successes = 0
    halted = False
    for index, (phrase_id, name, source, profiles) in enumerate(planned, 1):
        row = {"id": phrase_id, "name": name, "text": source.replace("+", ""), "options": []}
        old = f"{index:02d}-old.mp3"
        try:
            old_audio(phrase_id, OUT / old)
            row["options"].append({"label": "Старая озвучка", "file": old})
        except Exception:
            row["options"].append({"label": "Старая озвучка", "error": "Не удалось получить исходный звук"})
        for profile in profiles:
            model, voice, role, speed = profile
            label = f"{model} · {voice} · {role} · {speed}"
            file = f"{index:02d}-{model}.wav"
            option = {"label": label}
            if halted:
                option["error"] = "Пропущено после ошибки авторизации или квоты"
            else:
                try:
                    if not (OUT / file).exists():
                        synthesize(key, source, profile, OUT / file)
                    else:
                        subprocess.run(["ffmpeg", "-v", "error", "-i", str(OUT / file), "-f", "null", "-"], check=True, capture_output=True)
                    option["file"] = file
                    successes += 1
                except urllib.error.HTTPError as err:
                    option["error"] = f"HTTP {err.code}"
                    if err.code in (401, 403, 429):
                        halted = True
                except Exception as err:
                    option["error"] = type(err).__name__
            print(phrase_id, label, option.get("error", "OK"), flush=True)
            row["options"].append(option)
        rows.append(row)
        render(rows)
    print(f"Generated {successes}/20")
    if successes != 20:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
