import assert from 'node:assert/strict';
import { By, Key, until, WebDriver } from 'selenium-webdriver';
import { createBraveDriver } from './brave-driver.helper';

const BASE_URL = process.env['BASE_URL'] ?? 'http://localhost:4200';
const LOGIN_URL = process.env['LOGIN_URL'] ?? `${BASE_URL}/login`;
const ENTRIES_URL = process.env['ENTRIES_URL'] ?? `${BASE_URL}/entries`;
const E2E_USER = process.env['E2E_USER'] ?? 'admin';
const E2E_PASS = process.env['E2E_PASS'] ?? '240105';
const TIMEOUT = 10000;
const STEP_DELAY_MS = Number(process.env['SLOW_MO_MS'] ?? 800);

function pause(ms = STEP_DELAY_MS): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function loginIfNeeded(driver: WebDriver): Promise<void> {
  await driver.get(LOGIN_URL);
  await pause();

  const userInputs = await driver.findElements(By.css('input[name="usuario"]'));
  if (userInputs.length === 0) {
    return;
  }

  const userInput = userInputs[0];
  const passInput = await driver.findElement(By.css('input[name="contrasena"]'));
  const submitBtn = await driver.findElement(By.css('button.login-btn'));

  await userInput.clear();
  await userInput.sendKeys(E2E_USER);
  await pause(400);

  await passInput.clear();
  await passInput.sendKeys(E2E_PASS);
  await pause(400);

  await submitBtn.click();
  await pause();

  await driver.wait(async () => {
    const currentUrl = await driver.getCurrentUrl();
    const errorEls = await driver.findElements(By.css('p.error-text'));
    if (errorEls.length > 0) {
      const msg = (await errorEls[0].getText()).trim();
      if (msg.length > 0) {
        throw new Error(`Error al iniciar sesión: ${msg}`);
      }
    }
    return !currentUrl.includes('/login');
  }, TIMEOUT);

  const currentUrl = await driver.getCurrentUrl();
  if (!currentUrl.includes('/entries')) {
    await driver.get(ENTRIES_URL);
    await pause();
  }
}

async function runSystemTests(): Promise<void> {
  let driver: WebDriver | undefined;

  try {
    driver = await createBraveDriver(false);

    // Paso previo: autenticación en la aplicación
    await loginIfNeeded(driver);

    // PS-01: Cargar vista de entradas, abrir y cerrar el modal "Nueva Entrada"
    await driver.wait(until.elementLocated(By.css('h1.page-title')), TIMEOUT);
    const titleText = await driver.findElement(By.css('h1.page-title')).getText();
    assert.equal(titleText.trim(), 'Lista de Entradas');
    await pause();

    const newBtn = await driver.wait(until.elementLocated(By.css('button.btn-new')), TIMEOUT);
    await newBtn.click();
    await pause();

    const modalDialog = await driver.wait(
      until.elementLocated(By.css('div[role="dialog"]')),
      TIMEOUT
    );
    assert.equal(await modalDialog.isDisplayed(), true);
    await pause();

    const cancelBtn = await driver.findElement(By.css('button.btn-cancel'));
    await cancelBtn.click();
    await driver.wait(until.stalenessOf(modalDialog), TIMEOUT);
    await pause();

    // PS-02: Validación en modal al intentar guardar sin datos completos
    await (await driver.findElement(By.css('button.btn-new'))).click();
    await driver.wait(until.elementLocated(By.css('div[role="dialog"]')), TIMEOUT);
    await pause();

    await (await driver.findElement(By.css('button.btn-save'))).click();
    await pause();

    const validationError = await driver.wait(
      until.elementLocated(By.css('p.modal-error')),
      TIMEOUT
    );
    assert.ok((await validationError.getText()).trim().length > 0);
    await pause();

    await (await driver.findElement(By.css('button.btn-cancel'))).click();
    await pause();

    // PS-03: Flujo de registro completo (requiere opciones disponibles en selects)
    await (await driver.findElement(By.css('button.btn-new'))).click();
    await driver.wait(until.elementLocated(By.css('#patientSelect')), TIMEOUT);
    await pause();

    const patientOptions = await driver.findElements(By.css('#patientSelect option'));
    const doctorOptions = await driver.findElements(By.css('#doctorSelect option'));
    const studyOptions = await driver.findElements(By.css('#studySelect option'));

    if (patientOptions.length > 1 && doctorOptions.length > 1 && studyOptions.length > 1) {
      await patientOptions[1].click();
      await pause(400);
      await doctorOptions[1].click();
      await pause(400);
      await studyOptions[1].click();
      await pause(400);

      await (await driver.findElement(By.css('button.btn-add-study'))).click();
      await pause();

      const deliveryInput = await driver.findElement(By.css('#deliveryDateInput'));
      await deliveryInput.sendKeys('2026-12-15T10:30');
      await pause();

      await (await driver.findElement(By.css('button.btn-save'))).click();
      await pause();

      const notice = await driver.wait(
        until.elementLocated(By.css('.cache-notice')),
        TIMEOUT
      );
      assert.ok((await notice.getText()).trim().length > 0);
      await pause();
    }

    // PS-04: Búsqueda / filtrado en la tabla de entradas
    const searchInput = await driver.wait(
      until.elementLocated(By.css('input.search-input')),
      TIMEOUT
    );
    await searchInput.clear();
    await searchInput.sendKeys('Química', Key.RETURN);
    await pause(1200);

    const rows = await driver.findElements(By.css('table.entries-table tbody tr'));
    assert.ok(rows.length >= 1);

    console.log('Pruebas de sistema en Brave completadas correctamente.');
  } finally {
    if (driver) {
      await driver.quit();
    }
  }
}

runSystemTests().catch((err) => {
  console.error('Falló la prueba de sistema:', err);
  process.exitCode = 1;
});