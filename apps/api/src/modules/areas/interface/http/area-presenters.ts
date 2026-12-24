import type { Area as PublicArea, StaffArea } from '@uplink/contracts';
import type { Area } from '../../domain/area.ts';

const copyName = ({ ckb, ar, en }: Area['name']) => ({
  ckb,
  ...(ar === undefined ? {} : { ar }),
  ...(en === undefined ? {} : { en }),
});

const copyPoint = (point: Area['centroid']) =>
  point === null ? null : { lat: point.lat, lng: point.lng };

/** What staff see. Only the fields of the contract are copied, never the row. */
export const presentStaffArea = (area: Area): StaffArea => ({
  id: area.id,
  parentId: area.parentId,
  kind: area.kind,
  name: copyName(area.name),
  aliases: [...area.aliases],
  centroid: copyPoint(area.centroid),
  mapView:
    area.mapView === null ? null : { zoom: area.mapView.zoom, bounds: { ...area.mapView.bounds } },
  archivedAt: area.archivedAt?.toISOString() ?? null,
  version: area.version,
  updatedAt: area.updatedAt.toISOString(),
});

/** What customers see: the name and centre, nothing staff keep for themselves. */
export const presentPublicArea = (area: Area): PublicArea => ({
  id: area.id,
  parentId: area.parentId,
  kind: area.kind,
  name: copyName(area.name),
  centroid: copyPoint(area.centroid),
});
