import { expect, test } from '@playwright/test';

function createSilentWavBase64(durationMs = 120, sampleRate = 24000): string {
  const numSamples = Math.floor((sampleRate * durationMs) / 1000);
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);

  return buffer.toString('base64');
}

test.describe('Fluxos E2E - Hello World PWA v0.6.0 (pt-BR)', () => {
  test('carrega a página inicial em pt-BR, mostra Hello World e a área de IA', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: 'Hello World' })).toBeVisible();
    await expect(page.getByText(/Bem-vindo ao Hello World/i)).toBeVisible();
    await expect(page.getByText('Conectado à internet')).toBeVisible();

    const aiSection = page.getByRole('region', { name: 'Conversa com IA' });
    await expect(aiSection).toBeVisible();
    await expect(page.getByLabel('Escreva sua mensagem')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enviar mensagem' })).toBeVisible();
  });

  test('salva preferências e histórico na memória local e permite limpar tudo', async ({ page }) => {
    await page.route('**/api/chat', async (route) => {
      const requestBody = route.request().postDataJSON() as {
        message?: string;
        preferences?: { userName?: string; tone?: string };
      };
      const name = requestBody?.preferences?.userName || 'visitante';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          reply: `Olá ${name}! Recebi sua mensagem: "${requestBody?.message ?? ''}".`,
          audioPending: false,
        }),
      });
    });

    await page.goto('/');

    // Abrir preferências e salvar nome e tom
    await page.getByRole('button', { name: 'Preferências' }).click();
    const nameInput = page.getByLabel('Como você prefere ser chamado?');
    await nameInput.fill('Mariana');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await page.getByRole('button', { name: 'Direto' }).click();

    await expect(page.getByText('Lembrando Mariana')).toBeVisible();

    // Enviar uma mensagem para o assistente
    const composer = page.getByLabel('Escreva sua mensagem');
    await composer.fill('Como você está hoje?');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();

    await expect(page.getByText('Como você está hoje?', { exact: true })).toBeVisible();
    await expect(page.getByText(/Olá Mariana! Recebi sua mensagem/)).toBeVisible();
    await expect(page.getByText('2 mensagens salvas')).toBeVisible();

    // Recarregar e confirmar persistência em IndexedDB
    await page.reload();

    await expect(page.getByText(/(Bom dia|Boa tarde|Boa noite), Mariana/)).toBeVisible();
    await expect(page.getByText('Lembrando Mariana')).toBeVisible();
    await expect(page.getByText('Como você está hoje?', { exact: true })).toBeVisible();
    await expect(page.getByText(/Olá Mariana! Recebi sua mensagem/)).toBeVisible();
    await expect(page.getByText('2 mensagens salvas')).toBeVisible();

    // Limpar memória com confirmação inline
    await page.getByRole('button', { name: 'Limpar memória' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Confirmar limpeza de memória' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Apagar tudo' }).click();

    await expect(page.getByText('Memória local limpa com sucesso.')).toBeVisible();
    await expect(page.getByText('Nenhuma mensagem salva')).toBeVisible();
    await expect(page.getByText('Lembrando Mariana')).toHaveCount(0);

    // Recarregar novamente e confirmar que permanece limpo
    await page.reload();
    await expect(page.getByText('Nenhuma mensagem salva')).toBeVisible();
    await expect(page.getByText('Como você está hoje?', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Lembrando Mariana')).toHaveCount(0);
  });

  test('mostra "Gerando voz…" durante /api/tts e exibe player estilo WhatsApp com velocidade e transcrição recolhível', async ({
    page,
  }) => {
    const sampleWavBase64 = createSilentWavBase64(1200, 24000);

    await page.route('**/api/chat', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          reply: 'Olá! Essa resposta tem voz brasileira.',
          audioPending: true,
        }),
      });
    });

    await page.route('**/api/tts', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 450));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          audioBase64: sampleWavBase64,
          audioMimeType: 'audio/wav',
          model: 'gemini-3.8-flash-lite-tts',
        }),
      });
    });

    await page.goto('/');

    const composer = page.getByLabel('Escreva sua mensagem');
    await composer.fill('Fale comigo');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();

    // Enquanto o TTS está gerando em segundo plano, exibe a animação "Gerando voz…"
    await expect(page.getByText('Gerando voz…')).toBeVisible();

    // Quando o áudio chega, o indicador some e o player aparece como elemento principal
    await expect(page.getByText('Gerando voz…')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Reproduzir áudio da resposta|Pausar áudio da resposta/i })
    ).toBeVisible();
    await expect(page.getByRole('slider', { name: 'Progresso do áudio' })).toBeVisible();

    // Botão de velocidade alterna 1x → 1.5x → 2x → 1x
    const speedButton = page.getByRole('button', { name: /Velocidade de reprodução:/i });
    await expect(speedButton).toHaveText('1x');
    await speedButton.click();
    await expect(speedButton).toHaveText('1.5x');
    await speedButton.click();
    await expect(speedButton).toHaveText('2x');
    await speedButton.click();
    await expect(speedButton).toHaveText('1x');

    // Transcrição fica recolhida por padrão e pode ser expandida/recolhida
    const replyText = page.getByText('Olá! Essa resposta tem voz brasileira.', { exact: true });
    await expect(replyText).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver texto' }).click();
    await expect(replyText).toBeVisible();
    await page.getByRole('button', { name: 'Ocultar texto' }).click();
    await expect(replyText).toHaveCount(0);

    // Confirmar que o áudio persiste após recarregar no player com texto recolhido
    await page.reload();
    await expect(
      page.getByRole('button', { name: /Reproduzir áudio da resposta/i })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver texto' })).toBeVisible();
    await expect(replyText).toHaveCount(0);
  });

  test('falha em /api/tts oculta indicador e mantém resposta de texto funcionando normalmente', async ({
    page,
  }) => {
    await page.route('**/api/chat', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          reply: 'Resposta salva normalmente mesmo sem áudio.',
          audioPending: true,
        }),
      });
    });

    await page.route('**/api/tts', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 250));
      await route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'TTS indisponível' }),
      });
    });

    await page.goto('/');

    const composer = page.getByLabel('Escreva sua mensagem');
    await composer.fill('Teste sem áudio');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();

    await expect(page.getByText('Resposta salva normalmente mesmo sem áudio.')).toBeVisible();
    await expect(page.getByText('Gerando voz…')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Reproduzir áudio da resposta|Pausar áudio da resposta/i })
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ver texto' })).toHaveCount(0);
  });

  test('modal de instalação suporta navegação por teclado com focus trap, Escape e retorno de foco', async ({
    page,
  }) => {
    await page.goto('/');

    const trigger = page.getByRole('button', { name: /Como instalar este aplicativo|Instalar no iPhone ou iPad|Instalar aplicativo/i });
    await trigger.focus();
    await trigger.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Foco inicial entra dentro do diálogo
    const focusInsideAfterOpen = await dialog.evaluate((el) => el.contains(document.activeElement));
    expect(focusInsideAfterOpen).toBe(true);

    // Tab circula apenas dentro do modal (não escapa para a página)
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Tab');
      const stillInside = await dialog.evaluate((el) => el.contains(document.activeElement));
      expect(stillInside, `Tab ${i + 1} deve permanecer dentro do modal`).toBe(true);
    }

    // Shift+Tab também circula apenas dentro do modal
    await page.keyboard.press('Shift+Tab');
    const stillInsideShift = await dialog.evaluate((el) => el.contains(document.activeElement));
    expect(stillInsideShift).toBe(true);

    // Escape fecha e devolve o foco ao botão que abriu o modal
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
});
