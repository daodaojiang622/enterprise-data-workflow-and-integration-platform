import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ListGenerator, { formatLastInvited, toCsv } from './ListGenerator';
import { httpRequest } from '../http';
import { apiError, fakeApi, makeDonor, makeEvent } from '../test/fixtures';
import { chooseOption } from '../test/ui';
import type { Event } from '../Types/types';

const http = vi.mocked(httpRequest) as unknown as Record<'get' | 'post' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

const donors = [
    makeDonor(),
    makeDonor({ donorId: 'd2', first_name: 'Ben', last_name: 'Wu', total_donations: 900, last_gift_request: 1714845304 }),
];

describe('formatLastInvited / toCsv', () => {
    it('formats a Unix timestamp, and N/A for none', () => {
        expect(formatLastInvited(0)).toBe('N/A');
        expect(formatLastInvited(null)).toBe('N/A');
        expect(formatLastInvited(1714845304)).toBe(new Date(1714845304 * 1000).toLocaleDateString());
    });

    it('builds a quoted CSV', () => {
        const csv = toCsv([makeDonor({ first_name: 'Ana "AJ"', city: 'North Vancouver, BC', total_donations: null })]);
        expect(csv.split('\n')).toEqual([
            '"Name","Region","Email","Phone","Last Invited","Donor"',
            '"Ana ""AJ"" Lee","North Vancouver, BC","Do Not Email","Mobile","N/A","0"',
        ]);
    });
});

describe('ListGenerator screen', () => {
    let events: Event[];

    beforeEach(() => {
        events = [
            makeEvent(),
            makeEvent({ id: 'e2', title: 'Fun Run', region: 'Victoria', hasGeneratedList: true, listId: 'l1' }),
        ];
        fakeApi(http, {
            'GET /events': () => events,
            'GET /events/e2/list': donors,
            'POST /lists/generate/e1': () => {
                events = [{ ...events[0], hasGeneratedList: true, listId: 'l9' }, events[1]];
                return { list: { listId: 'l9' }, eventId: 'e1', criteria: {}, count: 2, donors };
            },
            'GET /events/e1/list': () => donors,
        });
    });

    const table = () => screen.getByRole('table', { name: 'Invite list' });

    it('asks for an event when none is selected', async () => {
        render(<ListGenerator selectedEventId={null} />);
        expect(await screen.findByText('Choose an event to generate its invite list')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
    });

    it("shows an event's saved list", async () => {
        render(<ListGenerator selectedEventId="e2" />);
        expect(await screen.findByRole('heading', { name: 'Invite List for Fun Run' })).toBeInTheDocument();
        expect(await within(await screen.findByRole('table', { name: 'Invite list' })).findByText('Ana Lee')).toBeInTheDocument();
        expect(within(table()).getByText('Ben Wu')).toBeInTheDocument();
        expect(screen.getByText('2 contacts')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Regenerate' })).toBeEnabled();
        expect(http.get).toHaveBeenCalledWith('/events/e2/list');
    });

    it("generates a list from the event's region and the chosen filters", async () => {
        const user = userEvent.setup();
        render(<ListGenerator selectedEventId="e1" />);
        expect(await screen.findByRole('heading', { name: 'Invite List for Spring Gala' })).toBeInTheDocument();
        expect(screen.getByText('No list generated yet. Set the filters and press Generate.')).toBeInTheDocument();
        // Regions default to the event's region
        expect(screen.getByRole('combobox', { name: /regions/i })).toHaveTextContent('Vancouver');

        await chooseOption(user, /regions/i, 'Kelowna');
        await user.keyboard('{Escape}');
        await chooseOption(user, /cancer type/i, 'Skin Cancer');
        await user.click(screen.getByRole('button', { name: 'Generate' }));

        expect(http.post).toHaveBeenCalledWith('/lists/generate/e1', {
            regions: ['Vancouver', 'Kelowna'],
            cancerTypes: ['Skin Cancer'],
        });
        expect(await within(await screen.findByRole('table', { name: 'Invite list' })).findByText('Ben Wu')).toBeInTheDocument();
        expect(within(table()).getByText(new Date(1714845304 * 1000).toLocaleDateString())).toBeInTheDocument();
    });

    it('"All" clears the region filter', async () => {
        const user = userEvent.setup();
        render(<ListGenerator selectedEventId="e1" />);
        await screen.findByRole('heading', { name: 'Invite List for Spring Gala' });
        await chooseOption(user, /regions/i, 'All');
        await user.keyboard('{Escape}');
        await user.click(screen.getByRole('button', { name: 'Generate' }));
        expect(http.post).toHaveBeenCalledWith('/lists/generate/e1', { regions: [], cancerTypes: [] });
    });

    it('switches events from the dropdown', async () => {
        const user = userEvent.setup();
        render(<ListGenerator selectedEventId={null} />);
        await screen.findByText('Choose an event to generate its invite list');
        await chooseOption(user, /^event/i, 'Fun Run');
        expect(await within(await screen.findByRole('table', { name: 'Invite list' })).findByText('Ana Lee')).toBeInTheDocument();
    });

    it('shows an empty state when nothing matches', async () => {
        const user = userEvent.setup();
        fakeApi(http, {
            'GET /events': () => events,
            'POST /lists/generate/e1': { list: { listId: 'l9' }, eventId: 'e1', criteria: {}, count: 0, donors: [] },
        });
        render(<ListGenerator selectedEventId="e1" />);
        await user.click(await screen.findByRole('button', { name: 'Generate' }));
        expect(await screen.findByText('No contacts match these filters')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
    });

    it('shows an error when generation fails', async () => {
        const user = userEvent.setup();
        fakeApi(http, {
            'GET /events': () => events,
            'POST /lists/generate/e1': () => { throw apiError('Event e1 not found.', 404); },
        });
        render(<ListGenerator selectedEventId="e1" />);
        await user.click(await screen.findByRole('button', { name: 'Generate' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not generate the list: Event e1 not found.');
    });

    it('shows an error when the saved list fails to load', async () => {
        fakeApi(http, {
            'GET /events': () => events,
            'GET /events/e2/list': () => { throw new Error('Network Error'); },
        });
        render(<ListGenerator selectedEventId="e2" />);
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the list: Network Error');
    });

    it('exports the list as CSV', async () => {
        const user = userEvent.setup();
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
        render(<ListGenerator selectedEventId="e2" />);
        await within(await screen.findByRole('table', { name: 'Invite list' })).findByText('Ana Lee');

        await user.click(screen.getByRole('button', { name: 'Export' }));

        expect(click).toHaveBeenCalledTimes(1);
        const link = click.mock.contexts[0] as HTMLAnchorElement;
        expect(link.getAttribute('download')).toBe('Fun Run_list.csv');
        expect(decodeURIComponent(link.getAttribute('href')!)).toContain('"Ben Wu","Vancouver"');
        await waitFor(() => expect(document.querySelector('a[download]')).toBeNull());
    });
});
