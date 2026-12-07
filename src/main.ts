import { bootstrapApplication } from '@angular/platform-browser';
import * as Sentry from '@sentry/angular';
import { appConfig } from './app/app.config';
import { App } from './app/app';

Sentry.init({
  dsn: 'https://e783161cd6fbadabd7358f79b94a0434@o4512559754313728.ingest.us.sentry.io/4512559772467200',
  integrations: [
    Sentry.browserTracingIntegration(),
  ],
  tracesSampleRate: 1.0,
  environment: 'production',
});

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));