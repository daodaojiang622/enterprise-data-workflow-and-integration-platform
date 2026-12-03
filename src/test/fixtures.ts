import { vi } from 'vitest';
import type { Donor, Event, Task } from '../Types/types';

export const makeEvent = (overrides: Partial<Event> = {}): Event => ({
    id: 'e1',
    title: 'Spring Gala',
    date: '2099-04-01',
    owner: 'Alex',
    typeOfCancer: 'Lung Cancer',
    description: 'Annual gala',
    region: 'Vancouver',
    particularTopic: 'Research',
    hasGeneratedList: false,
    listId: null,
    ...overrides,
});

export const makeTask = (overrides: Partial<Task> = {}): Task => ({
    id: 't1',
    name: 'Book venue',
    event: 'e1',
    dueDate: '2099-03-01',
    description: 'Find a hall',
    comment: '',
    approver1: 'Sam',
    approver2: '',
    approver3: '',
    assigner: '',
    assignee: 'Jo',
    isCompleted: false,
    isApprovedByApprover1: false,
    isApprovedByApprover2: false,
    isApprovedByApprover3: false,
    ...overrides,
});

export const makeDonor = (overrides: Partial<Donor> = {}): Donor => ({
    donorId: 'd1',
    first_name: 'Ana',
    last_name: 'Lee',
    city: 'Vancouver',
    email_restrictions: 'Do Not Email',
    contact_phone_type: 'Mobile',
    last_gift_request: 0,
    total_donations: 500,
    ...overrides,
});

type Handler = (url: string, body?: unknown) => unknown;

/**
 * A fake backend for the mocked httpRequest: route handlers keyed by "METHOD /path".
 * A handler's return value is the response data; throw to simulate a failed request.
 */
export function fakeApi(http: Record<'get' | 'post' | 'put' | 'delete', ReturnType<typeof vi.fn>>, routes: Record<string, Handler | unknown>) {
    for (const method of ['get', 'post', 'put', 'delete'] as const) {
        http[method].mockImplementation(async (url: string, body?: unknown) => {
            const key = `${method.toUpperCase()} ${url}`;
            if (!(key in routes)) {
                throw new Error(`Unexpected request: ${key}`);
            }
            const route = routes[key];
            const data = typeof route === 'function' ? await (route as Handler)(url, body) : route;
            return { data };
        });
    }
}

/** An axios-like error with a server message. */
export const apiError = (message: string, status = 500) =>
    Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data: { message } } });
