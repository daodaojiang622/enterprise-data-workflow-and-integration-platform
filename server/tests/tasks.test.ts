import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { setup, sampleEvent } from './helpers';

describe('Tasks API', () => {
    let ctx: ReturnType<typeof setup>;
    let eventId: string;

    beforeEach(async () => {
        ctx = setup();
        eventId = (await ctx.api.post('/events').send(sampleEvent)).body.id;
    });
    afterEach(() => ctx.db.close());

    const newTask = () => ({
        name: 'Book venue',
        event: eventId,
        dueDate: '2027-03-01',
        description: 'Find a hall for 200 guests',
        approver1: 'Sam',
        assignee: 'Jo',
    });

    it('runs the full create / read / update / delete lifecycle', async () => {
        const created = await ctx.api.post('/tasks').send(newTask());
        expect(created.status).toBe(201);
        const id = created.body.id;
        expect(id).toEqual(expect.any(String));

        const fetched = await ctx.api.get(`/tasks/${id}`);
        expect(fetched.status).toBe(200);
        expect(fetched.body).toMatchObject({
            id, name: 'Book venue', event: eventId, assignee: 'Jo',
            isCompleted: false, isApprovedByApprover1: false,
        });

        const all = await ctx.api.get('/tasks');
        expect(all.status).toBe(200);
        expect(all.body).toEqual([fetched.body]);

        const updated = await ctx.api.put(`/tasks/${id}`).send({ comment: 'Deposit paid', isCompleted: true });
        expect(updated.status).toBe(200);
        const after = (await ctx.api.get(`/tasks/${id}`)).body;
        expect(after).toMatchObject({ comment: 'Deposit paid', isCompleted: true, name: 'Book venue' });

        expect((await ctx.api.delete(`/tasks/${id}`)).status).toBe(200);
        expect((await ctx.api.get(`/tasks/${id}`)).status).toBe(404);
    });

    it('toggles completion back and forth', async () => {
        const id = (await ctx.api.post('/tasks').send({ ...newTask(), isCompleted: true })).body.id;
        expect((await ctx.api.get(`/tasks/${id}`)).body.isCompleted).toBe(true);
        await ctx.api.put(`/tasks/${id}`).send({ isCompleted: false });
        expect((await ctx.api.get(`/tasks/${id}`)).body.isCompleted).toBe(false);
    });

    it('keeps a client-supplied id and rejects a duplicate with 409', async () => {
        const first = await ctx.api.post('/tasks').send({ ...newTask(), id: 'task-1' });
        expect(first.body.id).toBe('task-1');
        expect((await ctx.api.post('/tasks').send({ ...newTask(), id: 'task-1' })).status).toBe(409);
    });

    it('lists names and completion status', async () => {
        const a = (await ctx.api.post('/tasks').send(newTask())).body.id;
        const b = (await ctx.api.post('/tasks').send({ ...newTask(), name: 'Send invites', isCompleted: true })).body.id;
        const res = await ctx.api.get('/tasks/names-status');
        expect(res.status).toBe(200);
        expect(res.body).toEqual(expect.arrayContaining([
            { id: a, name: 'Book venue', isCompleted: false },
            { id: b, name: 'Send invites', isCompleted: true },
        ]));
    });

    it('rejects a task without a name or event, or with an unknown event', async () => {
        expect((await ctx.api.post('/tasks').send({ ...newTask(), name: '' })).status).toBe(400);
        expect((await ctx.api.post('/tasks').send({ ...newTask(), event: undefined })).status).toBe(400);
        expect((await ctx.api.post('/tasks')).status).toBe(400);
        expect((await ctx.api.post('/tasks').send({ ...newTask(), event: 'nope' })).status).toBe(400);
        expect((await ctx.api.get('/tasks')).body).toEqual([]);
    });

    it('rejects moving a task to an unknown event', async () => {
        const id = (await ctx.api.post('/tasks').send(newTask())).body.id;
        expect((await ctx.api.put(`/tasks/${id}`).send({ event: 'nope' })).status).toBe(400);
    });

    it('returns 404 for unknown task ids', async () => {
        expect((await ctx.api.get('/tasks/nope')).status).toBe(404);
        expect((await ctx.api.put('/tasks/nope').send({ name: 'x' })).status).toBe(404);
        expect((await ctx.api.delete('/tasks/nope')).status).toBe(404);
    });

    it('returns 500 when the database fails', async () => {
        ctx.db.close();
        for (const path of ['/tasks', '/tasks/names-status', '/tasks/x']) {
            expect((await ctx.api.get(path)).status, path).toBe(500);
        }
        expect((await ctx.api.put('/tasks/x').send({ name: 'y' })).status).toBe(500);
        expect((await ctx.api.delete('/tasks/x')).status).toBe(500);
        // Direct container call: the route checks the event first, which also needs the db.
        expect(ctx.db.addTask(newTask())[0]).toBe(500);
    });
});
