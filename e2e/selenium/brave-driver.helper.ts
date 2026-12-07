import { existsSync } from 'node:fs';
import { Builder, WebDriver } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome';

function resolveBraveBinary(): string {
  const candidates = [
    process.env['BRAVE_PATH'],
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    'C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    `${process.env['LOCALAPPDATA'] ?? ''}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`
  ].filter((p): p is string => Boolean(p));

  const found = candidates.find((p) => existsSync(p));
  if (!found) {
    throw new Error(
      'No se encontró brave.exe. Define la variable de entorno BRAVE_PATH con la ruta completa a brave.exe.'
    );
  }
  return found;
}

export async function createBraveDriver(headless = false): Promise<WebDriver> {
  const bravePath = resolveBraveBinary();
  const options = new chrome.Options();

  if (typeof options.setChromeBinaryPath === 'function') {
    options.setChromeBinaryPath(bravePath);
  } else {
    options.set('binary', bravePath);
  }

  if (headless) {
    options.addArguments('--headless=new');
  }

  options.addArguments(
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--window-size=1366,900'
  );

  return new Builder()
    .forBrowser('chrome')
    .setChromeOptions(options)
    .build();
}