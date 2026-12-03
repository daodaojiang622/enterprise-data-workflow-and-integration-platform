import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { httpRequest } from './http';
import { fakeApi, makeDonor, makeEvent, makeTask } from './test/fixtures';

const http = vi.mocked(httpRequest) as unknown as Record<'get' | 'post' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

describe('App navigation', () => {
    beforeEach(() => {
        sessionStorage.clear();
        fakeApi(http, {
            'GET /events': [makeEvent({ hasGeneratedList: true, listId: 'l1' })],
            'GET /tasks': [makeTask()],
            'GET /events/e1/list': [makeDonor()],
        });
    });

    async function logIn(user: ReturnType<typeof userEvent.setup>) {
        render(<App />);
        expect(screen.getByText('Please Log In to Continue')).toBeInTheDocument();
        await user.type(screen.getByRole('textbox', { name: /username/i }), 'pat');
        await user.click(screen.getByRole('button', { name: 'Submit' }));
    }

    it('logs in, moves between tabs and logs out', async () => {
        const user = userEvent.setup();
        await logIn(user);
        expect(sessionStorage.getItem('5500user')).toBe('pat');
        expect(await screen.findByRole('tab', { name: 'Home', selected: true })).toBeInTheDocument();

        await user.click(screen.getByRole('tab', { name: 'Events' }));
        expect(await screen.findByRole('heading', { name: 'Events' })).toBeInTheDocument();

        await user.click(screen.getByRole('tab', { name: 'Tasks' }));
        expect(await screen.findByRole('heading', { name: 'Tasks' })).toBeInTheDocument();

        await user.click(screen.getByRole('tab', { name: 'List Generator' }));
        expect(await screen.findByText('Choose an event to generate its invite list')).toBeInTheDocument();

        await user.click(screen.getByRole('tab', { name: 'My Profile' }));
        expect(screen.getByText('Welcome pat')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Logout' }));
        expect(screen.getByText('Please Log In to Continue')).toBeInTheDocument();
        expect(sessionStorage.getItem('5500user')).toBeNull();
    });

    it('opens event and task details from Home, then the event list', async () => {
        const user = userEvent.setup();
        await logIn(user);

        await user.click(await screen.findByRole('button', { name: 'Details for Book venue' }));
        expect(await screen.findByRole('heading', { name: 'Task Details' })).toBeInTheDocument();
        expect(await screen.findByText('Find a hall')).toBeInTheDocument();

        await user.click(screen.getByRole('tab', { name: 'Home' }));
        await user.click(await screen.findByRole('button', { name: 'Details for Spring Gala' }));
        expect(await screen.findByText('List generated')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'View List' }));
        expect(await screen.findByRole('heading', { name: 'Invite List for Spring Gala' })).toBeInTheDocument();
        expect(await screen.findByText('Ana Lee')).toBeInTheDocument();
    });

    it('restores the session from storage', async () => {
        sessionStorage.setItem('5500user', 'sam');
        render(<App />);
        expect(await screen.findByRole('tab', { name: 'Home' })).toBeInTheDocument();
    });
});
