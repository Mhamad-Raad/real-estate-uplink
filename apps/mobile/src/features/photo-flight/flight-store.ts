import type { Photo } from '@uplink/contracts';
import { create } from 'zustand';
import type { Rect } from './flight-path';

export type Flight = {
  readonly id: number;
  readonly code: string;
  readonly photo: Photo;
  readonly from: Rect;
  readonly corner: number;
  /** The house page shows its own photo, so the flying one can go. */
  readonly hasLanded: boolean;
};

type FlightState = { readonly flight: Flight | null };

export const useFlightStore = create<FlightState>(() => ({ flight: null }));

let lastId = 0;

export const startFlight = (flight: Omit<Flight, 'id' | 'hasLanded'>) => {
  lastId += 1;
  useFlightStore.setState({ flight: { ...flight, id: lastId, hasLanded: false } });
};

export const landFlight = (code: string) => {
  useFlightStore.setState(({ flight }) =>
    flight?.code === code && !flight.hasLanded ? { flight: { ...flight, hasLanded: true } } : {},
  );
};

/** Takes the photo away at once, for example when the visitor goes back before it arrives. */
export const endFlight = (code: string) => {
  useFlightStore.setState(({ flight }) => (flight?.code === code ? { flight: null } : {}));
};

export const endFlightById = (id: number) => {
  useFlightStore.setState(({ flight }) => (flight?.id === id ? { flight: null } : {}));
};
