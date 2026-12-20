# Aurora One · 3D product page

A full product page for a fictional pair of headphones: modelled and rendered in Blender, then built with plain HTML, CSS and JavaScript.

> Concept project: the brand, product, prices and specifications are fictional. Nothing is for sale.

![Preview](docs/preview.jpg)

## What is in it

- **3D model written in Python** (`tools/render.py`): geometry, materials, studio lighting and camera moves, rendered with Cycles.
- **Scroll-controlled exploded view** that takes the headphones apart layer by layer.
- **360° turntable** with drag, touch, keyboard and slider control.
- **Noise-cancelling demo** built on the Web Audio API: synthesised cabin, train and café noise, three listening modes and a live spectrum of room versus ear.
- **Four finishes** that recolour the product and the page.
- **Bag and demo checkout** with quantities, an add-on, saved state and an order confirmation. No payment data is collected.
- Responsive layout, keyboard support and reduced-motion handling. No framework and no build step.

## Run it

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

To regenerate the images you need Blender and `cwebp`:

```bash
sh tools/build-assets.sh
```
