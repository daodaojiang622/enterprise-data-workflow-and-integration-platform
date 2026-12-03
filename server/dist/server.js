import express from 'express';
import bodyParser from 'body-parser';
import cors from 'cors';
import { pathToFileURL } from 'url';
import SQLiteContainer from './sqlite.js';
const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';
/**
 * Builds the Express app. Pass a container to choose the database
 * (tests use `new SQLiteContainer(':memory:')`); defaults to server/production.db.
 */
export function createApp(db = new SQLiteContainer()) {
    const app = express();
    app.use(bodyParser.json());
    app.use(cors({ origin: '*' })); // make it globally available
    // ---------- Tasks ----------
    // Get all tasks
    app.get('/tasks', (req, res) => {
        const [code, tasks] = db.getAllTasks();
        res.status(code).json(tasks);
    });
    // Get all tasks, including their id, name, and isCompleted status
    app.get('/tasks/names-status', (req, res) => {
        const [code, tasks] = db.getAllTasksNamesAndStatus();
        res.status(code).json(tasks);
    });
    // Get a task by ID
    app.get('/tasks/:id', (req, res) => {
        const [code, task] = db.getTask(req.params.id);
        res.status(code).json(task);
    });
    // Create a new task. `name` and `event` (an event id) are required.
    app.post('/tasks', (req, res) => {
        var _a;
        const task = (_a = req.body) !== null && _a !== void 0 ? _a : {};
        if (!isNonEmptyString(task.name) || !isNonEmptyString(task.event)) {
            res.status(400).json({ message: 'Task name and event are required.' });
            return;
        }
        if (!db.eventExists(task.event)) {
            res.status(400).json({ message: `Event ${task.event} does not exist.` });
            return;
        }
        const [code, result] = db.addTask(task);
        if (code === 201) {
            res.status(201).json({ id: result, message: `Task ${task.name} added.` });
        }
        else {
            res.status(code).json({ message: result });
        }
    });
    // Update a task by ID
    app.put('/tasks/:id', (req, res) => {
        var _a;
        const task = (_a = req.body) !== null && _a !== void 0 ? _a : {};
        if (task.event !== undefined && !db.eventExists(task.event)) {
            res.status(400).json({ message: `Event ${task.event} does not exist.` });
            return;
        }
        const [code, message] = db.editTask(req.params.id, task);
        res.status(code).json({ message });
    });
    // Delete a task by ID
    app.delete('/tasks/:id', (req, res) => {
        const [code, message] = db.deleteTask(req.params.id);
        res.status(code).json({ message });
    });
    // ---------- Events ----------
    // Get all events
    app.get('/events', (req, res) => {
        const [code, events] = db.getAllEvents();
        res.status(code).json(events);
    });
    // Get All Events with Names and IDs
    app.get('/events/names-ids', (req, res) => {
        const [code, events] = db.getAllEventsNamesAndIds();
        res.status(code).json(events);
    });
    // Get All Events with IDs, Titles and hasGeneratedList Status
    app.get('/events/titles-status', (req, res) => {
        const [code, events] = db.getAllEventSummaries();
        res.status(code).json(events);
    });
    // Get the contacts in an event's generated list
    app.get('/events/:eventId/list', (req, res) => {
        const { eventId } = req.params;
        if (!db.eventExists(eventId)) {
            res.status(404).json({ message: `Event ${eventId} not found.` });
            return;
        }
        res.status(200).json(db.getDonorsForEvent(eventId));
    });
    // Get an event by ID
    app.get('/events/:id', (req, res) => {
        const [code, event] = db.getEvent(req.params.id);
        res.status(code).json(event);
    });
    // Create a new event. `title` is required.
    app.post('/events', (req, res) => {
        var _a;
        const { title, date, owner, typeOfCancer, description, region, particularTopic } = (_a = req.body) !== null && _a !== void 0 ? _a : {};
        if (!isNonEmptyString(title)) {
            res.status(400).json({ message: 'Event title is required.' });
            return;
        }
        const event = { title, date, owner, typeOfCancer, description, region, particularTopic };
        const [code, result] = db.addEvent(event);
        if (code === 201) {
            res.status(201).json({ id: result, message: `Event ${title} added.` });
        }
        else {
            res.status(code).json({ message: result });
        }
    });
    // Update an event by ID. The generated list can only change through /lists/generate.
    app.put('/events/:id', (req, res) => {
        var _a;
        const event = Object.assign({}, ((_a = req.body) !== null && _a !== void 0 ? _a : {}));
        delete event.id;
        delete event.hasGeneratedList;
        delete event.listId;
        if (event.title !== undefined && !isNonEmptyString(event.title)) {
            res.status(400).json({ message: 'Event title cannot be empty.' });
            return;
        }
        const [code, message] = db.editEvent(req.params.id, event);
        res.status(code).json({ message });
    });
    // Delete an event by ID
    app.delete('/events/:id', (req, res) => {
        const [code, message] = db.deleteEvent(req.params.id);
        res.status(code).json({ message });
    });
    // ---------- Lists ----------
    // Generate an event's contact list from the donors table.
    // Optional body: { regions?: string[], cancerTypes?: string[], limit?: number }
    app.post('/lists/generate/:eventId', (req, res) => {
        var _a;
        const [code, result] = db.generateList(req.params.eventId, (_a = req.body) !== null && _a !== void 0 ? _a : {});
        if (typeof result === 'string') {
            res.status(code).json({ message: result });
        }
        else {
            res.status(code).json(result);
        }
    });
    // Import a list of donors: { listId, donorData: { headers: string[], data: any[][] } }
    app.post('/lists', (req, res) => {
        var _a;
        const { listId, donorData } = (_a = req.body) !== null && _a !== void 0 ? _a : {};
        if (!isNonEmptyString(listId) || !donorData || !Array.isArray(donorData.data)
            || !donorData.data.every((row) => Array.isArray(row))) {
            res.status(400).json({ message: 'listId and donorData.data (an array of rows) are required.' });
            return;
        }
        const headers = Array.isArray(donorData.headers) ? donorData.headers : [];
        try {
            const count = db.importDonorList(listId, headers, donorData.data);
            res.status(201).json({ message: 'List added successfully', listId, count });
        }
        catch (error) {
            res.status(500).json({ message: `An error occurred: ${error.message}` });
        }
    });
    // Get all lists
    app.get('/lists', (req, res) => {
        const [code, lists] = db.getAllLists();
        res.status(code).json(lists);
    });
    // Get a list by ID
    app.get('/lists/:id', (req, res) => {
        const [code, list] = db.getList(req.params.id);
        res.status(code).json(list);
    });
    return app;
}
// Start listening only when run directly (node dist/server.js), not when imported by tests.
const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
    const port = Number(process.env.PORT) || 3500;
    createApp().listen(port, () => {
        console.log(`Server is running on http://localhost:${port}`);
    });
}
