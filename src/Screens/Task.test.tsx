import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Task, { getApprovalMessage } from './Task';
import { httpRequest } from '../http';
import { apiError, fakeApi, makeEvent, makeTask } from '../test/fixtures';
import { chooseOption } from '../test/ui';
import type { Task as TaskModel } from '../Types/types';

const http = vi.mocked(httpRequest) as unknown as Record<'get' | 'post' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

describe('getApprovalMessage', () => {
    it('describes completion, approvals and pending approvers', () => {
        expect(getApprovalMessage(makeTask({ isCompleted: true }))).toBe('Task Completed');
        expect(getApprovalMessage(makeTask())).toBe('Waiting for approval from Sam.');
        expect(getApprovalMessage(makeTask({ approver2: 'Lee', isApprovedByApprover1: true })))
            .toBe('Approved by Sam. Waiting for approval from Lee.');
        expect(getApprovalMessage(makeTask({ isApprovedByApprover1: true }))).toBe('Approved by Sam.');
        expect(getApprovalMessage(makeTask({ approver1: '' }))).toBeNull();
    });
});

describe('Task screen', () => {
    let tasks: TaskModel[];

    beforeEach(() => {
        tasks = [makeTask(), makeTask({ id: 't2', name: 'Send invites', isCompleted: true })];
        fakeApi(http, {
            'GET /tasks': () => tasks,
            'GET /events': [makeEvent()],
        });
        http.put.mockImplementation(async (url: string, body: Partial<TaskModel>) => {
            const id = url.split('/').pop();
            tasks = tasks.map(t => (t.id === id ? { ...t, ...body } : t));
            return { data: {} };
        });
    });

    const taskList = () => screen.getByRole('list', { name: 'Tasks' });

    it('renders the task list with completion status', async () => {
        render(<Task selectedTaskId={null} />);
        expect(await within(taskList()).findByText('Book venue')).toBeInTheDocument();
        expect(within(taskList()).getByText('Send invites')).toBeInTheDocument();
        expect(within(taskList()).getByTitle('Completed')).toBeInTheDocument();
        expect(within(taskList()).getByTitle('Not completed')).toBeInTheDocument();
        expect(screen.getByText('Select a task to view details')).toBeInTheDocument();
    });

    it('shows details, with the event title, for the task clicked', async () => {
        const user = userEvent.setup();
        render(<Task selectedTaskId={null} />);
        await user.click(await within(taskList()).findByText('Book venue'));
        expect(screen.getByRole('status')).toHaveTextContent('Waiting for approval from Sam.');
        expect(screen.getByText('Spring Gala')).toBeInTheDocument();
        expect(screen.getByText('Find a hall')).toBeInTheDocument();
    });

    it('shows an empty state and a load error', async () => {
        fakeApi(http, { 'GET /tasks': () => { throw apiError('db down'); }, 'GET /events': [] });
        render(<Task selectedTaskId={null} />);
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not load tasks: db down');
        expect(screen.getByText('No tasks yet')).toBeInTheDocument();
    });

    it('toggles completion', async () => {
        const user = userEvent.setup();
        render(<Task selectedTaskId="t1" />);

        await user.click(await screen.findByRole('button', { name: 'Mark Completed' }));
        expect(http.put).toHaveBeenCalledWith('/tasks/t1', { isCompleted: true });
        expect(await screen.findByRole('button', { name: 'Mark Incomplete' })).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('Task Completed');

        await user.click(screen.getByRole('button', { name: 'Mark Incomplete' }));
        expect(http.put).toHaveBeenLastCalledWith('/tasks/t1', { isCompleted: false });
        expect(await screen.findByRole('button', { name: 'Mark Completed' })).toBeInTheDocument();
    });

    it('shows an error when toggling fails', async () => {
        const user = userEvent.setup();
        http.put.mockRejectedValue(apiError('Task t1 not found.', 404));
        render(<Task selectedTaskId="t1" />);
        await user.click(await screen.findByRole('button', { name: 'Mark Completed' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not update the task: Task t1 not found.');
    });

    it('creates a task', async () => {
        const user = userEvent.setup();
        http.post.mockImplementation(async (_url: string, body: TaskModel) => {
            tasks = [...tasks, { ...body, id: 't3' }];
            return { data: { id: 't3' } };
        });
        render(<Task selectedTaskId={null} />);
        await within(taskList()).findByText('Book venue');

        await user.click(screen.getByRole('button', { name: 'Create' }));
        expect(screen.getByRole('heading', { name: 'Create Task' })).toBeInTheDocument();
        await user.type(screen.getByRole('textbox', { name: /task name/i }), 'Order cake');
        await chooseOption(user, /event/i, 'Spring Gala');
        await user.type(screen.getByRole('textbox', { name: /due date/i }), '2099-03-15');
        await user.type(screen.getByRole('textbox', { name: /description/i }), 'Chocolate');
        await user.type(screen.getByRole('textbox', { name: /approver 1/i }), 'Sam');
        await user.type(screen.getByRole('textbox', { name: /assign to/i }), 'Kim');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        expect(http.post).toHaveBeenCalledWith('/tasks', expect.objectContaining({ name: 'Order cake', event: 'e1', assignee: 'Kim' }));
        expect(await screen.findByRole('heading', { name: 'Task Details' })).toBeInTheDocument();
        expect(within(taskList()).getByText('Order cake')).toBeInTheDocument();
        expect(screen.getByText('Chocolate')).toBeInTheDocument();
    });

    it('does not create a task with missing fields', async () => {
        const user = userEvent.setup();
        render(<Task selectedTaskId={null} />);
        await within(taskList()).findByText('Book venue');
        await user.click(screen.getByRole('button', { name: 'Create' }));
        await user.click(screen.getByRole('button', { name: 'Save' }));
        expect(screen.getByText('Task name is required.')).toBeInTheDocument();
        expect(http.post).not.toHaveBeenCalled();
    });

    it('updates a task', async () => {
        const user = userEvent.setup();
        render(<Task selectedTaskId="t1" />);
        await user.click(await screen.findByRole('button', { name: 'Edit' }));
        expect(screen.getByRole('heading', { name: 'Edit Task' })).toBeInTheDocument();

        const description = screen.getByRole('textbox', { name: /description/i });
        await user.clear(description);
        await user.type(description, 'Find a bigger hall');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        expect(http.put).toHaveBeenCalledWith('/tasks/t1', expect.objectContaining({ description: 'Find a bigger hall' }));
        expect(await screen.findByText('Find a bigger hall')).toBeInTheDocument();
    });

    it('asks before discarding edits', async () => {
        const user = userEvent.setup();
        const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
        render(<Task selectedTaskId="t1" />);
        await user.click(await screen.findByRole('button', { name: 'Edit' }));

        await user.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(screen.getByRole('heading', { name: 'Edit Task' })).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(screen.getByRole('heading', { name: 'Task Details' })).toBeInTheDocument();
        expect(confirm).toHaveBeenCalledTimes(2);
    });

    it('deletes a task', async () => {
        const user = userEvent.setup();
        http.delete.mockImplementation(async () => {
            tasks = tasks.filter(t => t.id !== 't1');
            return { data: {} };
        });
        render(<Task selectedTaskId="t1" />);
        await user.click(await screen.findByRole('button', { name: 'Delete task' }));
        expect(http.delete).toHaveBeenCalledWith('/tasks/t1');
        await waitFor(() => expect(within(taskList()).queryByText('Book venue')).not.toBeInTheDocument());
        expect(screen.getByText('Select a task to view details')).toBeInTheDocument();
    });

    it('shows an error when deletion fails', async () => {
        const user = userEvent.setup();
        http.delete.mockRejectedValue(new Error('Network Error'));
        render(<Task selectedTaskId="t1" />);
        await user.click(await screen.findByRole('button', { name: 'Delete task' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete the task: Network Error');
    });
});
