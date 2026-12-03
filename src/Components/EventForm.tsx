import React, { useState } from 'react';
import { Alert, Box, Button, FormControl, FormHelperText, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import dayjs, { Dayjs } from 'dayjs';
import type { EventInput } from '../Types/types';
import { CANCER_TYPES, REGIONS, errorMessage } from '../Utils/options';

const EMPTY_EVENT: EventInput = {
    title: '',
    date: '',
    owner: '',
    typeOfCancer: '',
    description: '',
    region: '',
    particularTopic: '',
};

const REQUIRED: { field: keyof EventInput; label: string }[] = [
    { field: 'title', label: 'Event name' },
    { field: 'date', label: 'Date' },
    { field: 'owner', label: 'Owner' },
    { field: 'typeOfCancer', label: 'Type of cancer' },
    { field: 'description', label: 'Description' },
    { field: 'region', label: 'Region' },
];

type Errors = Partial<Record<keyof EventInput, string>>;

/** Returns an error message per invalid field; empty when the event is valid. */
export function validateEvent(event: EventInput): Errors {
    const errors: Errors = {};
    for (const { field, label } of REQUIRED) {
        if (!String(event[field] ?? '').trim()) {
            errors[field] = `${label} is required.`;
        }
    }
    if (event.date && !(/^\d{4}-\d{2}-\d{2}$/.test(event.date) && dayjs(event.date).isValid())) {
        errors.date = 'Enter a valid date.';
    }
    return errors;
}

interface EventFormProps {
    /** Event to edit; leave out to create a new one. */
    initialEvent?: Partial<EventInput>;
    /** Saves the event. Reject to show the error in the form. */
    onSubmit: (event: EventInput) => Promise<void>;
    onCancel: () => void;
}

const EventForm: React.FC<EventFormProps> = ({ initialEvent, onSubmit, onCancel }) => {
    const [event, setEvent] = useState<EventInput>({ ...EMPTY_EVENT, ...pickInput(initialEvent) });
    const [errors, setErrors] = useState<Errors>({});
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const update = (field: keyof EventInput, value: string) => {
        setEvent(prev => ({ ...prev, [field]: value }));
        setErrors(prev => ({ ...prev, [field]: undefined }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const found = validateEvent(event);
        setErrors(found);
        if (Object.keys(found).length > 0) {
            return;
        }
        setSaving(true);
        setSubmitError(null);
        try {
            await onSubmit(event);
        } catch (error) {
            setSubmitError(`Could not save the event: ${errorMessage(error)}`);
        } finally {
            setSaving(false);
        }
    };

    return (
        <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Box component="form" noValidate onSubmit={handleSubmit} aria-label="Event form">
                {submitError && <Alert severity="error" sx={{ mb: 1 }}>{submitError}</Alert>}
                <TextField
                    label="Event Name"
                    required
                    value={event.title}
                    onChange={e => update('title', e.target.value)}
                    error={!!errors.title}
                    helperText={errors.title}
                    fullWidth
                    margin="normal"
                />
                <DatePicker
                    label="Date"
                    value={event.date ? dayjs(event.date) : null}
                    onChange={(value: Dayjs | null) => update('date', value && value.isValid() ? value.format('YYYY-MM-DD') : '')}
                    slotProps={{
                        textField: {
                            required: true,
                            fullWidth: true,
                            margin: 'normal',
                            error: !!errors.date,
                            helperText: errors.date,
                        },
                    }}
                />
                <TextField
                    label="Owner"
                    required
                    value={event.owner}
                    onChange={e => update('owner', e.target.value)}
                    error={!!errors.owner}
                    helperText={errors.owner}
                    fullWidth
                    margin="normal"
                />
                <FormControl fullWidth margin="normal" required error={!!errors.typeOfCancer}>
                    <InputLabel id="event-cancer-type">Type of Cancer</InputLabel>
                    <Select
                        labelId="event-cancer-type"
                        label="Type of Cancer"
                        value={event.typeOfCancer}
                        onChange={e => update('typeOfCancer', e.target.value)}
                    >
                        {CANCER_TYPES.map(type => <MenuItem key={type} value={type}>{type}</MenuItem>)}
                    </Select>
                    {errors.typeOfCancer && <FormHelperText>{errors.typeOfCancer}</FormHelperText>}
                </FormControl>
                <TextField
                    label="Description"
                    required
                    value={event.description}
                    onChange={e => update('description', e.target.value)}
                    error={!!errors.description}
                    helperText={errors.description}
                    fullWidth
                    margin="normal"
                />
                <FormControl fullWidth margin="normal" required error={!!errors.region}>
                    <InputLabel id="event-region">Region</InputLabel>
                    <Select
                        labelId="event-region"
                        label="Region"
                        value={event.region}
                        onChange={e => update('region', e.target.value)}
                    >
                        {REGIONS.map(region => <MenuItem key={region} value={region}>{region}</MenuItem>)}
                    </Select>
                    {errors.region && <FormHelperText>{errors.region}</FormHelperText>}
                </FormControl>
                <TextField
                    label="Particular Topic"
                    value={event.particularTopic}
                    onChange={e => update('particularTopic', e.target.value)}
                    fullWidth
                    margin="normal"
                />
                <Box sx={{ mt: 2 }}>
                    <Button type="submit" variant="contained" disabled={saving} sx={{ mr: 2 }}>Save</Button>
                    <Button variant="contained" onClick={onCancel} disabled={saving}>Cancel</Button>
                </Box>
            </Box>
        </LocalizationProvider>
    );
};

/** Keeps only the editable fields, turning null into ''. */
function pickInput(event?: Partial<EventInput>): Partial<EventInput> {
    if (!event) return {};
    const result: Partial<EventInput> = {};
    for (const key of Object.keys(EMPTY_EVENT) as (keyof EventInput)[]) {
        if (event[key] !== undefined) {
            result[key] = event[key] ?? '';
        }
    }
    return result;
}

export default EventForm;
