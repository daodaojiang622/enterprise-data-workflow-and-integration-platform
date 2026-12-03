import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Home from './Home';
import { httpRequest } from '../http';
import { apiError, fakeApi, makeEvent, makeTask } from '../test/fixtures';

const http = vi.mocked(httpRequest) as unknown as Record<'get' | 'post' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

describe('Home', () => {
    const props = () => ({ navigateToLogin: vi.fn(), navigateToTask: vi.fn(), navigateToEvent: vi.fn() });

    beforeEach(() => {
        fakeApi(http, {
            'GET /events': [
                makeEvent({ hasGeneratedList: true }),
                makeEvent({ id: 'old', title: 'Last Year', date: '2000-01-01' }),
                makeEvent({ id: 'tbd', title: 'Date TBD', date: '' }),
            ],
            'GET /tasks': [
                makeTask(),
                makeTask({ id: 'done', name: 'Done task', isCompleted: true }),
                makeTask({ id: 'late', name: 'Overdue task', dueDate: '2000-01-01' }),
            ],
        });
    });

    it('shows upcoming events and open tasks only', async () => {
        render(<Home {...props()} />);
        expect(await screen.findByText('Spring Gala')).toBeInTheDocument();
        expect(screen.getByText('Date TBD')).toBeInTheDocument();
        expect(screen.queryByText('Last Year')).not.toBeInTheDocument();
        expect(screen.getByTitle('List generated')).toBeInTheDocument();

        expect(await screen.findByText('Spring Gala: Book venue')).toBeInTheDocument();
        expect(screen.queryByText(/Done task/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Overdue task/)).not.toBeInTheDocument();
    });

    it('navigates to an event or a task', async () => {
        const user = userEvent.setup();
        const p = props();
        render(<Home {...p} />);
        await user.click(await screen.findByRole('button', { name: 'Details for Spring Gala' }));
        expect(p.navigateToEvent).toHaveBeenCalledWith('e1');
        await user.click(await screen.findByRole('button', { name: 'Details for Book venue' }));
        expect(p.navigateToTask).toHaveBeenCalledWith('t1');
    });

    it('shows load errors', async () => {
        fakeApi(http, {
            'GET /events': () => { throw apiError('events down'); },
            'GET /tasks': () => { throw apiError('tasks down'); },
        });
        render(<Home {...props()} />);
        expect(await screen.findByText('Could not load events: events down')).toBeInTheDocument();
        expect(await screen.findByText('Could not load tasks: tasks down')).toBeInTheDocument();
    });
});
