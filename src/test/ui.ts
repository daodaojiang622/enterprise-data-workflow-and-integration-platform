import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/** Opens an MUI Select by its label and picks an option by its text. */
export async function chooseOption(user: UserEvent, label: string | RegExp, option: string) {
    await user.click(screen.getByRole('combobox', { name: label }));
    const listbox = await screen.findByRole('listbox');
    await user.click(within(listbox).getByRole('option', { name: option }));
}

/** Types a date into an MUI X DatePicker field (MM/DD/YYYY sections). */
export async function typeDate(user: UserEvent, label: string | RegExp, mmddyyyy: string) {
    const input = screen.getByRole('textbox', { name: label });
    await user.click(input);
    await user.keyboard(mmddyyyy.replace(/\//g, ''));
}
