import React, { useState } from 'react';
import { Alert, Box, Button, FormControl, FormHelperText, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import dayjs from 'dayjs';
import type { Event, TaskInput } from '../Types/types';
import { errorMessage } from '../Utils/options';

export const EMPTY_TASK: TaskInput = {
    name: '',
    event: '',
    dueDate: '',
    description: '',
    comment: '',
    approver1: '',
    approver2: '',
    approver3: '',
    assigner: '',
    assignee: '',
    isCompleted: false,
    isApprovedByApprover1: false,
    isApprovedByApprover2: false,
    isApprovedByApprover3: false,
};

type TaskField = 'name' | 'event' | 'dueDate' | 'description' | 'comment' | 'approver1' | 'approver2' | 'approver3' | 'assignee';
type Errors = Partial<Record<TaskField, string>>;

const REQUIRED: { field: TaskField; label: string }[] = [
    { field: 'name', label: 'Task name' },
    { field: 'event', label: 'Event' },
    { field: 'dueDate', label: 'Due date' },
    { field: 'description', label: 'Description' },
    { field: 'approver1', label: 'Approver 1' },
    { field: 'assignee', label: 'Assignee' },
];

/**
 * Returns an error message per invalid field; empty when the task is valid.
 * @param today - "YYYY-MM-DD"; due dates before it are rejected.
 */
export function validateTask(task: TaskInput, today: string = dayjs().format('YYYY-MM-DD')): Errors {
    const errors: Errors = {};
    for (const { field, label } of REQUIRED) {
        if (!String(task[field] ?? '').trim()) {
            errors[field] = `${label} is required.`;
        }
    }
    if (task.dueDate && !errors.dueDate) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(task.dueDate) || !dayjs(task.dueDate).isValid()) {
            errors.dueDate = 'Use the format YYYY-MM-DD.';
        } else if (task.dueDate < today) {
            errors.dueDate = 'The due date cannot be in the past.';
        }
    }
    return errors;
}

interface TaskFormProps {
    /** Task to edit; leave out to create a new one. */
    initialTask?: Partial<TaskInput>;
    /** Events the task can belong to. */
    events: Event[];
    /** Saves the task. Reject to show the error in the form. */
    onSubmit: (task: TaskInput) => Promise<void>;
    onCancel: () => void;
}

const TaskForm: React.FC<TaskFormProps> = ({ initialTask, events, onSubmit, onCancel }) => {
    const [task, setTask] = useState<TaskInput>({ ...EMPTY_TASK, ...withoutNulls(initialTask) });
    const [errors, setErrors] = useState<Errors>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const update = (field: TaskField, value: string) => {
        setTask(prev => ({ ...prev, [field]: value }));
        setErrors(prev => ({ ...prev, [field]: undefined }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const found = validateTask(task);
        setErrors(found);
        if (Object.keys(found).length > 0) {
            return;
        }
        setSaving(true);
        setSubmitError(null);
        try {
            await onSubmit(task);
        } catch (error) {
            setSubmitError(`Could not save the task: ${errorMessage(error)}`);
        } finally {
            setSaving(false);
        }
    };

    const field = (name: TaskField, label: string, required = false) => (
        <TextField
            label={label}
            required={required}
            value={task[name]}
            onChange={e => update(name, e.target.value)}
            error={!!errors[name]}
            helperText={errors[name]}
            fullWidth
            margin="normal"
        />
    );

    return (
        <Box component="form" noValidate onSubmit={handleSubmit} aria-label="Task form">
            {submitError && <Alert severity="error" sx={{ mb: 1 }}>{submitError}</Alert>}
            {field('name', 'Task Name', true)}
            <FormControl fullWidth margin="normal" required error={!!errors.event}>
                <InputLabel id="task-event">Event</InputLabel>
                <Select
                    labelId="task-event"
                    label="Event"
                    value={task.event}
                    onChange={e => update('event', e.target.value)}
                >
                    {events.map(event => (
                        <MenuItem key={event.id} value={event.id}>{event.title}</MenuItem>
                    ))}
                </Select>
                {errors.event && <FormHelperText>{errors.event}</FormHelperText>}
            </FormControl>
            {field('dueDate', 'Due Date (YYYY-MM-DD)', true)}
            {field('description', 'Description', true)}
            {field('comment', 'Comment')}
            {field('approver1', 'Approver 1', true)}
            {field('approver2', 'Approver 2')}
            {field('approver3', 'Approver 3')}
            {field('assignee', 'Assign to', true)}
            <Box sx={{ mt: 2 }}>
                <Button type="submit" variant="contained" disabled={saving} sx={{ mr: 2 }}>Save</Button>
                <Button variant="contained" onClick={onCancel} disabled={saving}>Cancel</Button>
            </Box>
        </Box>
    );
};

/** The API returns null for empty columns; the form needs ''. */
function withoutNulls(task?: Partial<TaskInput>): Partial<TaskInput> {
    if (!task) return {};
    return Object.fromEntries(
        Object.entries(task).filter(([key]) => key in EMPTY_TASK).map(([key, value]) => [key, value ?? ''])
    ) as Partial<TaskInput>;
}

export default TaskForm;
