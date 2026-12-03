import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Divider, Grid2, List, Paper, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import { useStore } from '../store';
import { colors } from '../Utils/Style';
import { errorMessage } from '../Utils/options';
import ListDetailsField from '../Components/ListDetailsField';
import EventForm from '../Components/EventForm';
import type { Event as EventModel, EventInput } from '../Types/types';

interface EventProps {
    /** Event to show when the screen opens (e.g. from Home's "Details"). */
    selectedEventId?: string | null;
    navigateToListGenerator: (eventId: string) => void;
}

type Mode = { kind: 'view' } | { kind: 'create' } | { kind: 'edit'; event: EventModel };

const Event: React.FC<EventProps> = ({ selectedEventId = null, navigateToListGenerator }) => {
    const { events, eventsError, reloadEvents, createEvent, updateEvent, deleteEvent, generateList } = useStore();
    const [selectedId, setSelectedId] = useState<string | null>(selectedEventId);
    const [mode, setMode] = useState<Mode>({ kind: 'view' });
    const [actionError, setActionError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        reloadEvents();
    }, [reloadEvents]);

    const selectedEvent = events.find(e => e.id === selectedId) ?? null;

    const handleSelect = (event: EventModel) => {
        setSelectedId(event.id);
        setMode({ kind: 'view' });
        setActionError(null);
    };

    const handleSubmit = async (input: EventInput) => {
        if (mode.kind === 'edit') {
            await updateEvent({ ...mode.event, ...input });
            setSelectedId(mode.event.id);
        } else {
            setSelectedId(await createEvent(input));
        }
        setMode({ kind: 'view' });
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
        if (!selectedEvent) return;
        if (!window.confirm(`Delete "${selectedEvent.title}" and its tasks?`)) return;
        run(async () => {
            await deleteEvent(selectedEvent.id);
            setSelectedId(null);
        }, 'Could not delete the event');
    };

    const handleListButton = () => {
        if (!selectedEvent) return;
        if (selectedEvent.hasGeneratedList) {
            navigateToListGenerator(selectedEvent.id);
            return;
        }
        run(async () => {
            await generateList(selectedEvent.id);
            navigateToListGenerator(selectedEvent.id);
        }, 'Could not generate the list');
    };

    const heading = mode.kind === 'create' ? 'Create Event' : mode.kind === 'edit' ? 'Edit Event' : 'Event Details';

    return (
        <Box width="70vw" margin="auto">
            {eventsError && <Alert severity="error" sx={{ mb: 2 }}>{eventsError}</Alert>}
            <Grid2 container spacing={2}>
                {/* Left Panel: Events List */}
                <Grid2 size={3}>
                    <Typography variant="h4" gutterBottom>Events</Typography>
                    <Paper sx={{ height: '435px', overflow: 'auto', width: '100%' }}>
                        <List aria-label="Events">
                            {events.length === 0 && (
                                <Typography color="textSecondary" sx={{ p: 2 }}>No events yet</Typography>
                            )}
                            {events.map(event => (
                                <Box
                                    key={event.id}
                                    component="li"
                                    role="button"
                                    tabIndex={0}
                                    aria-current={selectedId === event.id}
                                    sx={{
                                        p: 2,
                                        listStyle: 'none',
                                        cursor: 'pointer',
                                        backgroundColor: selectedId === event.id ? colors.primary : 'transparent',
                                    }}
                                    onClick={() => handleSelect(event)}
                                    onKeyDown={e => { if (e.key === 'Enter') handleSelect(event); }}
                                >
                                    <Typography>{event.title}</Typography>
                                </Box>
                            ))}
                        </List>
                    </Paper>
                    <Button
                        variant="contained"
                        fullWidth
                        sx={{ mt: 5, backgroundColor: colors.primary }}
                        onClick={() => { setMode({ kind: 'create' }); setActionError(null); }}
                    >
                        Create
                    </Button>
                </Grid2>

                {/* Right Panel: Event Details or Form */}
                <Grid2 size={9}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                        <Typography variant="h4">{heading}</Typography>
                        {selectedEvent && mode.kind === 'view' && (
                            <Button
                                variant="contained"
                                color="error"
                                onClick={handleDelete}
                                disabled={busy}
                                aria-label="Delete event"
                                sx={{ ml: 2 }}
                            >
                                <DeleteIcon />
                            </Button>
                        )}
                    </Box>
                    {actionError && <Alert severity="error" sx={{ mb: 2 }}>{actionError}</Alert>}
                    <Paper sx={{ p: 2, minHeight: '400px', overflow: 'auto' }}>
                        {mode.kind !== 'view' ? (
                            <EventForm
                                key={mode.kind === 'edit' ? mode.event.id : 'new'}
                                initialEvent={mode.kind === 'edit' ? mode.event : undefined}
                                onSubmit={handleSubmit}
                                onCancel={() => setMode({ kind: 'view' })}
                            />
                        ) : selectedEvent ? (
                            <Box>
                                <Box sx={{ backgroundColor: colors.secondaryBackground, padding: 1, mb: 1, borderRadius: 2 }}>
                                    <Typography
                                        sx={{
                                            color: selectedEvent.hasGeneratedList ? 'green' : 'red',
                                            fontWeight: 'bold',
                                        }}
                                    >
                                        {selectedEvent.hasGeneratedList ? 'List generated' : 'List not generated'}
                                    </Typography>
                                </Box>
                                <ListDetailsField label="Title" value={selectedEvent.title} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Date" value={selectedEvent.date || ''} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Owner" value={selectedEvent.owner || ''} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Type of Cancer" value={selectedEvent.typeOfCancer || ''} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Description" value={selectedEvent.description || ''} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Region" value={selectedEvent.region || ''} />
                                <Divider sx={{ mb: 1 }} />
                                <ListDetailsField label="Particular Topic" value={selectedEvent.particularTopic || ''} />
                            </Box>
                        ) : (
                            <Typography color="textSecondary" sx={{ textAlign: 'center', mt: 4 }}>
                                Select an event to view details
                            </Typography>
                        )}
                    </Paper>
                    {mode.kind === 'view' && selectedEvent && (
                        <Box sx={{ mt: 2 }}>
                            <Button
                                variant="contained"
                                onClick={() => { setMode({ kind: 'edit', event: selectedEvent }); setActionError(null); }}
                                sx={{ mr: 2 }}
                            >
                                Edit
                            </Button>
                            <Button variant="contained" onClick={handleListButton} disabled={busy}>
                                {selectedEvent.hasGeneratedList ? 'View List' : 'Generate List'}
                            </Button>
                        </Box>
                    )}
                </Grid2>
            </Grid2>
        </Box>
    );
};

export default Event;
