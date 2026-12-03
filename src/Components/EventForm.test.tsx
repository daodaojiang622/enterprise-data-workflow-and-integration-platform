import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EventForm, { validateEvent } from './EventForm';
import { chooseOption, typeDate } from '../test/ui';
import { apiError, makeEvent } from '../test/fixtures';

const { id: _id, hasGeneratedList: _h, listId: _l, ...validInput } = makeEvent();

describe('validateEvent', () => {
    it('accepts a complete event', () => {
        expect(validateEvent(validInput)).toEqual({});
    });

    it('flags each missing required field and an invalid date', () => {
        expect(validateEvent({ ...validInput, title: ' ', owner: '', region: '' })).toEqual({
            title: 'Event name is required.',
            owner: 'Owner is required.',
            region: 'Region is required.',
        });
        expect(validateEvent({ ...validInput, date: '01/04/2027' }).date).toBe('Enter a valid date.');
    });
});

describe('EventForm', () => {
    it('shows validation errors and does not submit an empty form', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn();
        render(<EventForm onSubmit={onSubmit} onCancel={vi.fn()} />);

        await user.click(screen.getByRole('button', { name: 'Save' }));

        expect(screen.getByText('Event name is required.')).toBeInTheDocument();
        expect(screen.getByText('Date is required.')).toBeInTheDocument();
        expect(screen.getByText('Owner is required.')).toBeInTheDocument();
        expect(screen.getByText('Type of cancer is required.')).toBeInTheDocument();
        expect(screen.getByText('Description is required.')).toBeInTheDocument();
        expect(screen.getByText('Region is required.')).toBeInTheDocument();
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it('clears a field error once the field is edited', async () => {
        const user = userEvent.setup();
        render(<EventForm onSubmit={vi.fn()} onCancel={vi.fn()} />);
        await user.click(screen.getByRole('button', { name: 'Save' }));
        await user.type(screen.getByRole('textbox', { name: /event name/i }), 'Gala');
        expect(screen.queryByText('Event name is required.')).not.toBeInTheDocument();
    });

    it('submits a filled-in event', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue(undefined);
        render(<EventForm onSubmit={onSubmit} onCancel={vi.fn()} />);

        await user.type(screen.getByRole('textbox', { name: /event name/i }), 'Spring Gala');
        await typeDate(user, /date/i, '04/01/2099');
        await user.type(screen.getByRole('textbox', { name: /owner/i }), 'Alex');
        await chooseOption(user, /type of cancer/i, 'Lung Cancer');
        await user.type(screen.getByRole('textbox', { name: /description/i }), 'Annual gala');
        await chooseOption(user, /region/i, 'Vancouver');
        await user.type(screen.getByRole('textbox', { name: /particular topic/i }), 'Research');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        expect(onSubmit).toHaveBeenCalledWith(validInput);
    });

    it('starts from the event being edited', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue(undefined);
        render(<EventForm initialEvent={{ ...makeEvent(), particularTopic: null as unknown as string }} onSubmit={onSubmit} onCancel={vi.fn()} />);

        expect(screen.getByRole('textbox', { name: /event name/i })).toHaveValue('Spring Gala');
        await user.clear(screen.getByRole('textbox', { name: /owner/i }));
        await user.type(screen.getByRole('textbox', { name: /owner/i }), 'Blair');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        expect(onSubmit).toHaveBeenCalledWith({ ...validInput, owner: 'Blair', particularTopic: '' });
    });

    it('shows the server error when saving fails', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockRejectedValue(apiError('Event title is required.', 400));
        render(<EventForm initialEvent={makeEvent()} onSubmit={onSubmit} onCancel={vi.fn()} />);
        await user.click(screen.getByRole('button', { name: 'Save' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the event: Event title is required.');
    });

    it('cancels', async () => {
        const user = userEvent.setup();
        const onCancel = vi.fn();
        render(<EventForm onSubmit={vi.fn()} onCancel={onCancel} />);
        await user.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(onCancel).toHaveBeenCalled();
    });
});
