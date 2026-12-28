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
  lang?: string;
  icons?: ManifestIcon[];
}

test.describe('Regressão - PWA, v0.5.0, observabilidade e responsividade', () => {
  test('exibe a versão v0.5.0 visível no rodapé e textos em pt-BR', async ({ page }) => {
    await page.goto('/');
    const footer = page.locator('footer');
    await expect(footer).toBeVisible();
    await expect(footer).toContainText('v0.5.0');
    await expect(page.getByText('Conectado à internet')).toBeVisible();
    await expect(page.getByText(/tela inicial/i).first()).toBeVisible();
  });

  test('endpoints /api/health, /api/observability e /api/client-error respondem corretamente', async ({
    request,
  }) => {
    const healthRes = await request.get('/api/health');
    expect(healthRes.status()).toBe(200);
    const health = (await healthRes.json()) as {
      ok?: boolean;
      version?: string;
      startedAt?: string;
    };
    expect(health.ok).toBe(true);
    expect(health.version).toBe('0.5.0');
    expect(health.startedAt).toBeTruthy();

    const errRes = await request.post('/api/client-error', {
      data: { message: 'Erro simulado de regressão', context: 'playwright_test' },
    });
    expect(errRes.status()).toBe(200);

    const obsRes = await request.get('/api/observability');
    expect(obsRes.status()).toBe(200);
    const obs = (await obsRes.json()) as {
      version?: string;
      counters?: Record<string, number>;
      recentEvents?: Array<{ event?: string }>;
    };
    expect(obs.version).toBe('0.5.0');
    expect((obs.counters?.client_error ?? 0)).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(obs.recentEvents)).toBe(true);
  });

  test('manifesto PWA está presente, válido em pt-BR e os ícones respondem 200', async ({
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
    expect(manifest.lang).toBe('pt-BR');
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

  test('registra o service worker com sucesso', async ({ page }) => {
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
      await expect(page.locator('footer')).toContainText('v0.5.0');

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
