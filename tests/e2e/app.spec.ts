import { expect, test } from '@playwright/test';

test.describe('Fluxos E2E - Hello World PWA com IA', () => {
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

    // Enviar uma mensagem para o assistente (endpoint simulado no teste)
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
});
