import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Divider, Grid2, List, Paper, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import TaskListItem from '../Components/TaskListItem';
import TaskForm from '../Components/TaskForm';
import ListDetailsField from '../Components/ListDetailsField';
import { boxStyle, buttonStyle, colors } from '../Utils/Style';
import { errorMessage } from '../Utils/options';
import { useStore } from '../store';
import type { Task as TaskModel, TaskInput } from '../Types/types';

interface TaskProps {
    selectedTaskId: string | null;
}

type Mode = { kind: 'view' } | { kind: 'create' } | { kind: 'edit'; task: TaskModel };

/** Status line: completed, or who has approved and who is still pending. */
export function getApprovalMessage(task: TaskModel): string | null {
    if (task.isCompleted) {
        return 'Task Completed';
    }
    const slots = [
        [task.approver1, task.isApprovedByApprover1],
        [task.approver2, task.isApprovedByApprover2],
        [task.approver3, task.isApprovedByApprover3],
    ] as const;
    const approved = slots.filter(([name, ok]) => name && ok).map(([name]) => name);
    const pending = slots.filter(([name, ok]) => name && !ok).map(([name]) => name);

    const waiting = pending.length > 0 ? `Waiting for approval from ${pending.join(', ')}.` : '';
    if (approved.length > 0) {
        return `Approved by ${approved.join(', ')}.${waiting ? ` ${waiting}` : ''}`;
    }
    return waiting || null;
}

const Task: React.FC<TaskProps> = ({ selectedTaskId }) => {
    const { tasks, tasksError, events, reloadTasks, reloadEvents, createTask, updateTask, deleteTask } = useStore();
    const [selectedId, setSelectedId] = useState<string | null>(selectedTaskId);
    const [mode, setMode] = useState<Mode>({ kind: 'view' });
    const [actionError, setActionError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        reloadTasks();
        reloadEvents();
    }, [reloadTasks, reloadEvents]);

    const selectedTask = tasks.find(t => t.id === selectedId) ?? null;
    const eventTitle = (eventId: string) => events.find(e => e.id === eventId)?.title ?? eventId;

    const handleSelect = (task: TaskModel) => {
        setSelectedId(task.id);
        setMode({ kind: 'view' });
        setActionError(null);
    };

    const handleSubmit = async (input: TaskInput) => {
        if (mode.kind === 'edit') {
            await updateTask(mode.task.id, input);
            setSelectedId(mode.task.id);
        } else {
            setSelectedId(await createTask(input));
        }
        setMode({ kind: 'view' });
    };

    const handleCancel = () => {
        if (window.confirm('Are you sure you want to cancel? All unsaved changes will be lost.')) {
            setMode({ kind: 'view' });
        }
    };

    const run = async (action: () => Promise<void>, failure: string) => {
        setBusy(true);
        setActionError(null);
        try {
            await action();
        } catch (error) {
            setActionError(`${failure}: ${errorMessage(error)}`);
        } finally {
            setBusy(false);
        }
    };

    const handleDelete = () => {
        if (!selectedTask) return;
        run(async () => {
            await deleteTask(selectedTask.id);
            setSelectedId(null);
        }, 'Could not delete the task');
    };

    const handleToggleCompleted = () => {
        if (!selectedTask) return;
        run(
            () => updateTask(selectedTask.id, { isCompleted: !selectedTask.isCompleted }),
            'Could not update the task'
        );
    };

    const heading = mode.kind === 'create' ? 'Create Task' : mode.kind === 'edit' ? 'Edit Task' : 'Task Details';

    return (
        <Box p={2}>
            {tasksError && <Alert severity="error" sx={{ mb: 2 }}>{tasksError}</Alert>}
            <Grid2 container spacing={2}>
                {/* Left Panel - Tasks List */}
                <Grid2 size={3}>
                    <Typography variant="h4" gutterBottom>Tasks</Typography>
                    <Paper sx={{ height: '435px', overflow: 'auto' }}>
                        <List aria-label="Tasks">
                            {tasks.length === 0 && (
                                <Typography color="textSecondary" sx={{ p: 2 }}>No tasks yet</Typography>
                            )}
                            {tasks.map(task => (
                                <TaskListItem
                                    key={task.id}
                                    task={task}
                                    isSelected={selectedId === task.id}
                                    onSelect={handleSelect}
                                />
                            ))}
                        </List>
                    </Paper>
                    <Button
                        variant="contained"
                        onClick={() => { setMode({ kind: 'create' }); setActionError(null); }}
                        fullWidth
                        sx={{ mt: 5, backgroundColor: colors.primary, ':focus': { outline: 'none' } }}
                    >
                        Create
                    </Button>
                </Grid2>

                {/* Right Panel - Task Details */}
                <Grid2 size={9}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                        <Typography variant="h4">{heading}</Typography>
                        {selectedTask && mode.kind === 'view' && (
                            <Button
                                variant="contained"
                                color="error"
                                onClick={handleDelete}
                                disabled={busy}
                                aria-label="Delete task"
                                sx={{ ml: 2 }}
                            >
                                <DeleteIcon />
                            </Button>
                        )}
                    </Box>
                    {actionError && <Alert severity="error" sx={{ mb: 2 }}>{actionError}</Alert>}
                    <Paper sx={{ p: 2, minHeight: '400px', overflow: 'auto' }}>
                        {mode.kind !== 'view' ? (
                            <TaskForm
                                key={mode.kind === 'edit' ? mode.task.id : 'new'}
                                initialTask={mode.kind === 'edit' ? mode.task : undefined}
                                events={events}
                                onSubmit={handleSubmit}
                                onCancel={handleCancel}
                            />
                        ) : selectedTask ? (
                            <Box>
                                {/* Status Bar */}
                                <Box sx={{ backgroundColor: colors.secondaryBackground, padding: 1, mb: 2, borderRadius: 2 }}>
                                    <Typography role="status" sx={{ color: 'green', fontWeight: 'bold', mb: 1 }}>
                                        {getApprovalMessage(selectedTask)}
                                    </Typography>
                                </Box>

                                {/* Task Details */}
                                <ListDetailsField label="Name" value={selectedTask.name} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Event" value={eventTitle(selectedTask.event)} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Due Date" value={selectedTask.dueDate || ''} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Description" value={selectedTask.description || ''} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Comment" value={selectedTask.comment || ''} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Assignee" value={selectedTask.assignee || ''} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Approver 1" value={selectedTask.approver1 || ''} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Approver 2" value={selectedTask.approver2 || ''} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Approver 3" value={selectedTask.approver3 || ''} />
                            </Box>
                        ) : (
                            <Typography color="textSecondary" sx={{ textAlign: 'center', mt: 4 }}>Select a task to view details</Typography>
                        )}
                    </Paper>
                    {mode.kind === 'view' && selectedTask && (
                        <Box sx={boxStyle}>
                            <Button
                                variant="contained"
                                onClick={() => { setMode({ kind: 'edit', task: selectedTask }); setActionError(null); }}
                                sx={buttonStyle}
                            >
                                Edit
                            </Button>
                            <Button variant="contained" onClick={handleToggleCompleted} disabled={busy} sx={buttonStyle}>
                                {selectedTask.isCompleted ? 'Mark Incomplete' : 'Mark Completed'}
                            </Button>
                        </Box>
                    )}
                </Grid2>
            </Grid2>
        </Box>
    );
};

export default Task;
