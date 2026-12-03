import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/**/*.test.ts'],
        // Keep test output readable: the container logs expected errors on failure paths.
        onConsoleLog: () => false,
        coverage: {
            provider: 'v8',
            include: ['server.ts', 'sqlite.ts'],
            reporter: ['text', 'html', 'lcov', 'json-summary'],
        },
    },
});
