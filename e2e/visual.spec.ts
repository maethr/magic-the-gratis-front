import { test, expect } from '@playwright/test';
import { ANCHOS, PAGINAS } from './paginas';

// Las imágenes y textos que vienen de fuera (Scryfall, Archidekt) cambian solos: se tapan.
for (const ancho of ANCHOS) {
  for (const p of PAGINAS) {
    test(`${p.nombre} a ${ancho}px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 900 });
      await page.goto(p.ruta);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(800);
      await expect(page).toHaveScreenshot(`${p.nombre}-${ancho}.png`, {
        fullPage: true,
        mask: [page.locator('img, .riel, .atril, .rejilla-mazos, .ediciones__lista, .franja')],
      });
    });
  }
}
