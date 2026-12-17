import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Запускаем корневой компонент с настройками роутинга и HTTP.
bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
