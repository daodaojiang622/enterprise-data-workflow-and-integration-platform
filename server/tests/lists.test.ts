import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { setup, sampleEvent, DONOR_HEADERS, donorRow } from './helpers';

describe('Lists API', () => {
    let ctx: ReturnType<typeof setup>;
    beforeEach(() => { ctx = setup(); });
    afterEach(() => ctx.db.close());

    const contacts = [
        donorRow({ first: 'Ana', last: 'Lee', city: 'Vancouver', cancer: 'Lung Cancer', total: 500 }),
        donorRow({ first: 'Ben', last: 'Wu', city: 'vancouver ', cancer: 'Skin Cancer', total: 900 }),
        donorRow({ first: 'Cy', last: 'Ng', city: 'Victoria', cancer: 'Lung Cancer', total: 100 }),
        donorRow({ first: 'Di', last: 'Ho', city: 'Vancouver', exclude: 'yes' }),
        donorRow({ first: 'Ed', last: 'Ko', city: 'Vancouver', deceased: 'yes' }),
        donorRow({ first: 'Fa', last: 'Li', city: 'Kelowna', cancer: 'Skin Cancer', total: 300 }),
    ];

    async function importContacts(listId = 'import-1', rows = contacts, headers: string[] = DONOR_HEADERS) {
        const res = await ctx.api.post('/lists').send({ listId, donorData: { headers, data: rows } });
        expect(res.status).toBe(201);
        return res;
    }

    async function createEvent(overrides = {}) {
        return (await ctx.api.post('/events').send({ ...sampleEvent, ...overrides })).body.id as string;
    }

    const names = (donors: { first_name: string }[]) => donors.map(d => d.first_name).sort();

    describe('POST /lists (import)', () => {
        it('imports contacts and reports the count', async () => {
            const res = await importContacts();
            expect(res.body).toMatchObject({ listId: 'import-1', count: contacts.length });
        });

        it('maps columns by header name, in any order', async () => {
            await importContacts('reordered', [['Vancouver', 'Zoe', 'Ma', 'ignored']], ['city', 'first_name', 'last_name', 'not_a_column']);
            const eventId = await createEvent();
            const generated = await ctx.api.post(`/lists/generate/${eventId}`);
            expect(generated.body.donors[0]).toMatchObject({ first_name: 'Zoe', last_name: 'Ma', city: 'Vancouver' });
        });

        it('falls back to the default column order without headers', async () => {
            await importContacts('no-headers', [contacts[0]], []);
            const eventId = await createEvent();
            const generated = await ctx.api.post(`/lists/generate/${eventId}`);
            expect(names(generated.body.donors)).toEqual(['Ana']);
        });

        it('rejects a malformed payload with 400', async () => {
            expect((await ctx.api.post('/lists').send({})).status).toBe(400);
            expect((await ctx.api.post('/lists').send({ listId: 'x' })).status).toBe(400);
            expect((await ctx.api.post('/lists').send({ listId: 'x', donorData: { data: 'nope' } })).status).toBe(400);
            expect((await ctx.api.post('/lists').send({ listId: 'x', donorData: { data: ['nope'] } })).status).toBe(400);
            expect((await ctx.api.post('/lists').send({ donorData: { data: [] } })).status).toBe(400);
        });
    });

    describe('GET /lists and /lists/:id', () => {
        it('lists imported lists and gets one by id', async () => {
            await importContacts();
            const all = await ctx.api.get('/lists');
            expect(all.status).toBe(200);
            expect(all.body).toEqual([expect.objectContaining({ listId: 'import-1' })]);

            const one = await ctx.api.get('/lists/import-1');
            expect(one.status).toBe(200);
            expect(one.body.listId).toBe('import-1');
        });

        it('returns 404 for an unknown list', async () => {
            expect((await ctx.api.get('/lists/nope')).status).toBe(404);
        });
    });

    describe('POST /lists/generate/:eventId', () => {
        it('returns 404 for an unknown event', async () => {
            const res = await ctx.api.post('/lists/generate/nope');
            expect(res.status).toBe(404);
            expect(res.body.message).toMatch(/not found/);
        });

        it("filters by the event's region and leaves out excluded and deceased contacts", async () => {
            await importContacts();
            const eventId = await createEvent({ region: 'Vancouver' });

            const res = await ctx.api.post(`/lists/generate/${eventId}`);
            expect(res.status).toBe(201);
            expect(res.body.count).toBe(2);
            expect(names(res.body.donors)).toEqual(['Ana', 'Ben']);
            // Largest donors first
            expect(res.body.donors.map((d: { first_name: string }) => d.first_name)).toEqual(['Ben', 'Ana']);
            expect(res.body.criteria).toEqual({ regions: ['Vancouver'], cancerTypes: [], limit: null });
            expect(res.body.list).toMatchObject({ eventName: 'Spring Gala', description: 'Regions: Vancouver' });
        });

        it('links the matched contacts to the list and marks the event', async () => {
            await importContacts();
            const eventId = await createEvent({ region: 'Vancouver' });
            const { list } = (await ctx.api.post(`/lists/generate/${eventId}`)).body;

            const event = (await ctx.api.get(`/events/${eventId}`)).body;
            expect(event.hasGeneratedList).toBe(true);
            expect(event.listId).toBe(list.listId);

            const status = (await ctx.api.get('/events/titles-status')).body;
            expect(status[0].hasGeneratedList).toBe(true);

            const linked = await ctx.api.get(`/events/${eventId}/list`);
            expect(linked.status).toBe(200);
            expect(names(linked.body)).toEqual(['Ana', 'Ben']);

            expect((await ctx.api.get(`/lists/${list.listId}`)).status).toBe(200);
        });

        it('lets the request body override regions and add cancer type and limit filters', async () => {
            await importContacts();
            const eventId = await createEvent({ region: 'Vancouver' });

            const byRegions = await ctx.api.post(`/lists/generate/${eventId}`).send({ regions: ['Victoria', 'Kelowna'] });
            expect(names(byRegions.body.donors)).toEqual(['Cy', 'Fa']);

            const byCancer = await ctx.api.post(`/lists/generate/${eventId}`).send({ cancerTypes: ['skin cancer'] });
            expect(names(byCancer.body.donors)).toEqual(['Ben']);

            const limited = await ctx.api.post(`/lists/generate/${eventId}`).send({ regions: ['Vancouver', 'Victoria', 'Kelowna'], limit: 2 });
            expect(limited.body.donors.map((d: { first_name: string }) => d.first_name)).toEqual(['Ben', 'Ana']);
            expect(limited.body.list.description).toBe('Regions: Vancouver, Victoria, Kelowna; Limit: 2');
        });

        it('matches every eligible contact when there are no criteria', async () => {
            await importContacts();
            const eventId = await createEvent({ region: '' });
            const res = await ctx.api.post(`/lists/generate/${eventId}`).send({ regions: [], cancerTypes: [''] });
            expect(res.status).toBe(201);
            expect(names(res.body.donors)).toEqual(['Ana', 'Ben', 'Cy', 'Fa']);
            expect(res.body.list.description).toBe('Regions: all');
        });

        it('ignores malformed criteria instead of failing', async () => {
            await importContacts();
            const eventId = await createEvent({ region: 'Victoria' });
            const res = await ctx.api.post(`/lists/generate/${eventId}`)
                .send({ regions: 'Vancouver', cancerTypes: [42, null], limit: -3 });
            expect(res.status).toBe(201);
            expect(names(res.body.donors)).toEqual(['Cy']);
            expect(res.body.criteria).toEqual({ regions: ['Victoria'], cancerTypes: [], limit: null });
        });

        it('returns an empty list when nothing matches', async () => {
            const eventId = await createEvent({ region: 'Nowhere' });
            const res = await ctx.api.post(`/lists/generate/${eventId}`);
            expect(res.status).toBe(201);
            expect(res.body.count).toBe(0);
            expect(res.body.donors).toEqual([]);
            expect((await ctx.api.get(`/events/${eventId}`)).body.hasGeneratedList).toBe(true);
        });

        it('replaces the previous list when generated again', async () => {
            await importContacts();
            const eventId = await createEvent({ region: 'Vancouver' });
            const first = (await ctx.api.post(`/lists/generate/${eventId}`)).body.list.listId;
            const second = (await ctx.api.post(`/lists/generate/${eventId}`).send({ regions: ['Kelowna'] })).body.list.listId;

            expect(second).not.toBe(first);
            expect((await ctx.api.get(`/lists/${first}`)).status).toBe(404);
            expect(names((await ctx.api.get(`/events/${eventId}/list`)).body)).toEqual(['Fa']);
            expect((await ctx.api.get(`/events/${eventId}`)).body.listId).toBe(second);
        });

        it('returns 500 when the database fails', async () => {
            const eventId = await createEvent();
            // Break the write step only: the event lookup still works.
            (ctx.db as unknown as { db: { exec(sql: string): void } }).db.exec('DROP TABLE listDonor');
            const res = await ctx.api.post(`/lists/generate/${eventId}`);
            expect(res.status).toBe(500);
            // The transaction rolled back: the event is unchanged.
            expect((await ctx.api.get(`/events/${eventId}`)).body.hasGeneratedList).toBe(false);
        });
    });

    describe('GET /events/:eventId/list', () => {
        it('is empty before a list is generated', async () => {
            const eventId = await createEvent();
            const res = await ctx.api.get(`/events/${eventId}/list`);
            expect(res.status).toBe(200);
            expect(res.body).toEqual([]);
        });

        it('returns 404 for an unknown event', async () => {
            expect((await ctx.api.get('/events/nope/list')).status).toBe(404);
        });
    });

    it('returns 500 for list reads and imports when the database fails', async () => {
        ctx.db.close();
        expect((await ctx.api.get('/lists')).status).toBe(500);
        expect((await ctx.api.get('/lists/x')).status).toBe(500);
        expect((await ctx.api.post('/lists').send({ listId: 'x', donorData: { data: [] } })).status).toBe(500);
    });
});
