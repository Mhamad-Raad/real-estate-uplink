import {
  type LeadStatus,
  leadStatusSchema,
  type StaffLead,
  type UpdateLeadRequest,
} from '@uplink/contracts';

export type LeadColumn = { readonly status: LeadStatus; readonly leads: readonly StaffLead[] };

/** One column per status, in the order a lead moves, newest first inside each. */
export const leadColumns = (leads: readonly StaffLead[]): LeadColumn[] =>
  leadStatusSchema.options.map((status) => ({
    status,
    leads: leads
      .filter((lead) => lead.status === status)
      .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)),
  }));

/** A drop target id is a status; anything else (a card, nothing) is not a move. */
export const statusOfTarget = (id: unknown): LeadStatus | undefined => {
  const parsed = leadStatusSchema.safeParse(id);
  return parsed.success ? parsed.data : undefined;
};

type LeadChange = {
  readonly status?: LeadStatus;
  readonly assignedTo?: string | null;
  /** The whole note; empty clears it. */
  readonly notes?: string;
};

/** The whole update with the version read, so a status change never drops the notes. */
export const leadUpdate = (lead: StaffLead, change: LeadChange): UpdateLeadRequest => {
  const notes = change.notes === undefined ? lead.notes : change.notes.trim();
  return {
    version: lead.version,
    status: change.status ?? lead.status,
    assignedTo: change.assignedTo === undefined ? lead.assignedTo : change.assignedTo,
    notes: notes === undefined || notes === '' ? null : notes,
  };
};
