import { describe, it, expect, vi, afterEach } from 'vitest';

describe('http', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.resetModules();
    });

    it('uses VITE_API_URL as the base URL', async () => {
        vi.stubEnv('VITE_API_URL', 'https://api.example.test');
        const { httpRequest, API_URL } = await vi.importActual<typeof import('./http')>('./http');
        expect(API_URL).toBe('https://api.example.test');
        expect(httpRequest.defaults.baseURL).toBe('https://api.example.test');
    });

    it('falls back to the local API server', async () => {
        vi.stubEnv('VITE_API_URL', '');
        const { API_URL } = await vi.importActual<typeof import('./http')>('./http');
        expect(API_URL).toBe('http://localhost:3500');
    });
});
