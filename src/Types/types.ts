export interface Event {
    id: string;
    title: string;
    date: string;
    owner: string;
    typeOfCancer: string;
    description: string;
    region: string;
    particularTopic: string;
    hasGeneratedList: boolean;
    listId: string | null;
}

/** Fields a user fills in when creating or editing an event. */
export type EventInput = Omit<Event, 'id' | 'hasGeneratedList' | 'listId'>;

export interface Task {
    id: string;
    name: string;
    /** Id of the event the task belongs to. */
    event: string;
    dueDate: string;
    description: string;
    comment: string;
    approver1: string;
    approver2: string;
    approver3: string;
    assigner: string;
    assignee: string;
    isCompleted: boolean;
    isApprovedByApprover1: boolean;
    isApprovedByApprover2: boolean;
    isApprovedByApprover3: boolean;
}

export type TaskInput = Omit<Task, 'id'>;

export interface Donor {
    donorId: string;
    first_name?: string | null;
    nick_name?: string | null;
    last_name?: string | null;
    organization_name?: string | null;
    city?: string | null;
    cancer_type?: string | null;
    total_donations?: number | null;
    last_gift_request?: number | null;
    contact_phone_type?: string | null;
    email_restrictions?: string | null;
    [column: string]: string | number | null | undefined;
}

export interface List {
    listId: string;
    generateDate: string;
    eventName: string;
    description?: string | null;
}

export interface ListCriteria {
    regions?: string[];
    cancerTypes?: string[];
    limit?: number;
}

export interface GeneratedList {
    list: List;
    eventId: string;
    criteria: { regions: string[]; cancerTypes: string[]; limit: number | null };
    count: number;
    donors: Donor[];
}
