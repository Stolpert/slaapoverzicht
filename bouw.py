"""Bouwt de slaapgrafiek (PNG) en de interactieve pagina (HTML) uit Google Health sleep-data.

Gebruik:  python3 bouw.py <map-met-json> [uitvoermap]
Leest alle *.json in de map: ruwe antwoorden van google_health_list_data_points (data_type sleep)
of een compacte lijst nachten (zie compact_naar_ruw), en schrijft slaapgrafiek.png en
slaap-<datum>.html.
"""
import glob, json, os, sys
from datetime import datetime, timedelta

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

HIER = os.path.dirname(os.path.abspath(__file__))
LANES = [("Wakker", "AWAKE", "#F472B6"), ("Onrustig", "RESTLESS", "#FBBF24"),
         ("REM", "REM", "#BAE6FD"), ("Licht", "LIGHT", "#93C5FD"), ("Diep", "DEEP", "#9F7AEA")]


def compact_naar_ruw(n):
    """Zet een compacte nacht om naar de structuur van de Google Health API.

    Compact formaat (zo schrijft de ochtendrun het weg):
    {"start": "2026-11-27T23:05:00Z", "end": "2026-11-28T07:08:00Z", "offset": 3600,
     "asleep": 468, "awake": 15,
     "stages": [["AWAKE", "2026-11-27T23:05:00Z", "2026-11-27T23:13:00Z"], ...],
     "short": [["2026-11-27T23:53:00Z", "2026-11-27T23:56:00Z"], ...]}
    """
    off = f"{int(n.get('offset', 3600))}s"
    return {"sleep": {
        "interval": {"startTime": n["start"], "endTime": n["end"], "startUtcOffset": off, "endUtcOffset": off},
        "stages": [{"type": s[0], "startTime": s[1], "endTime": s[2]} for s in n.get("stages", [])],
        "shortAwakenings": [{"startTime": s[0], "endTime": s[1]} for s in n.get("short", [])],
        "summary": {"minutesAsleep": str(n.get("asleep", "")), "minutesAwake": str(n.get("awake", ""))},
        "metadata": {"mainSleep": True},
    }}


def lees_json(f):
    tekst = open(f, encoding="utf-8").read().strip()
    if tekst.startswith("```"):
        tekst = tekst.strip("`").split("\n", 1)[-1]
    begin = min([i for i in (tekst.find("{"), tekst.find("[")) if i >= 0] or [0])
    return json.loads(tekst[begin:])


def laad(map_in):
    pts = []
    bestanden = sorted(glob.glob(os.path.join(map_in, "*.json")))
    for f in bestanden:
        try:
            d = lees_json(f)
        except Exception as e:
            print(f"OVERGESLAGEN {os.path.basename(f)}: geen geldige JSON ({e})")
            continue
        if isinstance(d, dict) and "nachten" in d:
            d = d["nachten"]
        if isinstance(d, dict):
            d = d.get("data", d)
            pts += d.get("dataPoints", [])
        elif isinstance(d, list):
            for x in d:
                compact = isinstance(x, dict) and isinstance((x.get("stages") or [None])[0], list)
                pts.append(compact_naar_ruw(x) if compact else x)
    gezien, uniek = set(), []
    for p in pts:
        s = p.get("sleep", p)
        k = s.get("interval", {}).get("startTime")
        if k and k not in gezien and s.get("stages"):
            gezien.add(k)
            uniek.append(p)
    uniek.sort(key=lambda p: p.get("sleep", p)["interval"]["startTime"], reverse=True)
    return uniek


def tijd(x, off):
    return datetime.fromisoformat(x.replace("Z", "+00:00")) + timedelta(seconds=int(str(off).rstrip("s") or 0))


def fmt(n):
    n = int(round(n))
    return f"{n} min" if n < 60 else f"{n // 60} u {n % 60} m"


def grafiek(p, uit):
    s = p.get("sleep", p)
    off = s["interval"].get("startUtcOffset", "0s")
    t0, t1 = tijd(s["interval"]["startTime"], off), tijd(s["interval"]["endTime"], off)
    T = (t1 - t0).total_seconds() / 60
    mn = lambda x: (tijd(x, off) - t0).total_seconds() / 60
    segs = [(g["type"], mn(g["startTime"]), mn(g["endTime"])) for g in s.get("stages", [])]
    rest = [("RESTLESS", mn(g["startTime"]), mn(g["endTime"])) for g in s.get("shortAwakenings", [])]
    tot = {k: sum(e - b for a, b, e in segs + rest if a == k) for _, k, _ in LANES}

    BG, CARD, TRACK, TXT, MUT = "#1F2023", "#141416", "#2A2B2F", "#ECECEC", "#A0A0A5"
    fig = plt.figure(figsize=(5.4, 5.6), dpi=200, facecolor=BG)
    ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, 100); ax.set_ylim(0, 104); ax.axis("off")
    ax.add_patch(FancyBboxPatch((2, 2), 96, 100, boxstyle="round,pad=0,rounding_size=5", fc=CARD, ec="none"))
    L, R = 8, 92
    X = lambda v: L + v / T * (R - L)
    ytop, step, h = 88, 15.5, 4.2
    yc = {}
    for i, (n, k, c) in enumerate(LANES):
        y = ytop - i * step
        yc[k] = y
        ax.text(L, y + 4.2, f"{n} • {fmt(tot[k])}", color=TXT, fontsize=10.5, va="bottom")
        ax.add_patch(FancyBboxPatch((L, y - h / 2), R - L, h, boxstyle=f"round,pad=0,rounding_size={h/2}", fc=TRACK, ec="none"))
    prev = None
    for a, b, e in segs:
        if prev in yc and a in yc:
            ax.plot([X(b)] * 2, [yc[prev], yc[a]], color="#6B6E78", lw=0.6, alpha=0.7, zorder=1)
        prev = a
    col = {k: c for _, k, c in LANES}
    for a, b, e in segs + rest:
        if a not in yc:
            continue
        w = max(X(e) - X(b), 0.35)
        ax.add_patch(FancyBboxPatch((X(b), yc[a] - h / 2), w, h,
                     boxstyle=f"round,pad=0,rounding_size={min(1.0, w / 2)}", fc=col[a], ec="none", zorder=3))
    mid = t0 + (t1 - t0) / 2
    yb = yc["DEEP"] - 8
    ax.text(L, yb, t0.strftime("%H:%M"), color=TXT, fontsize=10, va="top")
    ax.text(50, yb, mid.strftime("%H:%M"), color=TXT, fontsize=10, va="top", ha="center")
    ax.text(R, yb, t1.strftime("%H:%M"), color=TXT, fontsize=10, va="top", ha="right")
    ax.text(L, yb - 4.5, "Naar bed", color=MUT, fontsize=9, va="top")
    ax.text(R, yb - 4.5, "Opgestaan", color=MUT, fontsize=9, va="top", ha="right")
    fig.savefig(uit, facecolor=BG)
    plt.close(fig)
    return t1, {k: round(v) for k, v in tot.items()}


def main():
    map_in = sys.argv[1] if len(sys.argv) > 1 else "."
    map_uit = sys.argv[2] if len(sys.argv) > 2 else map_in
    pts = laad(map_in)
    if not pts:
        print("GEEN_DATA")
        sys.exit(1)
    os.makedirs(map_uit, exist_ok=True)
    png = os.path.join(map_uit, "slaapgrafiek.png")
    eind, tot = grafiek(pts[0], png)
    data = json.dumps({"dataPoints": pts[:7]}).replace("</", "<\\/")
    html = open(os.path.join(HIER, "template.html")).read().replace("__SLAAPDATA__", data)
    pagina = os.path.join(map_uit, f"slaap-{eind:%Y-%m-%d}.html")
    open(pagina, "w").write(html)
    print("PNG", os.path.abspath(png))
    print("HTML", os.path.abspath(pagina))
    print("NACHTEN", len(pts), "TOTALEN", tot)


if __name__ == "__main__":
    main()
