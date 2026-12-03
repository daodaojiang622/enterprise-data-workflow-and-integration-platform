import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TaskForm, { EMPTY_TASK, validateTask } from './TaskForm';
import { chooseOption } from '../test/ui';
import { apiError, makeEvent, makeTask } from '../test/fixtures';

const { id: _id, ...validTask } = makeTask();
const events = [makeEvent(), makeEvent({ id: 'e2', title: 'Fun Run' })];

describe('validateTask', () => {
    it('accepts a complete task', () => {
        expect(validateTask(validTask, '2026-01-01')).toEqual({});
    });

    it('requires name, event, due date, description, approver 1 and assignee', () => {
        expect(Object.keys(validateTask(EMPTY_TASK))).toEqual(
            ['name', 'event', 'dueDate', 'description', 'approver1', 'assignee']
        );
    });

    it('rejects a malformed or past due date', () => {
        expect(validateTask({ ...validTask, dueDate: '03/01/2099' }).dueDate).toBe('Use the format YYYY-MM-DD.');
        expect(validateTask({ ...validTask, dueDate: '2026-01-01' }, '2026-06-01').dueDate)
            .toBe('The due date cannot be in the past.');
        expect(validateTask({ ...validTask, dueDate: '2026-06-01' }, '2026-06-01')).toEqual({});
    });
});

describe('TaskForm', () => {
    it('shows validation errors and does not submit', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn();
        render(<TaskForm events={events} onSubmit={onSubmit} onCancel={vi.fn()} />);
        await user.click(screen.getByRole('button', { name: 'Save' }));
        expect(screen.getByText('Task name is required.')).toBeInTheDocument();
        expect(screen.getByText('Event is required.')).toBeInTheDocument();
        expect(screen.getByText('Assignee is required.')).toBeInTheDocument();
        expect(onSubmit).not.toHaveBeenCalled();

        await user.type(screen.getByRole('textbox', { name: /task name/i }), 'x');
        expect(screen.queryByText('Task name is required.')).not.toBeInTheDocument();
    });

    it('submits a new task with the chosen event id', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue(undefined);
        render(<TaskForm events={events} onSubmit={onSubmit} onCancel={vi.fn()} />);

        await user.type(screen.getByRole('textbox', { name: /task name/i }), 'Send invites');
        await chooseOption(user, /event/i, 'Fun Run');
        await user.type(screen.getByRole('textbox', { name: /due date/i }), '2099-02-01');
        await user.type(screen.getByRole('textbox', { name: /description/i }), 'Email everyone');
        await user.type(screen.getByRole('textbox', { name: /comment/i }), 'Use template');
        await user.type(screen.getByRole('textbox', { name: /approver 1/i }), 'Sam');
        await user.type(screen.getByRole('textbox', { name: /approver 2/i }), 'Lee');
        await user.type(screen.getByRole('textbox', { name: /approver 3/i }), 'Max');
        await user.type(screen.getByRole('textbox', { name: /assign to/i }), 'Jo');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        expect(onSubmit).toHaveBeenCalledWith({
            ...EMPTY_TASK,
            name: 'Send invites', event: 'e2', dueDate: '2099-02-01', description: 'Email everyone',
            comment: 'Use template', approver1: 'Sam', approver2: 'Lee', approver3: 'Max', assignee: 'Jo',
        });
    });

    it('edits an existing task, treating nulls from the API as empty', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue(undefined);
        const task = { ...makeTask(), comment: null as unknown as string };
        render(<TaskForm initialTask={task} events={events} onSubmit={onSubmit} onCancel={vi.fn()} />);

        expect(screen.getByRole('textbox', { name: /comment/i })).toHaveValue('');
        await user.type(screen.getByRole('textbox', { name: /comment/i }), 'Booked');
        await user.click(screen.getByRole('button', { name: 'Save' }));
        expect(onSubmit).toHaveBeenCalledWith({ ...validTask, comment: 'Booked' });
    });

    it('shows the server error when saving fails', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockRejectedValue(apiError('Event e9 does not exist.', 400));
        render(<TaskForm initialTask={makeTask()} events={events} onSubmit={onSubmit} onCancel={vi.fn()} />);
        await user.click(screen.getByRole('button', { name: 'Save' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the task: Event e9 does not exist.');
    });
});
