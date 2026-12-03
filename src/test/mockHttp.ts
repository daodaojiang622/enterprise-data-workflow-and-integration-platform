import { vi } from 'vitest';

/** Mocked axios instance; tests import it after vi.mock('../http', () => import('./mockHttp')). */
export const httpRequest = {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
};

export const API_URL = 'http://test.local';
