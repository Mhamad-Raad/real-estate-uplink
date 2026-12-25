import { areaSearchWords } from '@uplink/contracts';
import type {
  StaffArea,
  StaffHomeSection,
  StaffLead,
  StaffMember,
  StaffSettings,
  StaffSubmission,
} from '@uplink/contracts';
import { normalizeSearchText } from '@uplink/i18n';
import type {
  areas,
  homeSections,
  leads,
  SettingKey,
  settings,
  staff,
  submissions,
} from '../schema/index.ts';

type Insert<T extends { $inferInsert: unknown }> = T['$inferInsert'];

/** Sample owners send their houses from this install id. */
export const SAMPLE_INSTALL_ID = 'sample-install';

export const staffRow = (member: StaffMember): Insert<typeof staff> => ({
  id: member.id,
  name: member.name,
  email: member.email,
  emailVerified: true,
  role: member.role,
  banned: !member.isActive,
  banReason: member.isActive ? null : 'No longer on the team',
  twoFactorEnabled: member.hasTotp,
  isSample: member.isSample,
  version: member.version,
  createdAt: new Date(member.createdAt),
  updatedAt: new Date(member.createdAt),
});

export const areaRow = (area: StaffArea): Insert<typeof areas> => ({
  id: area.id,
  parentId: area.parentId,
  kind: area.kind,
  nameI18n: area.name,
  aliases: [...area.aliases],
  searchText: normalizeSearchText(areaSearchWords(area)),
  centroid: area.centroid === null ? null : { lng: area.centroid.lng, lat: area.centroid.lat },
  mapView: area.mapView,
  archivedAt: area.archivedAt === null ? null : new Date(area.archivedAt),
  version: area.version,
  updatedAt: new Date(area.updatedAt),
});

/** One row per group of settings (`SETTING_KEYS`); a row's time and author are its last change. */
export const settingsRows = (value: StaffSettings): Insert<typeof settings>[] => {
  const row = (key: SettingKey, stored: unknown) => ({
    key,
    value: stored,
    version: value.version,
    updatedAt: new Date(value.updatedAt),
    updatedBy: value.updatedBy,
  });
  return [
    row('contact', value.contact),
    row('minSupportedVersion', value.minSupportedVersion),
    {
      ...row('exchangeRate', { usdToIqd: value.usdToIqd }),
      updatedAt: new Date(value.usdToIqdUpdatedAt),
      updatedBy: value.usdToIqdUpdatedBy,
    },
    row('featureFlags', value.featureFlags),
    row('cities', value.cityIds),
  ];
};

export const homeSectionRow = (section: StaffHomeSection): Insert<typeof homeSections> => ({
  id: section.id,
  type: section.type,
  layout: section.layout,
  titleI18n: section.title,
  cityId: section.cityId,
  filter: section.filter,
  itemIds: [...section.itemIds],
  sortOrder: section.sortOrder,
  isActive: section.isActive,
  maxItems: section.maxItems,
  version: section.version,
  updatedAt: new Date(section.updatedAt),
});

export const leadRow = (lead: StaffLead): Insert<typeof leads> => ({
  id: lead.id,
  listingId: lead.listing.id,
  channel: lead.channel,
  name: lead.name ?? null,
  phone: lead.phone ?? null,
  preferredTime: lead.preferredTime ?? null,
  locale: lead.locale,
  status: lead.status,
  assignedTo: lead.assignedTo,
  notes: lead.notes ?? null,
  isSample: lead.isSample,
  version: lead.version,
  createdAt: new Date(lead.createdAt),
  updatedAt: new Date(lead.updatedAt),
});

export const submissionRow = (submission: StaffSubmission): Insert<typeof submissions> => ({
  id: submission.id,
  reference: submission.reference,
  ownerName: submission.ownerName,
  ownerPhone: submission.ownerPhone,
  areaId: submission.areaId,
  propertyType: submission.propertyType,
  deal: submission.deal,
  askingPrice: submission.askingPrice.amount,
  currency: submission.askingPrice.currency,
  bedrooms: submission.bedrooms ?? null,
  sizeM2: submission.sizeM2 ?? null,
  notes: submission.notes ?? null,
  locale: submission.locale,
  consentAt: new Date(submission.consentAt),
  installId: SAMPLE_INSTALL_ID,
  status: submission.status,
  rejectReason: submission.rejectReason ?? null,
  listingId: submission.listingId,
  assignedTo: submission.assignedTo,
  isSample: submission.isSample,
  version: submission.version,
  createdAt: new Date(submission.createdAt),
  updatedAt: new Date(submission.updatedAt),
});
