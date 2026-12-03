import { describe, it, expect, vi } from 'vitest';
import { useStore } from './store';
import { httpRequest } from './http';
import { apiError, fakeApi, makeDonor, makeEvent, makeTask } from './test/fixtures';

const http = vi.mocked(httpRequest) as unknown as Record<'get' | 'post' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

describe('store', () => {
    it('loads events and clears a previous error', async () => {
        useStore.setState({ eventsError: 'old' });
        fakeApi(http, { 'GET /events': [makeEvent()] });
        await useStore.getState().reloadEvents();
        expect(useStore.getState().events).toEqual([makeEvent()]);
        expect(useStore.getState().eventsError).toBeNull();
    });

    it('records an error when events fail to load, keeping the old list', async () => {
        useStore.setState({ events: [makeEvent()] });
        fakeApi(http, { 'GET /events': () => { throw apiError('db down'); } });
        await useStore.getState().reloadEvents();
        expect(useStore.getState().eventsError).toBe('Could not load events: db down');
        expect(useStore.getState().events).toHaveLength(1);
    });

    it('setEvents replaces the list', () => {
        useStore.getState().setEvents([makeEvent({ id: 'x' })]);
        expect(useStore.getState().events.map(e => e.id)).toEqual(['x']);
    });

    it('creates, updates and deletes events, reloading after each', async () => {
        let events = [makeEvent()];
        fakeApi(http, {
            'GET /events': () => events,
            'GET /tasks': [],
            'POST /events': () => { events = [...events, makeEvent({ id: 'e2', title: 'New' })]; return { id: 'e2' }; },
            'PUT /events/e1': () => { events = [makeEvent({ title: 'Renamed' }), events[1]]; return {}; },
            'DELETE /events/e1': () => { events = events.slice(1); return {}; },
        });
        const store = useStore.getState();

        expect(await store.createEvent({ ...makeEvent(), title: 'New' })).toBe('e2');
        expect(useStore.getState().events).toHaveLength(2);

        await store.updateEvent(makeEvent({ title: 'Renamed' }));
        expect(http.put).toHaveBeenCalledWith('/events/e1', expect.objectContaining({ title: 'Renamed' }));
        expect(useStore.getState().events[0].title).toBe('Renamed');

        await store.deleteEvent('e1');
        expect(useStore.getState().events.map(e => e.id)).toEqual(['e2']);
        // tasks are reloaded too, since the server deletes an event's tasks
        expect(http.get).toHaveBeenCalledWith('/tasks');
    });

    it('rejects when a mutation fails', async () => {
        fakeApi(http, { 'POST /events': () => { throw apiError('bad'); } });
        await expect(useStore.getState().createEvent(makeEvent())).rejects.toThrow();
    });

    it('loads tasks and records task errors', async () => {
        fakeApi(http, { 'GET /tasks': [makeTask()] });
        await useStore.getState().reloadTasks();
        expect(useStore.getState().tasks).toEqual([makeTask()]);

        fakeApi(http, { 'GET /tasks': () => { throw new Error('Network Error'); } });
        await useStore.getState().reloadTasks();
        expect(useStore.getState().tasksError).toBe('Could not load tasks: Network Error');
    });

    it('creates, updates and deletes tasks', async () => {
        let tasks = [makeTask()];
        fakeApi(http, {
            'GET /tasks': () => tasks,
            'POST /tasks': () => { tasks = [...tasks, makeTask({ id: 't2' })]; return { id: 't2' }; },
            'PUT /tasks/t1': (_url: string, body: unknown) => { tasks = [{ ...tasks[0], ...(body as object) }, ...tasks.slice(1)]; return {}; },
            'DELETE /tasks/t2': () => { tasks = tasks.slice(0, 1); return {}; },
        });
        const store = useStore.getState();
        expect(await store.createTask(makeTask())).toBe('t2');
        await store.updateTask('t1', { isCompleted: true });
        expect(useStore.getState().tasks[0].isCompleted).toBe(true);
        await store.deleteTask('t2');
        expect(useStore.getState().tasks.map(t => t.id)).toEqual(['t1']);
    });

    it('generates a list with criteria and refreshes events', async () => {
        const generated = { list: { listId: 'l1' }, eventId: 'e1', criteria: {}, count: 1, donors: [makeDonor()] };
        fakeApi(http, {
            'POST /lists/generate/e1': generated,
            'GET /events': [makeEvent({ hasGeneratedList: true, listId: 'l1' })],
        });
        const result = await useStore.getState().generateList('e1', { regions: ['Vancouver'] });
        expect(result).toEqual(generated);
        expect(http.post).toHaveBeenCalledWith('/lists/generate/e1', { regions: ['Vancouver'] });
        expect(useStore.getState().events[0].hasGeneratedList).toBe(true);

        await useStore.getState().generateList('e1');
        expect(http.post).toHaveBeenLastCalledWith('/lists/generate/e1', {});
    });

    it("fetches an event's list", async () => {
        fakeApi(http, { 'GET /events/e1/list': [makeDonor()] });
        expect(await useStore.getState().fetchEventList('e1')).toEqual([makeDonor()]);
    });
});
