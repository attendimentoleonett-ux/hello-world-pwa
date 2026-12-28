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

test.describe('Regressão - PWA, v0.6.0, acessibilidade, observabilidade e responsividade', () => {
  test('exibe a versão v0.6.0 visível no rodapé e textos em pt-BR', async ({ page }) => {
    await page.goto('/');
    const footer = page.locator('footer');
    await expect(footer).toBeVisible();
    await expect(footer).toContainText('v0.6.0');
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
    expect(health.version).toBe('0.6.0');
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
    expect(obs.version).toBe('0.6.0');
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
    expect(manifest.start_url).toBe('.'); // relativo: funciona na raiz (Vercel/Render) e em subpath (GitHub Pages)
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
      await expect(page.locator('footer')).toContainText('v0.6.0');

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

  test('skip link "Ir para a conversa" está presente e visível ao receber foco', async ({ page }) => {
    await page.goto('/');
    const skipLink = page.getByRole('link', { name: 'Ir para a conversa' });
    await expect(skipLink).toHaveAttribute('href', '#assistente');

    await skipLink.focus();
    await expect(skipLink).toBeVisible();
    const box = await skipLink.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  test('alvos de toque principais possuem pelo menos 44px de altura', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/api/chat', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          reply: 'Resposta curta para testar o player.',
          audioPending: true,
        }),
      });
    });

    const buffer = Buffer.alloc(44 + 4800);
    buffer.write('RIFF', 0, 'ascii');
    buffer.writeUInt32LE(36 + 4800, 4);
    buffer.write('WAVE', 8, 'ascii');
    buffer.write('fmt ', 12, 'ascii');
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(1, 22);
    buffer.writeUInt32LE(24000, 24);
    buffer.writeUInt32LE(48000, 28);
    buffer.writeUInt16LE(2, 32);
    buffer.writeUInt16LE(16, 34);
    buffer.write('data', 36, 'ascii');
    buffer.writeUInt32LE(4800, 40);

    await page.route('**/api/tts', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: buffer.toString('base64'),
          audioMimeType: 'audio/wav',
          model: 'gemini-3.8-flash-lite-tts',
        }),
      });
    });

    await page.goto('/');

    const expectMinHeight44 = async (locator: ReturnType<typeof page.locator>, label: string) => {
      const box = await locator.boundingBox();
      expect(box, `${label} deve ter boundingBox`).not.toBeNull();
      expect(box!.height, `${label} deve ter altura >= 44px`).toBeGreaterThanOrEqual(44);
    };

    await expectMinHeight44(page.locator('header a[href="/"]'), 'Logo do header');
    await expectMinHeight44(page.locator('header button').first(), 'Botão Instalar do header');
    await expectMinHeight44(page.getByRole('button', { name: 'Preferências' }), 'Preferências');
    await expectMinHeight44(page.getByRole('button', { name: 'Limpar memória' }), 'Limpar memória');

    await page.getByRole('button', { name: 'Preferências' }).click();
    await expectMinHeight44(page.getByRole('button', { name: 'Amigável' }), 'Tom Amigável');
    await expectMinHeight44(page.getByRole('button', { name: 'Direto' }), 'Tom Direto');
    await expectMinHeight44(page.getByRole('button', { name: 'Criativo' }), 'Tom Criativo');
    await page.getByRole('button', { name: 'Preferências' }).click();

    await expectMinHeight44(
      page.getByRole('button', { name: 'O que é uma PWA em poucas palavras?' }),
      'Sugestão de mensagem'
    );

    // Verificar também os controles do player de voz em 390px sem overflow
    await page.getByLabel('Escreva sua mensagem').fill('Oi');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();

    const playBtn = page.getByRole('button', { name: /Reproduzir áudio da resposta|Pausar áudio da resposta/i });
    await expect(playBtn).toBeVisible();
    const playBox = await playBtn.boundingBox();
    expect(playBox!.width).toBeGreaterThanOrEqual(44);
    expect(playBox!.height).toBeGreaterThanOrEqual(44);

    await expectMinHeight44(
      page.getByRole('button', { name: /Velocidade de reprodução:/i }),
      'Velocidade de reprodução'
    );
    await expectMinHeight44(page.getByRole('button', { name: 'Ver texto' }), 'Ver texto');

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });
});
