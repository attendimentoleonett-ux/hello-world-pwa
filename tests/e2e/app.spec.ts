import { expect, test } from '@playwright/test';

function createSilentWavBase64(durationMs = 120, sampleRate = 24000): string {
  const numSamples = Math.floor((sampleRate * durationMs) / 1000);
  const dataSize = numSamples * 2; // 16-bit mono
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);

  return buffer.toString('base64');
}

test.describe('Fluxos E2E - Hello World PWA com IA e Áudio TTS', () => {
  test('carrega a página inicial, mostra Hello World e a área de IA', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: 'Hello World' })).toBeVisible();
    await expect(page.getByText(/Bem-vindo ao Hello World/i)).toBeVisible();

    const aiSection = page.getByRole('region', { name: 'Conversa com IA' });
    await expect(aiSection).toBeVisible();
    await expect(page.getByLabel('Escreva a sua mensagem')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enviar mensagem' })).toBeVisible();
  });

  test('guarda preferências e histórico na memória local e permite limpar tudo', async ({ page }) => {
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
          reply: `Olá ${name}! Recebi a tua mensagem: "${requestBody?.message ?? ''}".`,
        }),
      });
    });

    await page.goto('/');

    // Abrir preferências e guardar o nome e o tom
    await page.getByRole('button', { name: 'Preferências' }).click();
    const nameInput = page.getByLabel('Como prefere ser chamado?');
    await nameInput.fill('Mariana');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await page.getByRole('button', { name: 'Direto' }).click();

    await expect(page.getByText('A lembrar Mariana')).toBeVisible();

    // Enviar uma mensagem para o assistente (endpoint simulado sem áudio)
    const composer = page.getByLabel('Escreva a sua mensagem');
    await composer.fill('Como estás hoje?');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();

    await expect(page.getByText('Como estás hoje?', { exact: true })).toBeVisible();
    await expect(page.getByText(/Olá Mariana! Recebi a tua mensagem/)).toBeVisible();
    await expect(page.getByText('2 mensagens guardadas')).toBeVisible();

    // Recarregar a página e confirmar que nome e histórico persistem
    await page.reload();

    await expect(page.getByText(/(Bom dia|Boa tarde|Boa noite), Mariana/)).toBeVisible();
    await expect(page.getByText('A lembrar Mariana')).toBeVisible();
    await expect(page.getByText('Como estás hoje?', { exact: true })).toBeVisible();
    await expect(page.getByText(/Olá Mariana! Recebi a tua mensagem/)).toBeVisible();
    await expect(page.getByText('2 mensagens guardadas')).toBeVisible();

    // Limpar memória com confirmação inline
    await page.getByRole('button', { name: 'Limpar memória' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Confirmar limpeza de memória' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Apagar tudo' }).click();

    await expect(page.getByText('Memória local limpa com sucesso.')).toBeVisible();
    await expect(page.getByText('Sem mensagens guardadas')).toBeVisible();
    await expect(page.getByText('A lembrar Mariana')).toHaveCount(0);

    // Recarregar novamente e confirmar que permanece limpo
    await page.reload();
    await expect(page.getByText('Sem mensagens guardadas')).toBeVisible();
    await expect(page.getByText('Como estás hoje?', { exact: true })).toHaveCount(0);
    await expect(page.getByText('A lembrar Mariana')).toHaveCount(0);
  });

  test('resposta com áudio WAV válido mostra botão de reproduzir e persiste', async ({ page }) => {
    const sampleWavBase64 = createSilentWavBase64(100, 24000);

    await page.route('**/api/chat', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          reply: 'Olá! Esta resposta inclui áudio em português.',
          audioBase64: sampleWavBase64,
          audioMimeType: 'audio/wav',
        }),
      });
    });

    await page.goto('/');

    const composer = page.getByLabel('Escreva a sua mensagem');
    await composer.fill('Fala comigo');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();

    await expect(page.getByText('Olá! Esta resposta inclui áudio em português.')).toBeVisible();

    const replayBtn = page.getByRole('button', { name: /áudio da resposta/i });
    await expect(replayBtn).toBeVisible();

    // Confirmar que o áudio também persiste após recarregar a página
    await page.reload();
    await expect(page.getByText('Olá! Esta resposta inclui áudio em português.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Reproduzir áudio da resposta/i })).toBeVisible();
  });

  test('resposta sem áudio continua a funcionar sem erros nem botão de áudio', async ({ page }) => {
    await page.route('**/api/chat', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          reply: 'Resposta apenas em texto, sem áudio disponível.',
        }),
      });
    });

    await page.goto('/');

    const composer = page.getByLabel('Escreva a sua mensagem');
    await composer.fill('Responde só em texto');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();

    await expect(page.getByText('Resposta apenas em texto, sem áudio disponível.')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /áudio da resposta/i })).toHaveCount(0);
  });
});
