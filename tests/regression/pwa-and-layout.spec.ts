import { expect, test } from '@playwright/test';

interface ManifestIcon {
  src: string;
  sizes: string;
  type?: string;
  purpose?: string;
}

interface WebAppManifest {
  name?: string;
  short_name?: string;
  start_url?: string;
  display?: string;
  theme_color?: string;
  background_color?: string;
  icons?: ManifestIcon[];
}

test.describe('Regressão - PWA, versão e responsividade', () => {
  test('exibe a versão v0.4.1 visível no rodapé', async ({ page }) => {
    await page.goto('/');
    const footer = page.locator('footer');
    await expect(footer).toBeVisible();
    await expect(footer).toContainText('v0.4.1');
  });

  test('manifesto PWA está presente, válido e os ícones respondem com sucesso', async ({
    page,
    request,
  }) => {
    await page.goto('/');

    const manifestLink = page.locator('link[rel="manifest"]');
    await expect(manifestLink).toHaveCount(1);
    const manifestHref = await manifestLink.getAttribute('href');
    expect(manifestHref).toBeTruthy();

    const manifestResponse = await request.get(manifestHref!);
    expect(manifestResponse.status()).toBe(200);

    const manifest = (await manifestResponse.json()) as WebAppManifest;
    expect(manifest.name).toBe('Hello World');
    expect(manifest.short_name).toBe('Hello World');
    expect(manifest.start_url).toBe('.');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBeTruthy();
    expect(manifest.background_color).toBeTruthy();
    expect(Array.isArray(manifest.icons)).toBe(true);

    const sizes = (manifest.icons ?? []).map((icon) => icon.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');

    for (const icon of manifest.icons ?? []) {
      const iconRes = await request.get(icon.src);
      expect(iconRes.status(), `Ícone ${icon.src} deve responder 200`).toBe(200);
    }

    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      manifest.theme_color!
    );
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  });

  test('regista o service worker com sucesso', async ({ page }) => {
    await page.goto('/');

    const swState = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) {
        return { supported: false, count: 0, activeScript: '' };
      }
      const registration = await navigator.serviceWorker.ready;
      const registrations = await navigator.serviceWorker.getRegistrations();
      return {
        supported: true,
        count: registrations.length,
        activeScript: registration.active?.scriptURL ?? '',
      };
    });

    expect(swState.supported).toBe(true);
    expect(swState.count).toBeGreaterThan(0);
    expect(swState.activeScript).toContain('sw.js');
  });

  test('layout responsivo funciona em mobile e desktop sem overflow horizontal', async ({
    page,
  }) => {
    const viewports = [
      { name: 'mobile', width: 390, height: 844 },
      { name: 'desktop', width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');

      await expect(page.getByRole('heading', { level: 1, name: 'Hello World' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Conversa com IA' })).toBeVisible();
      await expect(page.locator('footer')).toContainText('v0.4.1');

      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));

      expect(
        metrics.scrollWidth,
        `Sem overflow horizontal em ${vp.name} (${vp.width}x${vp.height})`
      ).toBeLessThanOrEqual(metrics.innerWidth);
    }
  });
});
