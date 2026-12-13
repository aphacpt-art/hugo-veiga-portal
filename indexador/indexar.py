"""Lê os catálogos do portal e envia fotografias e texto de cada página para a pesquisa.

Corre no GitHub Actions (ver .github/workflows/indexar.yml). Pede ao portal a lista de
documentos por ler, descarrega cada um, recorta as fotografias dos produtos de cada página
e envia-as aos poucos para /api/indexador, que calcula as "impressões digitais" com a Google
e grava tudo no Supabase. Se a Google pedir para abrandar, pára e continua na próxima execução.
"""
import base64
import io
import os
import re
import sys
import tempfile
import time

import fitz  # PyMuPDF
import requests

PORTAL = os.environ.get("PORTAL_URL", "https://www.hugoveiga.pt").rstrip("/")
API = f"{PORTAL}/api/indexador"
LIMITE_MINUTOS = float(os.environ.get("LIMITE_MINUTOS", "320"))
INICIO = time.time()
LADO = 384          # tamanho máximo (px) das imagens enviadas
MAX_FOTOS_PAGINA = 12

_token = {"valor": None, "em": 0}


def token():
    if _token["valor"] and time.time() - _token["em"] < 240:
        return _token["valor"]
    url = os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"] + "&audience=hugo-veiga-portal"
    r = requests.get(url, headers={"Authorization": "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]}, timeout=30)
    r.raise_for_status()
    _token.update(valor=r.json()["value"], em=time.time())
    return _token["valor"]


class Abrandar(Exception):
    pass


def chamar(metodo, **kw):
    for tentativa in range(5):
        try:
            r = requests.request(metodo, API, headers={"Authorization": "Bearer " + token()}, timeout=120, **kw)
        except requests.RequestException as e:
            print("  rede:", e)
            time.sleep(10 * (tentativa + 1))
            continue
        if r.status_code == 429:
            if tentativa >= 2:
                raise Abrandar(r.text[:200])
            time.sleep(60 * (tentativa + 1))
            continue
        if r.status_code >= 500:
            print("  servidor:", r.status_code, r.text[:300])
            time.sleep(15 * (tentativa + 1))
            continue
        r.raise_for_status()
        return r.json()
    raise RuntimeError("O portal não respondeu depois de várias tentativas.")


def tempo_esgotado():
    return (time.time() - INICIO) / 60 > LIMITE_MINUTOS


def jpeg_b64(pix):
    if pix.alpha or pix.n > 3:
        pix = fitz.Pixmap(fitz.csRGB, pix) if pix.n - pix.alpha > 3 else pix
        if pix.alpha:
            pix = fitz.Pixmap(pix, 0)
    return base64.b64encode(pix.tobytes("jpeg", jpg_quality=80)).decode()


def render(page, clip=None):
    r = clip or page.rect
    zoom = min(4.0, LADO / max(r.width, r.height))
    return jpeg_b64(page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), clip=clip, alpha=False))


def fotos_da_pagina(page):
    area_pag = page.rect.width * page.rect.height
    rects = []
    for img in page.get_images(full=True):
        try:
            for r in page.get_image_rects(img[0]):
                r = r & page.rect
                if r.is_empty or r.width < 50 or r.height < 50:
                    continue
                a = r.width * r.height
                if a < 0.01 * area_pag or a > 0.85 * area_pag:
                    continue
                if any(abs(r.x0 - o.x0) < 3 and abs(r.y0 - o.y0) < 3 and abs(r.x1 - o.x1) < 3 for o in rects):
                    continue
                rects.append(r)
        except Exception:
            continue
    rects.sort(key=lambda r: -r.width * r.height)
    return rects[:MAX_FOTOS_PAGINA]


def ler_pdf(caminho, doc):
    pdf = fitz.open(caminho)
    total = pdf.page_count
    lote, ultima = [], doc["desde_pagina"]
    print(f"  {total} páginas, a começar na {ultima + 1}")
    for i in range(doc["desde_pagina"], total):
        page = pdf[i]
        n = i + 1
        texto = page.get_text("text") or ""
        itens = [{"tipo": "pagina", "pagina": n, "n": 0, "texto": texto, "imagem": render(page)}]
        fotos = fotos_da_pagina(page)
        for k, r in enumerate(fotos, 1):
            itens.append({"tipo": "foto", "pagina": n, "n": k, "imagem": render(page, r)})
        if not fotos and len(texto.strip()) >= 30:
            # página sem fotografias separadas (ex.: página "achatada"): a página inteira conta como foto
            itens.append({"tipo": "foto", "pagina": n, "n": 1, "imagem": itens[0]["imagem"]})
        lote += itens
        if len(lote) >= 12 or n == total:
            chamar("POST", json={"acao": "itens", "documento_id": doc["id"], "itens": lote, "ate_pagina": n})
            ultima, lote = n, []
            print(f"  página {n}/{total}")
            if tempo_esgotado():
                return False
    return True


def parece_referencia(v):
    return bool(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.\-/ ]{1,19}", v)) and any(c.isdigit() for c in v)


def ler_excel(caminho, doc):
    import openpyxl
    wb = openpyxl.load_workbook(caminho, read_only=True, data_only=True)
    linhas = []
    for ws in wb.worksheets:
        cab = None
        for row in ws.iter_rows(values_only=True):
            cel = ["" if v is None else str(v).strip() for v in row]
            cheias = [c for c in cel if c]
            if len(cheias) < 2:
                continue
            if cab is None and len(cheias) >= 3 and not any(any(ch.isdigit() for ch in c) for c in cheias[:3]):
                cab = cel
                continue
            partes = []
            for j, c in enumerate(cel):
                if c:
                    h = cab[j] if cab and j < len(cab) and cab[j] else ""
                    partes.append(f"{h}: {c}" if h else c)
            ref = next((c for c in cel if c and parece_referencia(c)), None)
            linhas.append({"tipo": "linha", "texto": " | ".join(partes), "referencia": ref})
    print(f"  {len(linhas)} linhas, a começar na {doc['desde_pagina'] + 1}")
    for i in range(doc["desde_pagina"], len(linhas), 24):
        lote = linhas[i:i + 24]
        chamar("POST", json={"acao": "itens", "documento_id": doc["id"], "itens": lote, "ate_pagina": i + len(lote)})
        if tempo_esgotado():
            return False
    return True


def descarregar(url, destino):
    with requests.get(url, stream=True, timeout=600) as r:
        r.raise_for_status()
        with open(destino, "wb") as f:
            for bloco in r.iter_content(1 << 20):
                f.write(bloco)


def main():
    lista = chamar("GET")
    if lista.get("aviso"):
        print(lista["aviso"])
    docs = lista.get("documentos", [])
    print(f"{len(docs)} documento(s) por ler")
    for doc in docs:
        if tempo_esgotado():
            break
        print(f"- {doc['titulo']} ({doc['formato']})")
        with tempfile.TemporaryDirectory() as tmp:
            ext = ".xlsx" if doc["formato"] == "excel" else ".pdf"
            caminho = os.path.join(tmp, "doc" + ext)
            try:
                descarregar(doc["url"], caminho)
                if doc["desde_pagina"] == 0:
                    chamar("POST", json={"acao": "inicio", "documento_id": doc["id"]})
                completo = ler_excel(caminho, doc) if doc["formato"] == "excel" else ler_pdf(caminho, doc)
                if completo:
                    chamar("POST", json={"acao": "fim", "documento_id": doc["id"]})
                    print("  concluído")
            except Abrandar as e:
                print("A Google pediu para abrandar; continua na próxima execução.", e)
                return
            except Exception as e:  # um documento com problemas não pára os outros
                print("  erro:", e)
                chamar("POST", json={"acao": "erro", "documento_id": doc["id"], "mensagem": str(e)})


if __name__ == "__main__":
    sys.exit(main())
