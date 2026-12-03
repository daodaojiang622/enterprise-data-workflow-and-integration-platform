import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Event from './Event';
import { httpRequest } from '../http';
import { apiError, fakeApi, makeEvent } from '../test/fixtures';
import { chooseOption, typeDate } from '../test/ui';
import type { Event as EventModel } from '../Types/types';

const http = vi.mocked(httpRequest) as unknown as Record<'get' | 'post' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

describe('Event screen', () => {
    let events: EventModel[];
    let navigate: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        events = [makeEvent(), makeEvent({ id: 'e2', title: 'Fun Run', region: 'Victoria', hasGeneratedList: true, listId: 'l1' })];
        navigate = vi.fn();
        fakeApi(http, {
            'GET /events': () => events,
            'GET /tasks': [],
        });
    });

    const eventList = () => screen.getByRole('list', { name: 'Events' });

    it('lists events and shows the details of the one clicked', async () => {
        const user = userEvent.setup();
        render(<Event navigateToListGenerator={navigate} />);

        expect(await within(eventList()).findByText('Spring Gala')).toBeInTheDocument();
        expect(within(eventList()).getByText('Fun Run')).toBeInTheDocument();
        expect(screen.getByText('Select an event to view details')).toBeInTheDocument();

        await user.click(within(eventList()).getByText('Fun Run'));
        expect(screen.getByText('List generated')).toBeInTheDocument();
        expect(screen.getByText('Victoria')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'View List' })).toBeInTheDocument();
    });

    it('opens on the event passed in', async () => {
        render(<Event selectedEventId="e1" navigateToListGenerator={navigate} />);
        expect(await screen.findByText('List not generated')).toBeInTheDocument();
        expect(screen.getByText('Annual gala')).toBeInTheDocument();
    });

    it('shows an empty state and a load error', async () => {
        fakeApi(http, { 'GET /events': () => { throw apiError('db down'); } });
        render(<Event navigateToListGenerator={navigate} />);
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not load events: db down');
        expect(screen.getByText('No events yet')).toBeInTheDocument();
    });

    it('creates an event and selects it', async () => {
        const user = userEvent.setup();
        http.post.mockImplementation(async (_url: string, body: object) => {
            events = [...events, { ...makeEvent(), ...body, id: 'e3' } as EventModel];
            return { data: { id: 'e3' } };
        });
        render(<Event navigateToListGenerator={navigate} />);
        await within(eventList()).findByText('Spring Gala');

        await user.click(screen.getByRole('button', { name: 'Create' }));
        expect(screen.getByRole('heading', { name: 'Create Event' })).toBeInTheDocument();

        await user.type(screen.getByRole('textbox', { name: /event name/i }), 'Bake Sale');
        await typeDate(user, /date/i, '05/20/2099');
        await user.type(screen.getByRole('textbox', { name: /owner/i }), 'Kim');
        await chooseOption(user, /type of cancer/i, 'Leukemia');
        await user.type(screen.getByRole('textbox', { name: /description/i }), 'Cakes');
        await chooseOption(user, /region/i, 'Kelowna');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        expect(http.post).toHaveBeenCalledWith('/events', expect.objectContaining({
            title: 'Bake Sale', date: '2099-05-20', owner: 'Kim', typeOfCancer: 'Leukemia', region: 'Kelowna',
        }));
        expect(await screen.findByRole('heading', { name: 'Event Details' })).toBeInTheDocument();
        expect(within(eventList()).getByText('Bake Sale')).toBeInTheDocument();
        expect(screen.getByText('Kelowna')).toBeInTheDocument();
    });

    it('does not create an event with missing fields', async () => {
        const user = userEvent.setup();
        render(<Event navigateToListGenerator={navigate} />);
        await within(eventList()).findByText('Spring Gala');
        await user.click(screen.getByRole('button', { name: 'Create' }));
        await user.click(screen.getByRole('button', { name: 'Save' }));
        expect(screen.getByText('Event name is required.')).toBeInTheDocument();
        expect(http.post).not.toHaveBeenCalled();
    });

    it('edits an event', async () => {
        const user = userEvent.setup();
        http.put.mockImplementation(async (_url: string, body: EventModel) => {
            events = [body, events[1]];
            return { data: {} };
        });
        render(<Event selectedEventId="e1" navigateToListGenerator={navigate} />);
        await screen.findByText('Annual gala');

        await user.click(screen.getByRole('button', { name: 'Edit' }));
        const title = screen.getByRole('textbox', { name: /event name/i });
        await user.clear(title);
        await user.type(title, 'Winter Gala');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        expect(http.put).toHaveBeenCalledWith('/events/e1', expect.objectContaining({ id: 'e1', title: 'Winter Gala' }));
        expect(await screen.findByRole('heading', { name: 'Event Details' })).toBeInTheDocument();
        expect(within(eventList()).getByText('Winter Gala')).toBeInTheDocument();
    });

    it('cancels editing without saving', async () => {
        const user = userEvent.setup();
        render(<Event selectedEventId="e1" navigateToListGenerator={navigate} />);
        await screen.findByText('Annual gala');
        await user.click(screen.getByRole('button', { name: 'Edit' }));
        await user.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(screen.getByRole('heading', { name: 'Event Details' })).toBeInTheDocument();
        expect(http.put).not.toHaveBeenCalled();
    });

    it('shows the server error when saving fails', async () => {
        const user = userEvent.setup();
        http.put.mockRejectedValue(apiError('Event title cannot be empty.', 400));
        render(<Event selectedEventId="e1" navigateToListGenerator={navigate} />);
        await screen.findByText('Annual gala');
        await user.click(screen.getByRole('button', { name: 'Edit' }));
        await user.click(screen.getByRole('button', { name: 'Save' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the event: Event title cannot be empty.');
        expect(screen.getByRole('heading', { name: 'Edit Event' })).toBeInTheDocument();
    });

    it('deletes an event after confirmation', async () => {
        const user = userEvent.setup();
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        http.delete.mockImplementation(async () => {
            events = events.slice(1);
            return { data: {} };
        });
        render(<Event selectedEventId="e1" navigateToListGenerator={navigate} />);
        await screen.findByText('Annual gala');

        await user.click(screen.getByRole('button', { name: 'Delete event' }));

        expect(window.confirm).toHaveBeenCalledWith('Delete "Spring Gala" and its tasks?');
        expect(http.delete).toHaveBeenCalledWith('/events/e1');
        await waitFor(() => expect(within(eventList()).queryByText('Spring Gala')).not.toBeInTheDocument());
        expect(screen.getByText('Select an event to view details')).toBeInTheDocument();
    });

    it('keeps the event when deletion is not confirmed', async () => {
        const user = userEvent.setup();
        vi.spyOn(window, 'confirm').mockReturnValue(false);
        render(<Event selectedEventId="e1" navigateToListGenerator={navigate} />);
        await screen.findByText('Annual gala');
        await user.click(screen.getByRole('button', { name: 'Delete event' }));
        expect(http.delete).not.toHaveBeenCalled();
    });

    it('shows an error when deletion fails', async () => {
        const user = userEvent.setup();
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        http.delete.mockRejectedValue(apiError('Event e1 not found.', 404));
        render(<Event selectedEventId="e1" navigateToListGenerator={navigate} />);
        await screen.findByText('Annual gala');
        await user.click(screen.getByRole('button', { name: 'Delete event' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete the event: Event e1 not found.');
        expect(screen.getByText('Annual gala')).toBeInTheDocument();
    });

    it('generates a list and then opens the list generator', async () => {
        const user = userEvent.setup();
        http.post.mockImplementation(async () => {
            events = [{ ...events[0], hasGeneratedList: true, listId: 'l2' }, events[1]];
            return { data: { list: { listId: 'l2' }, donors: [], count: 0 } };
        });
        render(<Event selectedEventId="e1" navigateToListGenerator={navigate} />);
        await screen.findByText('Annual gala');

        await user.click(screen.getByRole('button', { name: 'Generate List' }));

        expect(http.post).toHaveBeenCalledWith('/lists/generate/e1', {});
        await waitFor(() => expect(navigate).toHaveBeenCalledWith('e1'));
    });

    it('opens an existing list without regenerating it', async () => {
        const user = userEvent.setup();
        render(<Event selectedEventId="e2" navigateToListGenerator={navigate} />);
        await user.click(await screen.findByRole('button', { name: 'View List' }));
        expect(navigate).toHaveBeenCalledWith('e2');
        expect(http.post).not.toHaveBeenCalled();
    });

    it('shows an error when list generation fails', async () => {
        const user = userEvent.setup();
        http.post.mockRejectedValue(apiError('Event e1 not found.', 404));
        render(<Event selectedEventId="e1" navigateToListGenerator={navigate} />);
        await user.click(await screen.findByRole('button', { name: 'Generate List' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not generate the list: Event e1 not found.');
        expect(navigate).not.toHaveBeenCalled();
    });

    it('selects an event with the keyboard', async () => {
        const user = userEvent.setup();
        render(<Event navigateToListGenerator={navigate} />);
        const item = (await within(eventList()).findByText('Fun Run')).closest('li')!;
        item.focus();
        await user.keyboard('{Enter}');
        expect(screen.getByText('List generated')).toBeInTheDocument();
    });
});
