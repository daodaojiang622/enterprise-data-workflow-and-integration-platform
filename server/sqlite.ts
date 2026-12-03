import Database from 'better-sqlite3';
import path from 'path';
import { Task, Event, Donor, List } from './types.js';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';

/**
 * Default database location: server/production.db, whether this module runs
 * from source (server/sqlite.ts) or from the compiled build (server/dist/sqlite.js).
 */
function defaultDbPath(): string {
    const moduleDir = path.dirname(fileURLToPath(import.meta.url));
    const serverDir = path.basename(moduleDir) === 'dist' ? path.dirname(moduleDir) : moduleDir;
    return path.join(serverDir, 'production.db');
}

/** better-sqlite3 cannot bind JS booleans: store them as 0/1, keep undefined/null as null. */
function toSqlBool(value: unknown): number | null {
    if (value === undefined || value === null) return null;
    return value ? 1 : 0;
}

/** Positional parameters must not be undefined; bind missing values as NULL. */
function orNull<T>(value: T | undefined): T | null {
    return value === undefined ? null : value;
}

/** A tasks row as stored: taskName column and 0/1 flags. */
type TaskRow = Omit<Task, 'name' | 'isCompleted' | 'isApprovedByApprover1' | 'isApprovedByApprover2' | 'isApprovedByApprover3'> & {
    taskName: string;
    isCompleted: number;
    isApprovedByApprover1: number;
    isApprovedByApprover2: number;
    isApprovedByApprover3: number;
};

/** An events row as stored: hasGeneratedList is 0/1. */
type EventRow = Omit<Event, 'hasGeneratedList'> & { hasGeneratedList: number };

/** SQLite error code (e.g. SQLITE_CONSTRAINT_PRIMARYKEY), if any. */
const sqliteCode = (error: unknown): string | undefined => (error as { code?: string })?.code;

export interface ListCriteria {
    /** Cities to match against donors.city. Defaults to the event's region. */
    regions?: string[];
    /** Cancer types to match against donors.cancer_type. No filter when omitted. */
    cancerTypes?: string[];
    /** Maximum number of contacts in the list. No limit when omitted. */
    limit?: number;
}

export interface GeneratedList {
    list: List;
    eventId: string;
    criteria: { regions: string[]; cancerTypes: string[]; limit: number | null };
    count: number;
    donors: Donor[];
}

/**
 * Class representing a SQLite container for events, tasks, contacts and lists.
 */
class SQLiteContainer {
    private db: Database.Database;
    public readonly dbPath: string;

    /**
     * @param dbPath - Path of the database file, or ":memory:" for an isolated in-memory
     *                 database (used by tests). Defaults to server/production.db.
     */
    constructor(dbPath: string = defaultDbPath()) {
        this.dbPath = dbPath;
        // better-sqlite3 creates the file if it does not exist
        this.db = new Database(dbPath);
        this.initializeDatabase();
    }

    /** Closes the underlying database connection. */
    public close(): void {
        if (this.db.open) {
            this.db.close();
        }
    }

    /**
     * Initializes the database schema by creating the necessary tables.
     */
    private initializeDatabase() {
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS donors (
                donorId TEXT PRIMARY KEY,
                pmm TEXT,
                smm TEXT,
                vmm TEXT,
                exclude TEXT,
                deceased TEXT,
                first_name TEXT,
                nick_name TEXT,
                last_name TEXT,
                organization_name TEXT,
                total_donations INTEGER,
                total_pledge INTEGER,
                largest_gift INTEGER,
                largest_gift_appeal TEXT,
                first_gift_date INTEGER,
                last_gift_date INTEGER,
                last_gift_amount INTEGER,
                last_gift_request INTEGER,
                last_gift_appeal TEXT,
                address_line1 TEXT,
                address_line2 TEXT,
                city TEXT,
                contact_phone_type TEXT,
                phone_restrictions TEXT,
                email_restrictions TEXT,
                communication_restrictions TEXT,
                subscription_events_in_person TEXT,
                subscription_events_magazine TEXT,
                communication_preference TEXT,
                cancer_type TEXT
            );
            CREATE TABLE IF NOT EXISTS lists (
                listId TEXT PRIMARY KEY,
                generateDate TEXT,
                eventName TEXT,
                description TEXT
            );
            CREATE TABLE IF NOT EXISTS listDonor (
                listId TEXT NOT NULL,
                donorId TEXT NOT NULL,
                PRIMARY KEY (listId, donorId),
                FOREIGN KEY (listId) REFERENCES lists(listId) ON DELETE CASCADE,
                FOREIGN KEY (donorId) REFERENCES donors(donorId) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS events (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                date TEXT,
                owner TEXT,
                typeOfCancer TEXT,
                description TEXT,
                region TEXT,
                particularTopic TEXT,
                hasGeneratedList INTEGER NOT NULL CHECK (hasGeneratedList IN (0, 1)),
                listId TEXT,
                FOREIGN KEY (listId) REFERENCES lists(listId) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                taskName TEXT NOT NULL,
                event TEXT NOT NULL,
                dueDate TEXT,
                description TEXT,
                comment TEXT,
                approver1 TEXT,
                approver2 TEXT,
                approver3 TEXT,
                assigner TEXT,
                assignee TEXT,
                isCompleted INTEGER NOT NULL CHECK (isCompleted IN (0, 1)),
                isApprovedByApprover1 INTEGER NOT NULL CHECK (isApprovedByApprover1 IN (0, 1)),
                isApprovedByApprover2 INTEGER NOT NULL CHECK (isApprovedByApprover2 IN (0, 1)),
                isApprovedByApprover3 INTEGER NOT NULL CHECK (isApprovedByApprover3 IN (0, 1)),
                FOREIGN KEY (event) REFERENCES events(id) ON DELETE CASCADE
            );
        `);
    }

    /** Maps a raw tasks row (taskName, 0/1 flags) to the API's Task shape. */
    private mapTaskRow(row: TaskRow): Task {
        return {
            id: row.id,
            name: row.taskName,
            event: row.event,
            dueDate: row.dueDate,
            description: row.description,
            comment: row.comment,
            approver1: row.approver1,
            approver2: row.approver2,
            approver3: row.approver3,
            assigner: row.assigner,
            assignee: row.assignee,
            isCompleted: !!row.isCompleted,
            isApprovedByApprover1: !!row.isApprovedByApprover1,
            isApprovedByApprover2: !!row.isApprovedByApprover2,
            isApprovedByApprover3: !!row.isApprovedByApprover3,
        };
    }

    /** Returns true when an event with this id exists. */
    public eventExists(eventId: string): boolean {
        return !!this.db.prepare('SELECT 1 FROM events WHERE id = ?').get(eventId);
    }

    /**
     * Adds a new task to the database. An id is generated when none is given.
     * @returns A tuple containing the status code and a message.
     */
    public addTask(task: Partial<Task>): [number, string] {
        const sqlQuery = `
            INSERT INTO tasks (id, taskName, event, dueDate, description, comment, approver1, approver2, approver3, assigner, assignee, isCompleted, isApprovedByApprover1, isApprovedByApprover2, isApprovedByApprover3)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        const id = task.id || uuidv4();
        try {
            this.db.prepare(sqlQuery).run(
                id, orNull(task.name), orNull(task.event), orNull(task.dueDate),
                orNull(task.description), orNull(task.comment),
                orNull(task.approver1), orNull(task.approver2), orNull(task.approver3),
                orNull(task.assigner), orNull(task.assignee),
                toSqlBool(task.isCompleted) ?? 0,
                toSqlBool(task.isApprovedByApprover1) ?? 0,
                toSqlBool(task.isApprovedByApprover2) ?? 0,
                toSqlBool(task.isApprovedByApprover3) ?? 0
            );
            return [201, id];
        } catch (error) {
            if (sqliteCode(error) === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
                return [409, `Task ${id} already exists.`];
            }
            console.error('Error inserting task:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    /**
     * Retrieves a task from the database.
     * @returns A tuple containing the status code and the task object or an error message.
     */
    public getTask(id: string): [number, Task | string] {
        try {
            const row = this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
            if (!row) {
                return [404, 'Task not found'];
            }
            return [200, this.mapTaskRow(row)];
        } catch (error) {
            console.error('Error getting task:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    /**
     * Retrieves all tasks from the database.
     * @returns A tuple containing the status code and an array of tasks or an error message.
     */
    public getAllTasks(): [number, Task[] | string] {
        try {
            const rows = this.db.prepare('SELECT * FROM tasks').all() as TaskRow[];
            return [200, rows.map(row => this.mapTaskRow(row))];
        } catch (error) {
            console.error('Error getting all tasks:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    /**
     * Edits an existing task. Fields left out of newTask keep their current value.
     * @returns A tuple containing the status code and a message.
     */
    public editTask(taskId: string, newTask: Partial<Task>): [number, string] {
        const sqlQuery = `
            UPDATE tasks
            SET taskName = COALESCE(?, taskName),
                event = COALESCE(?, event),
                dueDate = COALESCE(?, dueDate),
                description = COALESCE(?, description),
                comment = COALESCE(?, comment),
                approver1 = COALESCE(?, approver1),
                approver2 = COALESCE(?, approver2),
                approver3 = COALESCE(?, approver3),
                assigner = COALESCE(?, assigner),
                assignee = COALESCE(?, assignee),
                isCompleted = COALESCE(?, isCompleted),
                isApprovedByApprover1 = COALESCE(?, isApprovedByApprover1),
                isApprovedByApprover2 = COALESCE(?, isApprovedByApprover2),
                isApprovedByApprover3 = COALESCE(?, isApprovedByApprover3)
            WHERE id = ?
        `;
        try {
            const result = this.db.prepare(sqlQuery).run(
                orNull(newTask.name), orNull(newTask.event), orNull(newTask.dueDate),
                orNull(newTask.description), orNull(newTask.comment),
                orNull(newTask.approver1), orNull(newTask.approver2), orNull(newTask.approver3),
                orNull(newTask.assigner), orNull(newTask.assignee),
                toSqlBool(newTask.isCompleted), toSqlBool(newTask.isApprovedByApprover1),
                toSqlBool(newTask.isApprovedByApprover2), toSqlBool(newTask.isApprovedByApprover3),
                taskId
            );
            if (result.changes === 0) {
                return [404, `Task ${taskId} not found.`];
            }
            return [200, `Task ${taskId} updated.`];
        } catch (error) {
            console.error('Error updating task:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    /**
     * Deletes a task from the database.
     * @param taskId - The id of the task to delete.
     * @returns A tuple containing the status code and a message.
     */
    public deleteTask(taskId: string): [number, string] {
        const sqlQuery = `
            DELETE FROM tasks
            WHERE id = ?
        `;
        try {
            const stmt = this.db.prepare(sqlQuery);
            const result = stmt.run(taskId);
            if (result.changes === 0) {
                return [404, `Task ${taskId} not found.`];
            }
            console.log(`Task ${taskId} deleted successfully.`);
            return [200, `Task ${taskId} deleted.`];
        } catch (error) {
            console.error('Error deleting task:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }


    /**
     * Retrieves all tasks with their ID, name, and isCompleted status.
     * @returns A tuple containing the status code and an array of tasks or an error message.
     */
    public getAllTasksNamesAndStatus(): [number, { id: string, name: string, isCompleted: boolean }[] | string] {
        try {
            const stmt = this.db.prepare(`
                SELECT id, taskName, isCompleted
                FROM tasks
            `);
            const rows = stmt.all() as { id: string, taskName: string, isCompleted: number }[];
            const tasks = rows.map(row => ({
                id: row.id,
                name: row.taskName,
                isCompleted: row.isCompleted === 1, // Convert SQLite INTEGER to boolean
            }));
            return [200, tasks];
        } catch (error) {
            console.error('Error fetching tasks:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }


    /**
     * Adds a new event to the database.
     * @param event - The event object containing event details (excluding id, hasGeneratedList, and listId).
     * @returns A tuple containing the status code and a message.
     */
    public addEvent(event: Omit<Event, 'id' | 'hasGeneratedList' | 'listId'>): [number, string] {
        const sqlQuery = `
        INSERT INTO events (id, title, date, owner, typeOfCancer, description, region, particularTopic, hasGeneratedList, listId)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
        try {
            const generatedId = uuidv4();
            const hasGeneratedList = 0;
            const listId = null;
            const stmt = this.db.prepare(sqlQuery);
            stmt.run(
                generatedId, orNull(event.title), orNull(event.date), orNull(event.owner),
                orNull(event.typeOfCancer), orNull(event.description), orNull(event.region),
                orNull(event.particularTopic), hasGeneratedList, listId
            );
            return [201, generatedId];
        } catch (error) {
            if (sqliteCode(error) === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
                console.error('Error inserting event:', (error as Error).message);
                return [409, `Event ${event.title} already exists.`];
            }
            console.error('Error inserting event:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    /**
     * Retrieves an event from the database.
     * @param eventId - The ID of the event to retrieve.
     * @returns A tuple containing the status code and the event object or an error message.
     */
    public getEvent(eventId: string): [number, Event | string] {
        try {
            const stmt = this.db.prepare(`
                SELECT *
                FROM events
                WHERE id = ?
            `);
            const event = stmt.get(eventId) as Event | undefined;
            if (!event) {
                return [404, 'Event not found'];
            }

            const resultingEvent: Event = {
                id: event.id,
                title: event.title,
                date: event.date,
                owner: event.owner,
                typeOfCancer: event.typeOfCancer,
                description: event.description,
                region: event.region,
                particularTopic: event.particularTopic,
                hasGeneratedList: !!event.hasGeneratedList,
                listId: event.listId
            };

            return [200, resultingEvent];
        } catch (error) {
            console.error('Error getting event:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    /**
     * Retrieves all events from the database.
     * @returns A tuple containing the status code and an array of events or an error message.
     */
    public getAllEvents(): [number, Event[] | string] {
        try {
            const stmt = this.db.prepare(`
                SELECT *
                FROM events
            `);
            const events = stmt.all() as Event[];
            return [200, events.map(event => ({
                id: event.id,
                title: event.title,
                date: event.date,
                owner: event.owner,
                typeOfCancer: event.typeOfCancer,
                description: event.description,
                region: event.region,
                particularTopic: event.particularTopic,
                hasGeneratedList: !!event.hasGeneratedList,
                listId: event.listId
            }))];
        } catch (error) {
            console.error('Error getting all events:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    /**
     * Updates an existing event in the database.
     * @param eventId - The ID of the event to update.
     * @param newEvent - The new event data to update.
     * @returns A tuple containing the status code and a message.
     */
    public editEvent(eventId: string, newEvent: Partial<Event>): [number, string] {
        const sqlQuery = `
            UPDATE events
            SET title = COALESCE(?, title),
                date = COALESCE(?, date),
                owner = COALESCE(?, owner),
                typeOfCancer = COALESCE(?, typeOfCancer),
                description = COALESCE(?, description),
                region = COALESCE(?, region),
                particularTopic = COALESCE(?, particularTopic),
                hasGeneratedList = COALESCE(?, hasGeneratedList),
                listId = COALESCE(?, listId)
            WHERE id = ?
        `;
        try {
            const stmt = this.db.prepare(sqlQuery);
            // Fields left out of newEvent keep their value: undefined binds as NULL,
            // so COALESCE falls back to the current column.
            const result = stmt.run(
                orNull(newEvent.title), orNull(newEvent.date), orNull(newEvent.owner),
                orNull(newEvent.typeOfCancer), orNull(newEvent.description),
                orNull(newEvent.region), orNull(newEvent.particularTopic),
                toSqlBool(newEvent.hasGeneratedList), orNull(newEvent.listId), eventId
            );
            if (result.changes === 0) {
                return [404, `Event ${eventId} not found.`];
            }
            return [200, `Event ${eventId} updated.`];
        } catch (error) {
            console.error('Error updating event:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    /**
     * Deletes an event from the database.
     * @param eventId - The ID of the event to delete.
     * @returns A tuple containing the status code and a message.
     */
    public deleteEvent(eventId: string): [number, string] {
        const sqlQuery = `
            DELETE FROM events
            WHERE id = ?
        `;
        try {
            const stmt = this.db.prepare(sqlQuery);
            const result = stmt.run(eventId);
            if (result.changes === 0) {
                return [404, `Event ${eventId} not found.`];
            }
            console.log(`Event ${eventId} deleted successfully.`);
            return [200, `Event ${eventId} deleted.`];
        } catch (error) {
            console.error('Error deleting event:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    /**
     * Retrieves all event names and their corresponding IDs from the database.
     * @returns A tuple containing the status code and an array of events or an error message.
     */
    public getAllEventsNamesAndIds(): [number, { id: string, title: string }[] | string] {
        try {
            const stmt = this.db.prepare(`
                SELECT id, title
                FROM events
            `);
            const rows = stmt.all() as { id: string, title: string }[];
            const events = rows.map(row => ({ id: row.id, title: row.title }));
            return [200, events];
        } catch (error) {
            console.error('Error getting events:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    /**
     * Retrieves all events with their ID, title, and hasGeneratedList status.
     * @returns A tuple containing the status code and an array of events or an error message.
     */
    public getAllEventSummaries(): [number, { id: string, title: string, hasGeneratedList: boolean }[] | string] {
        try {
            const stmt = this.db.prepare(`
                SELECT id, title, hasGeneratedList
                FROM events
            `);
            const rows = stmt.all() as { id: string, title: string, hasGeneratedList: number }[];;
            const events = rows.map(row => ({
                id: row.id,
                title: row.title,
                hasGeneratedList: row.hasGeneratedList === 1, // Convert SQLite INTEGER to boolean
            }));
            return [200, events];
        } catch (error) {
            console.error('Error fetching events:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    public insertDonor(donor: Donor): void {
        const stmt = this.db.prepare(`
            INSERT OR IGNORE INTO donors (
                donorId, pmm, smm, vmm, exclude, deceased, first_name, nick_name, last_name, 
                organization_name, total_donations, total_pledge, largest_gift, largest_gift_appeal, 
                first_gift_date, last_gift_date, last_gift_amount, last_gift_request, last_gift_appeal, 
                address_line1, address_line2, city, contact_phone_type, phone_restrictions, email_restrictions, 
                communication_restrictions, subscription_events_in_person, subscription_events_magazine, 
                communication_preference, cancer_type
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )
        `);
        
        stmt.run(
            donor.donorId, orNull(donor.pmm), orNull(donor.smm), orNull(donor.vmm), orNull(donor.exclude), orNull(donor.deceased), orNull(donor.first_name), 
            orNull(donor.nick_name), orNull(donor.last_name), orNull(donor.organization_name), orNull(donor.total_donations), orNull(donor.total_pledge), 
            orNull(donor.largest_gift), orNull(donor.largest_gift_appeal), orNull(donor.first_gift_date), orNull(donor.last_gift_date), 
            orNull(donor.last_gift_amount), orNull(donor.last_gift_request), orNull(donor.last_gift_appeal), orNull(donor.address_line1), 
            orNull(donor.address_line2), orNull(donor.city), orNull(donor.contact_phone_type), orNull(donor.phone_restrictions), 
            orNull(donor.email_restrictions), orNull(donor.communication_restrictions), orNull(donor.subscription_events_in_person), 
            orNull(donor.subscription_events_magazine), orNull(donor.communication_preference), orNull(donor.cancer_type)
        );
    }

    public insertList(listId: string): void {
        const stmt = this.db.prepare(`
            INSERT OR IGNORE INTO lists (listId, generateDate, eventName, description)
            VALUES (?, ?, ?, ?)
        `);
        stmt.run(listId, "", "", "");
    }

    public linkDonorToList(listId: string, donorId: string): void {
        const stmt = this.db.prepare(`
            INSERT OR IGNORE INTO listDonor (listId, donorId)
            VALUES (?, ?)
        `);
        stmt.run(listId, donorId);
    }

    /** Column order used when an imported list has no headers. */
    private static readonly DONOR_COLUMNS: (keyof Donor)[] = [
        'pmm', 'smm', 'vmm', 'exclude', 'deceased', 'first_name', 'nick_name', 'last_name',
        'organization_name', 'total_donations', 'total_pledge', 'largest_gift', 'largest_gift_appeal',
        'first_gift_date', 'last_gift_date', 'last_gift_amount', 'last_gift_request', 'last_gift_appeal',
        'address_line1', 'address_line2', 'city', 'contact_phone_type', 'phone_restrictions',
        'email_restrictions', 'communication_restrictions', 'subscription_events_in_person',
        'subscription_events_magazine', 'communication_preference', 'cancer_type',
    ];

    /**
     * Imports a list of contacts: creates the list (if new), inserts every row as a donor
     * and links it to the list, all in one transaction.
     * @param headers - Column names for each row. Unknown names are ignored; when empty,
     *                  rows are read in DONOR_COLUMNS order.
     * @returns The number of donors imported.
     */
    public importDonorList(listId: string, headers: string[], rows: unknown[][]): number {
        const columns = headers.length > 0 ? headers : SQLiteContainer.DONOR_COLUMNS as string[];
        const known = new Set<string>(SQLiteContainer.DONOR_COLUMNS as string[]);
        return this.db.transaction(() => {
            this.insertList(listId);
            for (const values of rows) {
                const donor: Donor = { donorId: uuidv4() };
                columns.forEach((column, index) => {
                    if (known.has(column) && index < values.length) {
                        (donor as unknown as Record<string, unknown>)[column] = values[index];
                    }
                });
                this.insertDonor(donor);
                this.linkDonorToList(listId, donor.donorId);
            }
            return rows.length;
        })();
    }

    public getDonorsForEvent(eventId: string): Donor[] {
        const stmt = this.db.prepare(`
            SELECT donors.*
            FROM donors
            JOIN listDonor ON donors.donorId = listDonor.donorId
            WHERE listDonor.listId = (SELECT listId FROM events WHERE id = ?)
        `);
        return stmt.all(eventId) as Donor[];  // Return all donors for the event's list
    }
    
    
    public getList(listId: string): [number, List | string] {
        try {
            const stmt = this.db.prepare(`
                SELECT *
                FROM lists
                WHERE listId = ?
            `);
            const list = stmt.get(listId) as List | undefined;
            if (!list) {
                return [404, 'List not found'];
            }

            const resultingList: List = {
                listId: list.listId,
                generateDate: list.generateDate,
                eventName: list.eventName,
                description: list.description
            };

            return [200, resultingList];
        } catch (error) {
            console.error('Error getting list:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    public getAllLists(): [number, List[] | string] {
        try {
            const stmt = this.db.prepare(`
                SELECT *
                FROM lists
            `);
            const lists = stmt.all() as List[];
            return [200, lists.map(list => ({
                listId: list.listId,
                generateDate: list.generateDate,
                eventName: list.eventName,
                description: list.description
            }))];
        } catch (error) {
            console.error('Error getting all lists:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

    /**
     * Builds a contact list for an event from the donors table and attaches it to the event.
     *
     * Filtering:
     * - region: donors.city must match one of `criteria.regions`, or the event's region when
     *   no regions are given (case-insensitive). No region filter when both are empty.
     * - cancer type: donors.cancer_type must match one of `criteria.cancerTypes`, when given.
     * - donors flagged exclude = 'yes' or deceased = 'yes' are always left out.
     * - `criteria.limit` caps the list size, largest total_donations first.
     *
     * Runs in one transaction: creates the list, links the matched donors, sets the event's
     * hasGeneratedList and listId, and removes the event's previously generated list.
     * @returns [404, message] when the event does not exist, otherwise [201, GeneratedList].
     */
    public generateList(eventId: string, criteria: ListCriteria = {}): [number, GeneratedList | string] {
        const row = this.db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as EventRow | undefined;
        if (!row) {
            return [404, `Event ${eventId} not found.`];
        }

        const clean = (values: unknown): string[] =>
            Array.isArray(values)
                ? values.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map(v => v.trim())
                : [];
        const bodyRegions = clean(criteria.regions);
        const regions = bodyRegions.length > 0 ? bodyRegions : clean([row.region]);
        const cancerTypes = clean(criteria.cancerTypes);
        const limit = Number.isInteger(criteria.limit) && (criteria.limit as number) > 0
            ? (criteria.limit as number)
            : null;

        const where = [
            "LOWER(COALESCE(exclude, '')) <> 'yes'",
            "LOWER(COALESCE(deceased, '')) <> 'yes'",
        ];
        const params: (string | number)[] = [];
        if (regions.length > 0) {
            where.push(`LOWER(TRIM(city)) IN (${regions.map(() => 'LOWER(?)').join(', ')})`);
            params.push(...regions);
        }
        if (cancerTypes.length > 0) {
            where.push(`LOWER(TRIM(cancer_type)) IN (${cancerTypes.map(() => 'LOWER(?)').join(', ')})`);
            params.push(...cancerTypes);
        }
        let sql = `SELECT * FROM donors WHERE ${where.join(' AND ')}
                   ORDER BY COALESCE(total_donations, 0) DESC, last_name, first_name`;
        if (limit !== null) {
            sql += ' LIMIT ?';
            params.push(limit);
        }

        const listId = uuidv4();
        const list: List = {
            listId,
            generateDate: new Date().toISOString(),
            eventName: row.title,
            description: [
                regions.length > 0 ? `Regions: ${regions.join(', ')}` : 'Regions: all',
                cancerTypes.length > 0 ? `Cancer types: ${cancerTypes.join(', ')}` : null,
                limit !== null ? `Limit: ${limit}` : null,
            ].filter(Boolean).join('; '),
        };

        try {
            const donors = this.db.transaction(() => {
                const matched = this.db.prepare(sql).all(...params) as Donor[];
                this.db.prepare('INSERT INTO lists (listId, generateDate, eventName, description) VALUES (?, ?, ?, ?)')
                    .run(list.listId, list.generateDate, list.eventName, list.description);
                const link = this.db.prepare('INSERT INTO listDonor (listId, donorId) VALUES (?, ?)');
                for (const donor of matched) {
                    link.run(listId, donor.donorId);
                }
                this.db.prepare('UPDATE events SET hasGeneratedList = 1, listId = ? WHERE id = ?').run(listId, eventId);
                // Drop the previous list only after the event points at the new one:
                // events.listId cascades on delete, so deleting it first would delete the event.
                if (row.listId) {
                    this.db.prepare('DELETE FROM lists WHERE listId = ?').run(row.listId);
                }
                return matched;
            })();

            return [201, {
                list,
                eventId,
                criteria: { regions, cancerTypes, limit },
                count: donors.length,
                donors,
            }];
        } catch (error) {
            console.error('Error generating list:', (error as Error).message);
            return [500, `An error occurred: ${(error as Error).message}`];
        }
    }

}

export default SQLiteContainer;