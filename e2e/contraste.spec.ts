import { test, expect } from '@playwright/test';
import { Page } from '@playwright/test';
import { ANCHOS, PAGINAS, PAGINAS_CON_SESION } from './paginas';

/**
 * Todo texto visible tiene que leerse: contraste de al menos 4,5:1 (3:1 si es grande)
 * contra el fondo sólido más cercano o, si no lo hay, contra el fondo de la página.
 * Quedan fuera los controles desactivados (WCAG no los exige) y el texto con degradado.
 */
async function entrar(page: Page): Promise<void> {
  const r = await page.request.post('/collector/usuarios/login', { data: { username: process.env.E2E_USUARIO, password: process.env.E2E_CLAVE } });
  expect(r.ok(), 'No se ha podido entrar con E2E_USUARIO y E2E_CLAVE').toBeTruthy();
}

const conSesion = PAGINAS_CON_SESION.map(p => ({ ...p, sesion: true }));
for (const p of [...PAGINAS.map(x => ({ ...x, sesion: false })), ...conSesion]) {
  test(`contraste de ${p.nombre}`, async ({ page }) => {
    test.skip(p.sesion && !process.env.E2E_USUARIO, 'Sin E2E_USUARIO: se salta lo que pide sesión');
    if (p.sesion) { await entrar(page); }
    await page.setViewportSize({ width: ANCHOS[1], height: 900 });
    await page.goto(p.ruta);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(800);
    const malos = await page.evaluate(() => {
      // Cualquier color CSS (oklab, color-mix…) a [r, g, b, a] pintándolo en un lienzo de 1×1
      const lienzo = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const rgb = (c: string): number[] => {
        lienzo.clearRect(0, 0, 1, 1); lienzo.fillStyle = '#000'; lienzo.fillStyle = c; lienzo.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = lienzo.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255];
      };
      const lum = ([r, g, b]: number[]) => {
        const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      // Fondo sólido del antepasado que de verdad queda debajo del texto (no vale uno que solo lo contiene en el DOM)
      const fondoDe = (el: Element | null): number[] => {
        const r = el!.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        for (let e = el; e; e = e.parentElement) {
          const c = rgb(getComputedStyle(e).backgroundColor);
          const caja = e.getBoundingClientRect();
          const debajo = x >= caja.left && x <= caja.right && y >= caja.top && y <= caja.bottom;
          if (debajo && (c[3] ?? 1) >= 0.6) { return c; }
        }
        return [24, 20, 44];
      };
      const fuera: string[] = [];
      const recorrer = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = recorrer.nextNode(); n; n = recorrer.nextNode()) {
        const texto = n.textContent?.trim();
        const el = n.parentElement;
        if (!texto || !el || el.closest('.solo-lector, [aria-hidden=true], svg, option, datalist, :disabled')) { continue; }
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        if (!r.width || !r.height || s.visibility === 'hidden' || +s.opacity === 0) { continue; }
        let op = 1; for (let e: Element | null = el; e; e = e.parentElement) { op *= +getComputedStyle(e).opacity; }
        if (op < 0.2) { continue; }
        const c = rgb(s.color), f = fondoDe(el);
        // Texto con degradado (color transparente y background-clip: text): no se puede medir así
        if ((c[3] ?? 1) === 0 && s.backgroundClip === 'text') { continue; }
        const a = (c[3] ?? 1) * op;
        const mezcla = c.slice(0, 3).map((v, i) => v * a + f[i] * (1 - a));
        const [l1, l2] = [lum(mezcla), lum(f)].sort((x, y) => y - x);
        const ratio = (l1 + 0.05) / (l2 + 0.05);
        const grande = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700);
        if (ratio < (grande ? 3 : 4.5)) { fuera.push(`${ratio.toFixed(2)} «${texto.slice(0, 40)}» (${el.className || el.tagName}${op < 1 ? `, opacidad ${op.toFixed(2)}` : ''})`); }
      }
      return fuera;
    });
    expect(malos, malos.join('\n')).toEqual([]);
  });
}
