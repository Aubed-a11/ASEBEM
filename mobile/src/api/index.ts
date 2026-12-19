import { config } from '../config';
import type { Api } from './contract';
import { MockApi } from './mock';
import { createHttpApi } from './httpRoutes';

export const api: Api = config.apiMode === 'http' ? createHttpApi(config.apiUrl, config.wsUrl) : new MockApi();
export const isDemo = config.apiMode !== 'http';

export * from './contract';
