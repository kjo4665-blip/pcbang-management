#!/usr/bin/env python3
"""A 화면(data-skin="d")의 색 규칙을 읽어 토스 파랑 색으로 바꾼 css/lookc.css 를 만듭니다.
C = A 배치 + 이 색 파일. A 의 색을 바꿨으면 저장소 맨 위에서 다시 실행하세요: python3 tools/make_lookc.py"""
import re, pathlib

SOURCES = ["css/style.css", "css/lookd.css", "css/settleone.css"]
KEY = 'body[data-skin="d"]'
COLOR_PROP = re.compile(r"^(--[\w-]+|color|background(-color|-image)?|border(-(top|right|bottom|left))?(-color)?|outline(-color)?|box-shadow|text-shadow|fill|stroke|accent-color|caret-color)$")

# 색 → (글자용, 바탕·테두리용)
MAP = {
    "#3A3A3A": ("#191F28", "#3182F6"), "#2B2B2B": ("#191F28", "#1B64DA"), "#333": ("#191F28", "#3182F6"), "#222": ("#191F28", "#1B64DA"),
    "#FCCE2B": ("#FFFFFF", "#E8F3FF"), "#FFD84A": ("#FFFFFF", "#DCEBFF"), "#F7C21A": ("#FFFFFF", "#EEF4FD"), "#FFE48A": ("#FFFFFF", "#E4EFFF"),
    "#EBC84A": ("#1B64DA", "#90C2FF"), "#FCE08A": ("#1B64DA", "#C9E2FF"),
    "#FFF6D6": ("#E8F3FF", "#E8F3FF"), "#FFF8DB": ("#E8F3FF", "#E8F3FF"), "#FFF3C4": ("#E8F3FF", "#E8F3FF"), "#FFF3C9": ("#E8F3FF", "#E8F3FF"),
    "#FFF1C2": ("#E8F3FF", "#E8F3FF"), "#FFF1B8": ("#E8F3FF", "#E8F3FF"), "#F8F5E9": ("#F2F4F6", "#F2F6FC"),
    "#F1E3A3": ("#1B64DA", "#C9E2FF"), "#F0E7BE": ("#1B64DA", "#D6E8FF"), "#E8E1C2": ("#8B95A1", "#D9E4F5"),
    "#5B4A00": ("#1B64DA", "#1B64DA"), "#7A5C00": ("#1B64DA", "#1B64DA"), "#8A6A00": ("#1B64DA", "#1B64DA"), "#5A4300": ("#1B64DA", "#1B64DA"),
    "#4A3C00": ("#1B64DA", "#1B64DA"), "#7A6A3A": ("#4E5968", "#4E5968"), "#4F3A22": ("#191F28", "#1B64DA"), "#7A6B58": ("#6B7684", "#6B7684"),
    "#C8BDB0": ("#B0B8C1", "#D5DEEA"), "#F1E9E0": ("#E5E8EB", "#EAF1FB"),
}

def recolor(prop, value):
    fg = prop in ("color", "fill", "stroke", "caret-color") or re.search(r"--.*(on|text|ink|title|sub|mut)\b", prop) is not None
    if prop == "--skin-sub":
        fg = False
    def hex_sub(m):
        pair = MAP.get(m.group(0).upper())
        return pair[0 if fg else 1] if pair else m.group(0)
    value = re.sub(r"#[0-9a-fA-F]{3,8}\b", hex_sub, value)
    return re.sub(r"rgba\(\s*(?:120\s*,\s*80|60\s*,\s*40)\s*,\s*0\s*,\s*([\d.]+)\s*\)", lambda m: f"rgba(25,70,150,{float(m[1]) * .6:.3f})", value)

def split_top(text, sep):
    """괄호·따옴표 안의 구분자는 건너뛰고 나눕니다."""
    out, depth, quote, last = [], 0, "", 0
    for i, c in enumerate(text):
        if quote:
            if c == quote: quote = ""
        elif c in "\"'": quote = c
        elif c == "(": depth += 1
        elif c == ")": depth -= 1
        elif c == sep and depth == 0:
            out.append(text[last:i]); last = i + 1
    out.append(text[last:])
    return out

def blocks(css):
    i = 0
    while True:
        j = css.find("{", i)
        if j < 0: return
        head, depth, k = css[i:j].strip(), 1, j + 1
        while depth and k < len(css):
            depth += {"{": 1, "}": -1}.get(css[k], 0); k += 1
        yield head.split(";")[-1].strip() if head.startswith("@import") else head, css[j + 1:k - 1]
        i = k

def convert(css):
    out = []
    for head, body in blocks(css):
        if head.startswith("@media") or head.startswith("@supports"):
            inner = convert(body)
            if inner and "print" not in head: out.append(head + " {\n" + inner + "\n}")
            continue
        if head.startswith("@"): continue
        sels = [s.strip().replace(KEY, KEY + '[data-tone="c"]') for s in split_top(head, ",") if KEY in s]
        if not sels: continue
        decls = []
        for d in split_top(body, ";"):
            prop, _, value = d.partition(":")
            prop = prop.strip()
            if value and COLOR_PROP.match(prop) and "data:image" not in value:
                decls.append(f"{prop}: {recolor(prop, value.strip())}")
        if decls: out.append(", ".join(sels) + " { " + "; ".join(decls) + "; }")
    return "\n".join(out)

parts = ["/* 자동 생성 파일 (tools/make_lookc.py). 색은 스크립트에서 고치세요. */"]
for src in SOURCES:
    css = re.sub(r"/\*.*?\*/", "", pathlib.Path(src).read_text(encoding="utf-8"), flags=re.S)
    parts.append(f"/* ← {src} */\n" + convert(css))
parts.append(pathlib.Path("tools/lookc_extra.css").read_text(encoding="utf-8"))
pathlib.Path("css/lookc.css").write_text("\n".join(parts), encoding="utf-8")
