"""Regenerate the desktop artwork with librsvg. No runtime SVG dependency."""
from pathlib import Path
import subprocess

share = Path(__file__).parent / "airootfs/usr/share"
native = share / "hemos/icons"
native.mkdir(exist_ok=True)
white = "#ffffff"
ink = "#162039"
paint = "url(#paint)"


def rect(x, y, w, h, r, color):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{color}"/>'


def dot(x, y, r, color):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}"/>'


def path(d, color):
    return f'<path d="{d}" fill="{color}"/>'


def line(d, color=white, width=3):
    return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>'


def icon(name, top, bottom, artwork):
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
    <defs><linearGradient id="paint" x2="0" y2="1">
    <stop stop-color="#{top}"/><stop offset="1" stop-color="#{bottom}"/>
    </linearGradient></defs>{artwork}</svg>"""
    for size in ([24] if name == "logo" else [18, 27, 40, 128]):
        target = (share / f"icons/hicolor/128x128/apps/hemos-{name}.png"
                  if size == 128 else native / f"{size}-{name}.png")
        source = svg
        if name == "pdf" and size == 18:
            source = svg[:svg.rindex("<path")] + line("M12 21H27M12 28H22") + "</svg>"
        subprocess.run(["rsvg-convert", "-w", str(size), "-o", target],
                       input=source.encode(), check=True)


tile = rect(2, 2, 36, 36, 10, paint)
panel = rect(1, 4, 38, 32, 7, paint)
icon("logo", "b3123d", "b3123d", '<g transform="translate(-1 -1) scale(.42)">'
     + '<path d="M10 5L37 33H63L90 5V95H66V76H34V95H10Z" fill="#b3123d" stroke="#b3123d" stroke-width="3" stroke-linejoin="round"/>'
     + path("M22 41L44 52Q43 63 34 62Q24 60 22 41ZM78 41L56 52Q57 63 66 62Q76 60 78 41Z", white) + "</g>")
icon("files", "ffdb73", "ff9f14",
     path("M1 32V9Q1 5 5 5H15L20 10H35Q39 10 39 14V32Z", "#ee8211")
     + rect(4, 12, 32, 14, 2, "#fff6d9") + rect(1, 15, 38, 21, 4, paint))
icon("editor", "ffffff", "bddbff",
     rect(4, 2, 28, 36, 5, paint) + line("M10 11h15M10 17h10M10 23h5", "#577395", 2)
     + path("M15 33L17 26L32 11L37 16L22 31Z", "#1764ee")
     + path("M32 11L35 8L40 13L37 16Z", "#fa5670"))
icon("images", "48bdff", "2359ca", panel + dot(28, 13, 4, "#ffe890")
     + path("M2 29L13 15L29 34H8Q3 34 2 29", "#cafff3")
     + path("M10 36L27 20L39 30Q38 36 32 36Z", "#21d7a2"))
icon("pdf", "ff6863", "db1640",
     path("M6 7Q6 2 11 2H24L34 12V33Q34 38 29 38H11Q6 38 6 33Z", paint)
     + path("M24 2V9Q24 12 27 12H34Z", "#ffc6bc")
     + line("M11 30V20H14Q18 25 14 25H11M19 30V20Q26 20 22 29L19 30M26 30V20H30M26 25H29", white, 2))
icon("calculator", "505573", "212439", rect(5, 1, 30, 38, 6, paint)
     + rect(9, 5, 22, 8, 2, "#cffdee") + rect(25, 17, 6, 18, 3, "#ffad43")
     + ''.join(dot(x, y, 2.2, white) for x in (12, 20) for y in (19, 26, 33)))
icon("terminal", "374664", "101527", rect(1, 3, 38, 34, 8, "#8395b3") + panel
     + line("M9 13L16 20L9 27M21 27H30", "#69ffbf", 3.5))
icon("setup", "a5b6cf", "556381", tile + line("M9 13H31M9 27H31", ink)
     + dot(15, 13, 5, white) + dot(25, 27, 5, white))
icon("browser", "42e7ff", "244def", dot(20, 20, 19, paint)
     + path("M31 9L24 24L9 31Z", white) + path("M31 9L16 16L9 31Z", "#ff405c") + dot(20, 20, 2, ink))
icon("hub", "bb86ff", "6231db", tile
     + path("M18 7Q19 20 31 21Q19 22 18 34Q17 22 6 21Q17 20 18 7", white)
     + line("M28 8V14M25 11H31", "#ffe2fc", 2))
icon("neovim", "89ed80", "11ac76", path("M4 10L13 3V37L4 30Z", "#4ea9ff")
     + path("M27 9L36 3V30L27 37Z", paint) + path("M4 10L13 3L36 30L27 37Z", "#45c595"))
icon("monitor", "203e51", "102431", panel + line("M5 21H12L17 11L23 29L28 19H35", "#50ffd4"))
icon("htop", "484563", "1b1834", panel + ''.join(
    rect(x, y, 5, 29-y, 2, c) for x, y, c in [(7, 19, "#74eec7"), (14, 10, "#67cfff"), (21, 15, "#b390ff"), (28, 12, "#ff8598")]))
icon("nano", "43d9d4", "057e98", tile + line("M11 29V11L29 29V11", white, 4))
icon("theme", "5f51be", "241e53", tile + path("M21 8A12 12 0 1 0 32 23A11 11 0 0 1 21 8", "#ffe28a")
     + line("M28 9V15M25 12H31", white, 2))
rune = line("M13 13L26 26L19 32V8L26 14L13 27")
icon("bluetooth", "58baff", "2254dd", tile + rune)
icon("bluetooth-adapter", "5381ca", "17357a", rect(11, 1, 18, 13, 2, "#c5dafa")
     + rect(14, 4, 4, 4, 0, ink) + rect(22, 4, 4, 4, 0, ink)
     + rect(6, 10, 28, 29, 7, paint) + '<g transform="translate(4 8) scale(.8)">' + rune + '</g>')
icon("video", "ff84b6", "9624da", dot(20, 20, 18, paint)
     + dot(20, 20, 13, "#481973") + path("M16 12L29 20L16 28Z", white))
