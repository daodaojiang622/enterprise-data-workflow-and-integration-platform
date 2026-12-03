import { create } from 'zustand';
import { httpRequest } from "./http";
import { errorMessage } from './Utils/options';
import type { Event, EventInput, Task, TaskInput, Donor, GeneratedList, ListCriteria } from './Types/types';

/** @deprecated kept for existing imports; use Event from Types/types. */
export type IEvent = Event;

interface StoreInterface {
    events: Event[];
    tasks: Task[];
    eventsError: string | null;
    tasksError: string | null;

    setEvents: (events: Event[]) => void;
    reloadEvents: () => Promise<void>;
    createEvent: (event: EventInput) => Promise<string>;
    updateEvent: (event: Event) => Promise<void>;
    deleteEvent: (eventId: string) => Promise<void>;

    reloadTasks: () => Promise<void>;
    createTask: (task: TaskInput) => Promise<string>;
    updateTask: (taskId: string, changes: Partial<TaskInput>) => Promise<void>;
    deleteTask: (taskId: string) => Promise<void>;

    generateList: (eventId: string, criteria?: ListCriteria) => Promise<GeneratedList>;
    fetchEventList: (eventId: string) => Promise<Donor[]>;
}

/**
 * App state. Reload actions record failures in eventsError / tasksError;
 * mutations reject so the calling screen can show the error.
 */
export const useStore = create<StoreInterface>((set, get) => ({
    events: [],
    tasks: [],
    eventsError: null,
    tasksError: null,

    setEvents: (events) => set({ events }),

    reloadEvents: async () => {
        try {
            const response = await httpRequest.get<Event[]>('/events');
            set({ events: response.data, eventsError: null });
        } catch (error) {
            set({ eventsError: `Could not load events: ${errorMessage(error)}` });
        }
    },
    createEvent: async (event) => {
        const response = await httpRequest.post<{ id: string }>('/events', event);
        await get().reloadEvents();
        return response.data.id;
    },
    updateEvent: async (event) => {
        await httpRequest.put(`/events/${event.id}`, event);
        await get().reloadEvents();
    },
    deleteEvent: async (eventId) => {
        await httpRequest.delete(`/events/${eventId}`);
        // Deleting an event also deletes its tasks on the server
        await Promise.all([get().reloadEvents(), get().reloadTasks()]);
    },

    reloadTasks: async () => {
        try {
            const response = await httpRequest.get<Task[]>('/tasks');
            set({ tasks: response.data, tasksError: null });
        } catch (error) {
            set({ tasksError: `Could not load tasks: ${errorMessage(error)}` });
        }
    },
    createTask: async (task) => {
        const response = await httpRequest.post<{ id: string }>('/tasks', task);
        await get().reloadTasks();
        return response.data.id;
    },
    updateTask: async (taskId, changes) => {
        await httpRequest.put(`/tasks/${taskId}`, changes);
        await get().reloadTasks();
    },
    deleteTask: async (taskId) => {
        await httpRequest.delete(`/tasks/${taskId}`);
        await get().reloadTasks();
    },

    generateList: async (eventId, criteria = {}) => {
        const response = await httpRequest.post<GeneratedList>(`/lists/generate/${eventId}`, criteria);
        await get().reloadEvents();
        return response.data;
    },
    fetchEventList: async (eventId) => {
        const response = await httpRequest.get<Donor[]>(`/events/${eventId}/list`);
        return response.data;
    },
}));
