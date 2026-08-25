import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { DroppedFileWorkItemDataSource } from './core/data/dropped-file-work-item-data-source';
import { WORK_ITEM_DATA_SOURCE } from './core/data/work-item-data-source';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes),
    { provide: WORK_ITEM_DATA_SOURCE, useExisting: DroppedFileWorkItemDataSource },
  ],
};
