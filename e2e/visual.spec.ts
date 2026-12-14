import { test, expect, Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { createHash } from 'crypto';
import { join } from 'path';
import { ANCHOS, PAGINAS } from './paginas';

/**
 * Los mazos de Archidekt cambian cada día y mueven la altura de la portada: se sirven desde copias fijas
 * guardadas en e2e/fijos. Con GRABAR=1 se vuelven a guardar las respuestas reales.
 */
const FIJOS = join(__dirname, 'fijos');
async function archidektFijo(page: Page): Promise<void> {
  await page.route('**/collector/publico/archidekt/**', async route => {
    const url = new URL(route.request().url());
    const f = join(FIJOS, createHash('sha1').update(url.pathname + url.search).digest('hex').slice(0, 16) + '.json');
    if (process.env.GRABAR) {
      const r = await route.fetch();
      if (r.ok()) { mkdirSync(FIJOS, { recursive: true }); writeFileSync(f, await r.text()); }
      return route.fulfill({ response: r });
    }
    if (existsSync(f)) { return route.fulfill({ status: 200, contentType: 'application/json', body: readFileSync(f, 'utf8') }); }
    return route.continue();
  });
}

// Las imágenes y textos que vienen de fuera (Scryfall, Archidekt) cambian solos: se tapan.
for (const ancho of ANCHOS) {
  for (const p of PAGINAS) {
    test(`${p.nombre} a ${ancho}px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 900 });
      await archidektFijo(page);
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
