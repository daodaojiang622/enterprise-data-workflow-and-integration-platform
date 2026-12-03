import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { useStore } from '../store';

// No test talks to a real server: every module gets the mocked axios instance.
// Tests drive it through fakeApi() / http.<method>.mockImplementation().
vi.mock('../http', () => import('./mockHttp'));

const initialState = useStore.getState();

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    // Each test starts from an empty store
    useStore.setState(initialState, true);
});

// MUI picks the desktop date picker when the pointer is "fine"; jsdom has no matchMedia.
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
        matches: query.includes('pointer: fine'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    }),
});
