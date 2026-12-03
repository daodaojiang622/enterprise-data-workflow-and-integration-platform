import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { setup, sampleEvent } from './helpers';

describe('Events API', () => {
    let ctx: ReturnType<typeof setup>;
    beforeEach(() => { ctx = setup(); });
    afterEach(() => ctx.db.close());

    async function createEvent(overrides = {}) {
        const res = await ctx.api.post('/events').send({ ...sampleEvent, ...overrides });
        expect(res.status).toBe(201);
        return res.body.id as string;
    }

    it('starts empty', async () => {
        const res = await ctx.api.get('/events');
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
    });

    it('creates an event and returns its id', async () => {
        const res = await ctx.api.post('/events').send(sampleEvent);
        expect(res.status).toBe(201);
        expect(res.body.id).toEqual(expect.any(String));

        const list = await ctx.api.get('/events');
        expect(list.body).toHaveLength(1);
        expect(list.body[0]).toMatchObject({
            ...sampleEvent, id: res.body.id, hasGeneratedList: false, listId: null,
        });
    });

    it('rejects an event without a title', async () => {
        expect((await ctx.api.post('/events').send({ ...sampleEvent, title: '' })).status).toBe(400);
        expect((await ctx.api.post('/events').send({})).status).toBe(400);
        expect((await ctx.api.post('/events')).status).toBe(400);
        expect((await ctx.api.get('/events')).body).toEqual([]);
    });

    it('gets one event by id, and 404s for an unknown id', async () => {
        const id = await createEvent();
        const res = await ctx.api.get(`/events/${id}`);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ id, title: 'Spring Gala', hasGeneratedList: false });

        expect((await ctx.api.get('/events/nope')).status).toBe(404);
    });

    it('lists names-ids and titles-status summaries', async () => {
        const id = await createEvent();
        const names = await ctx.api.get('/events/names-ids');
        expect(names.status).toBe(200);
        expect(names.body).toEqual([{ id, title: 'Spring Gala' }]);

        const status = await ctx.api.get('/events/titles-status');
        expect(status.status).toBe(200);
        expect(status.body).toEqual([{ id, title: 'Spring Gala', hasGeneratedList: false }]);
    });

    it('updates only the fields sent', async () => {
        const id = await createEvent();
        const res = await ctx.api.put(`/events/${id}`).send({ title: 'Summer Gala' });
        expect(res.status).toBe(200);

        const event = (await ctx.api.get(`/events/${id}`)).body;
        expect(event.title).toBe('Summer Gala');
        expect(event.region).toBe('Vancouver');
        expect(event.owner).toBe('Alex');
    });

    it('does not let PUT change or reset the generated list', async () => {
        const id = await createEvent();
        const generated = await ctx.api.post(`/lists/generate/${id}`);
        expect(generated.status).toBe(201);

        await ctx.api.put(`/events/${id}`).send({ description: 'changed', hasGeneratedList: false, listId: 'other' });
        const event = (await ctx.api.get(`/events/${id}`)).body;
        expect(event.description).toBe('changed');
        expect(event.hasGeneratedList).toBe(true);
        expect(event.listId).toBe(generated.body.list.listId);
    });

    it('rejects an update that blanks the title, and 404s for an unknown id', async () => {
        const id = await createEvent();
        expect((await ctx.api.put(`/events/${id}`).send({ title: '  ' })).status).toBe(400);
        expect((await ctx.api.put('/events/nope').send({ title: 'x' })).status).toBe(404);
    });

    it('deletes an event, and 404s when deleting it again', async () => {
        const id = await createEvent();
        expect((await ctx.api.delete(`/events/${id}`)).status).toBe(200);
        expect((await ctx.api.get(`/events/${id}`)).status).toBe(404);
        expect((await ctx.api.delete(`/events/${id}`)).status).toBe(404);
    });

    it('returns 500 with a message when the database fails', async () => {
        await createEvent();
        ctx.db.close();
        for (const path of ['/events', '/events/names-ids', '/events/titles-status', '/events/x']) {
            const res = await ctx.api.get(path);
            expect(res.status, path).toBe(500);
            expect(String(res.body)).toMatch(/An error occurred/);
        }
        expect((await ctx.api.post('/events').send(sampleEvent)).status).toBe(500);
        expect((await ctx.api.put('/events/x').send({ title: 'y' })).status).toBe(500);
        expect((await ctx.api.delete('/events/x')).status).toBe(500);
    });
});
