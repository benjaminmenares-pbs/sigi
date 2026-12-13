"""Dibuja el logo de Sigi y los iconos de la app.

La marca son cinco barras de progreso apiladas: tres completas y dos cortas, una pegada
a la izquierda y otra a la derecha, que insinuan el recorrido de una S. Es la misma forma
que la app repite en cada categoria del mes.

No se edita como imagen: se cambian las constantes de aqui y se vuelve a correr.
Necesita Pillow, que no viene en el Python del sistema:

    python3 -m venv /tmp/sigi-venv && /tmp/sigi-venv/bin/pip install Pillow
    /tmp/sigi-venv/bin/python scripts/generar-iconos.py
"""

from PIL import Image, ImageDraw

NARANJO = (217, 72, 15, 255)  # --naranjo del sistema de diseno
BLANCO = (255, 255, 255, 255)
SS = 4  # se dibuja 4x y se reduce: de ahi sale el antialias

# Todo sobre una grilla de 100: (x, y, ancho) de cada barra.
GROSOR = 9
RADIO_CUADRADO = 22
BARRAS = [
    (18, 18, 64),  # completa
    (18, 32, 22),  # corta, a la izquierda
    (18, 46, 64),  # completa
    (60, 60, 22),  # corta, a la derecha
    (18, 74, 64),  # completa
]


def dibujar(lado: int) -> Image.Image:
    n = lado * SS
    k = n / 100
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, n - 1, n - 1], radius=RADIO_CUADRADO * k, fill=NARANJO)
    for x, y, ancho in BARRAS:
        d.rounded_rectangle(
            [x * k, y * k, (x + ancho) * k, (y + GROSOR) * k],
            radius=(GROSOR / 2) * k,
            fill=BLANCO,
        )
    return img.resize((lado, lado), Image.LANCZOS)


if __name__ == "__main__":
    dibujar(2000).save("logo-sigi.png")
    for nombre, lado in [
        ("favicon.png", 64),
        ("apple-touch-icon.png", 180),
        ("pwa-192.png", 192),
        ("pwa-512.png", 512),
    ]:
        dibujar(lado).save(f"public/{nombre}")
    print("logo-sigi.png y los cuatro iconos de public/ regenerados")
