import request from 'supertest';
import SQLiteContainer from '../sqlite';
import { createApp } from '../server';

/** A fresh app backed by its own in-memory database. */
export function setup() {
    const db = new SQLiteContainer(':memory:');
    const app = createApp(db);
    return { db, app, api: request(app) };
}

export const DONOR_HEADERS = [
    'pmm', 'smm', 'vmm', 'exclude', 'deceased', 'first_name', 'nick_name', 'last_name',
    'organization_name', 'total_donations', 'total_pledge', 'largest_gift', 'largest_gift_appeal',
    'first_gift_date', 'last_gift_date', 'last_gift_amount', 'last_gift_request', 'last_gift_appeal',
    'address_line1', 'address_line2', 'city', 'contact_phone_type', 'phone_restrictions',
    'email_restrictions', 'communication_restrictions', 'subscription_events_in_person',
    'subscription_events_magazine', 'communication_preference', 'cancer_type',
];

/** One donor row in DONOR_HEADERS order. */
export function donorRow(opts: {
    first: string; last: string; city: string; cancer?: string;
    exclude?: string; deceased?: string; total?: number;
}): unknown[] {
    const row: unknown[] = DONOR_HEADERS.map(() => '');
    const set = (key: string, value: unknown) => { row[DONOR_HEADERS.indexOf(key)] = value; };
    set('exclude', opts.exclude ?? 'no');
    set('deceased', opts.deceased ?? 'no');
    set('first_name', opts.first);
    set('last_name', opts.last);
    set('city', opts.city);
    set('cancer_type', opts.cancer ?? 'Lung Cancer');
    set('total_donations', opts.total ?? 0);
    return row;
}

export const sampleEvent = {
    title: 'Spring Gala',
    date: '2027-04-01',
    owner: 'Alex',
    typeOfCancer: 'Lung Cancer',
    description: 'Annual gala',
    region: 'Vancouver',
    particularTopic: 'Research',
};
