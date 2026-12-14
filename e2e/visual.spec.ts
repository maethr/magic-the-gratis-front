import { test, expect } from '@playwright/test';
import { ANCHOS, PAGINAS } from './paginas';

// Las imágenes y textos que vienen de fuera (Scryfall, Archidekt) cambian solos: se tapan.
for (const ancho of ANCHOS) {
  for (const p of PAGINAS) {
    test(`${p.nombre} a ${ancho}px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 900 });
      await page.goto(p.ruta);
      await page.waitForLoadState('networkidle');
      if (p.ruta === '/') {
        // Las secciones se cargan al acercarse: se baja poco a poco hasta el final para que aparezcan
        for (let y = 0; y < 12; y++) { await page.mouse.wheel(0, 900); await page.waitForTimeout(250); }
        await page.waitForLoadState('networkidle');
        // Secciones que llegan de Archidekt y Scryfall: se esperan para que la altura no varíe
        for (const s of ['.semana', '#t-comandantes', '#t-populares', '#t-novedades']) {
          await page.locator(s).first().waitFor({ timeout: 15000 }).catch(() => { });
        }
      }
      await page.waitForTimeout(800);
      await expect(page).toHaveScreenshot(`${p.nombre}-${ancho}.png`, {
        fullPage: true,
        mask: [page.locator('img, .tira, .riel, .atril, .rejilla-mazos, .ediciones__lista, .franja, .semana')],
      });
    });
  }
}
