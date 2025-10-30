import { encodePolyline, LatLng } from './encodePolyline';
import type { SegmentRecord } from './geomUtils';

export interface BoundsBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

type SampleSegmentState = {
  id: string;
  name: string;
  coords: LatLng[];
  encoded: string;
  status: 'clean' | 'dirty';
  updatedAt: string;
  bbox: BoundsBox;
};

const BASE_SEGMENTS: Array<{ id: string; name: string; coords: LatLng[]; status?: 'clean' | 'dirty' }> = [
  {
    id: 'sample-gaziler-caddesi',
    name: 'Gaziler Caddesi',
    coords: [
      { lat: 39.9097, lng: 41.2682 },
      { lat: 39.9105, lng: 41.2711 },
      { lat: 39.912, lng: 41.2748 }
    ],
    status: 'dirty'
  },
  {
    id: 'sample-cumhuriyet-yolu',
    name: 'Cumhuriyet Yolu',
    coords: [
      { lat: 39.9068, lng: 41.268 },
      { lat: 39.9075, lng: 41.271 },
      { lat: 39.9082, lng: 41.274 }
    ],
    status: 'dirty'
  },
  {
    id: 'sample-istiklal-caddesi',
    name: 'İstiklal Caddesi',
    coords: [
      { lat: 39.914, lng: 41.27 },
      { lat: 39.9156, lng: 41.2746 }
    ],
    status: 'dirty'
  },
  {
    id: 'sample-semerkand-yolu',
    name: 'Semerkand Yolu',
    coords: [
      { lat: 39.9125, lng: 41.266 },
      { lat: 39.9105, lng: 41.2665 },
      { lat: 39.9082, lng: 41.2668 }
    ],
    status: 'clean'
  },
  {
    id: 'sample-erzurum-park',
    name: 'Erzurum Park Çevresi',
    coords: [
      { lat: 39.904, lng: 41.2725 },
      { lat: 39.9055, lng: 41.276 },
      { lat: 39.907, lng: 41.2793 }
    ],
    status: 'dirty'
  },
  {
    id: 'sample-havaalani-yolu',
    name: 'Havaalanı Yolu',
    coords: [
      { lat: 39.9095, lng: 41.28 },
      { lat: 39.911, lng: 41.2835 }
    ],
    status: 'dirty'
  }
];

const PADDING = 0.0012; // ~130m buffer for viewport comparisons.

function computeBounds(points: LatLng[]): BoundsBox {
  return points.reduce<BoundsBox>(
    (acc, point) => ({
      minLat: Math.min(acc.minLat, point.lat),
      maxLat: Math.max(acc.maxLat, point.lat),
      minLng: Math.min(acc.minLng, point.lng),
      maxLng: Math.max(acc.maxLng, point.lng)
    }),
    {
      minLat: Number.POSITIVE_INFINITY,
      maxLat: Number.NEGATIVE_INFINITY,
      minLng: Number.POSITIVE_INFINITY,
      maxLng: Number.NEGATIVE_INFINITY
    }
  );
}

function expandBounds(bounds: BoundsBox, padding = PADDING): BoundsBox {
  return {
    minLat: bounds.minLat - padding,
    maxLat: bounds.maxLat + padding,
    minLng: bounds.minLng - padding,
    maxLng: bounds.maxLng + padding
  };
}

function boundsOverlap(a: BoundsBox, b: BoundsBox): boolean {
  return !(a.minLat > b.maxLat || a.maxLat < b.minLat || a.minLng > b.maxLng || a.maxLng < b.minLng);
}

const SAMPLE_SEGMENTS: SampleSegmentState[] = BASE_SEGMENTS.map((segment, index) => ({
  id: segment.id,
  name: segment.name,
  coords: segment.coords,
  encoded: encodePolyline(segment.coords),
  status: segment.status ?? 'dirty',
  updatedAt: new Date(Date.now() - index * 60_000).toISOString(),
  bbox: computeBounds(segment.coords)
}));

const SAMPLE_SEGMENT_MAP = new Map<string, SampleSegmentState>();
SAMPLE_SEGMENTS.forEach((segment) => {
  SAMPLE_SEGMENT_MAP.set(segment.id, segment);
});

function toRecord(segment: SampleSegmentState): SegmentRecord {
  return {
    id: segment.id,
    status: segment.status,
    encoded: segment.encoded,
    updated_at: segment.updatedAt
  };
}

export function fetchSampleSegmentsInViewport(
  bounds: { ne: { lat: number; lng: number }; sw: { lat: number; lng: number } },
  limit: number
): SegmentRecord[] {
  const viewportBounds: BoundsBox = {
    minLat: Math.min(bounds.ne.lat, bounds.sw.lat),
    maxLat: Math.max(bounds.ne.lat, bounds.sw.lat),
    minLng: Math.min(bounds.ne.lng, bounds.sw.lng),
    maxLng: Math.max(bounds.ne.lng, bounds.sw.lng)
  };

  const expandedViewport = expandBounds(viewportBounds, 0);

  return SAMPLE_SEGMENTS.filter((segment) => boundsOverlap(expandBounds(segment.bbox), expandedViewport))
    .slice(0, limit > 0 ? limit : SAMPLE_SEGMENTS.length)
    .map(toRecord);
}

export function markSampleSegmentsClean(segmentIds: string[]): SegmentRecord[] {
  const now = new Date().toISOString();

  const updated: SegmentRecord[] = [];

  segmentIds.forEach((id) => {
    const segment = SAMPLE_SEGMENT_MAP.get(id);
    if (!segment) {
      return;
    }
    segment.status = 'clean';
    segment.updatedAt = now;
    updated.push(toRecord(segment));
  });

  return updated;
}

export function findSampleSegmentIdsForPath(points: LatLng[]): string[] {
  if (!points.length) {
    return [];
  }

  const pathBounds = computeBounds(points);
  const expandedPathBounds = expandBounds(pathBounds);

  return SAMPLE_SEGMENTS.filter((segment) => boundsOverlap(expandBounds(segment.bbox), expandedPathBounds)).map(
    (segment) => segment.id
  );
}

export function findSampleSegmentIdsForLineString(lineStringWkt: string): string[] {
  const trimmed = lineStringWkt.trim();
  const matches = trimmed.match(/^LINESTRING\s*\((.+)\)$/i);
  if (!matches) {
    return [];
  }

  const parts = matches[1]
    .split(',')
    .map((item) => item.trim().split(/\s+/))
    .map(([lng, lat]) => ({ lat: Number.parseFloat(lat), lng: Number.parseFloat(lng) }))
    .filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lng));

  return findSampleSegmentIdsForPath(parts);
}

export function getSampleSegmentById(id: string): SegmentRecord | null {
  const segment = SAMPLE_SEGMENT_MAP.get(id);
  return segment ? toRecord(segment) : null;
}
