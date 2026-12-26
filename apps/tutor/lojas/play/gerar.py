"""Gera o ícone (512x512) e a imagem de destaque (1024x500) do Google Play.
Uso, na raiz do repositório: python apps/tutor/lojas/play/gerar.py  (precisa de Pillow, numpy e Chrome)"""
import pathlib, subprocess, tempfile
import numpy as np
from PIL import Image

AQUI = pathlib.Path(__file__).resolve().parent
TUTOR = AQUI.parents[1]
RAIZ = AQUI.parents[3]
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"


def icone():
    # O Play arredonda os cantos: a arte precisa preencher o quadrado inteiro.
    # Fora do contorno do logo, cada linha repete a cor da borda.
    img = Image.open(TUTOR / "assets/logo-petlive-original.png").convert("RGB")
    w, h = img.size
    esq, topo, dir_, base = (round(v) for v in (52 / 1254 * w, 57 / 1254 * h, 1200 / 1254 * w, 1197 / 1254 * h))
    a = np.asarray(img)[topo + 3:base - 3, esq + 3:dir_ - 3].astype(np.float32)
    n, m = a.shape[:2]
    # Cantos do contorno, com folga para não pegar a borda clara.
    r, e = 0.31 * m, 3.0
    y, x = np.mgrid[0:n, 0:m].astype(np.float32)
    dx = np.maximum(r - np.minimum(x, m - 1 - x), 0)
    dy = np.maximum(r - np.minimum(y, n - 1 - y), 0)
    fora = (dx ** e + dy ** e) ** (1 / e) > r - 0.02 * m
    for i in range(n):
        dentro = np.flatnonzero(~fora[i])
        if len(dentro) == 0:
            continue
        a[i, :dentro[0]] = a[i, dentro[0]]
        a[i, dentro[-1] + 1:] = a[i, dentro[-1]]
    cheias = np.flatnonzero((~fora).any(axis=1))
    a[:cheias[0]] = a[cheias[0]]
    a[cheias[-1] + 1:] = a[cheias[-1]]
    lado = min(n, m)
    Image.fromarray(a.astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(AQUI / "icone-512.png", optimize=True)


def destaque():
    fontes = TUTOR / "node_modules/@expo-google-fonts/plus-jakarta-sans"
    u = lambda p: p.resolve().as_uri()
    html = f"""<!doctype html><meta charset=utf-8><style>
@font-face{{font-family:P;font-weight:800;src:url('{u(fontes / "800ExtraBold/PlusJakartaSans_800ExtraBold.ttf")}')}}
@font-face{{font-family:P;font-weight:600;src:url('{u(fontes / "600SemiBold/PlusJakartaSans_600SemiBold.ttf")}')}}
*{{box-sizing:border-box;margin:0}}
body{{width:1024px;height:500px;overflow:hidden;position:relative;background:#9AD6F8;font-family:P;color:#0E1726}}
svg{{position:absolute;inset:0}}
.t{{position:absolute;left:64px;top:0;height:500px;width:470px;display:flex;flex-direction:column;justify-content:center}}
h1{{font-weight:800;font-size:58px;line-height:1.06;letter-spacing:-.035em}}
p{{font-weight:600;font-size:24px;line-height:1.4;margin-top:22px;color:#14506F}}
.c{{position:absolute;border:8px solid #0E1726;border-radius:46px;overflow:hidden;background:#F2F4F7;box-shadow:0 24px 50px rgba(20,80,111,.28)}}
.c img{{display:block;width:100%}}
</style><body>
<svg viewBox="0 0 1024 500"><path fill="#C3E6FA" d="M0 372C150 318 270 352 420 404S760 432 1024 338V500H0Z"/><path fill="#E2F2FB" d="M0 446C170 400 320 436 500 466S830 470 1024 418V500H0Z"/></svg>
<div class=c style="width:372px;left:594px;top:-118px"><img src="{u(RAIZ / 'apps/web/public/telas-v2/Inicio.png')}"></div>
<div class=t><h1>A saúde do seu pet num lugar só</h1><p>Vacinas, remédios, lembretes<br>e clínicas por perto</p></div>
</body>"""
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        d = pathlib.Path(d)
        (d / "p.html").write_text(html, "utf-8")
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
                        f"--user-data-dir={d / 'perfil'}", "--force-device-scale-factor=2", "--window-size=1024,500",
                        f"--screenshot={d / 's.png'}", (d / "p.html").as_uri()], check=True, capture_output=True, timeout=50)
        # O Play não aceita transparência na imagem de destaque.
        Image.open(d / "s.png").convert("RGB").resize((1024, 500), Image.LANCZOS).save(AQUI / "destaque-1024x500.png", optimize=True)


if __name__ == "__main__":
    icone()
    destaque()
    for f in sorted(AQUI.glob("*.png")):
        i = Image.open(f)
        print(f.name, i.size, i.mode, f"{f.stat().st_size // 1024} KB")
