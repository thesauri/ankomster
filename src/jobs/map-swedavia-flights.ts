import { Flight, FlightLeg } from "../models/sqlite-swedavia-flights-cache.js";
import {
  ArrivingFlight,
  DepartingFlight,
  SwedaviaClientResult,
} from "../services/swedavia-flights-client.interface.js";

type Direction = "arrivals" | "departures";

export const mapSwedaviaResponseToFlights = ({
  parsed,
}: SwedaviaClientResult): Flight[] => {
  if ("to" in parsed) {
    return parsed.flights.flatMap((flight) => {
      const flightWithoutTime = mapCommonFields(
        flight,
        flight.departureAirportSwedish,
        flight.departureAirportEnglish,
      );
      const scheduled = flight.arrivalTime?.scheduledUtc;
      if (flightWithoutTime === undefined || scheduled === undefined) {
        return [];
      }
      return [
        withoutUndefined({
          ...flightWithoutTime,
          timestamp: scheduled,
          estimatedTimestamp: flight.arrivalTime?.estimatedUtc,
          actualTimestamp: flight.arrivalTime?.actualUtc,
          baggageClaimUnit: flight.baggage?.baggageClaimUnit,
          firstBagTimestamp: flight.baggage?.firstBagUtc,
          lastBagTimestamp: flight.baggage?.lastBagUtc,
        }),
      ];
    });
  }
  return parsed.flights.flatMap((flight) => {
    const flightWithoutTime = mapCommonFields(
      flight,
      flight.arrivalAirportSwedish,
      flight.arrivalAirportEnglish,
    );
    const scheduled = flight.departureTime?.scheduledUtc;
    if (flightWithoutTime === undefined || scheduled === undefined) {
      return [];
    }
    return [
      withoutUndefined({
        ...flightWithoutTime,
        timestamp: scheduled,
        estimatedTimestamp: flight.departureTime?.estimatedUtc,
        actualTimestamp: flight.departureTime?.actualUtc,
      }),
    ];
  });
};

const mapCommonFields = (
  flight: ArrivingFlight | DepartingFlight,
  otherAirport: string | undefined,
  otherAirportEnglish: string | undefined,
): Omit<Flight, "timestamp"> | undefined => {
  const flightLegStatus = flight.locationAndStatus?.flightLegStatus;
  if (
    otherAirport === undefined ||
    flight.flightId === undefined ||
    flight.remarksSwedish === undefined ||
    flightLegStatus === undefined
  ) {
    return undefined;
  }
  return {
    airport: otherAirport,
    airportEnglish: otherAirportEnglish,
    flightNumber: flight.flightId,
    remarks: flight.remarksSwedish[0]?.text,
    remarksEnglish: flight.remarksEnglish?.[0]?.text,
    flightLegStatus,
    airline: flight.airlineOperator?.name,
    terminal: flight.locationAndStatus?.terminal,
    gate: flight.locationAndStatus?.gate,
    codeShares: flight.codeShareData,
    diIndicator: flight.diIndicator,
  };
};

export const mapSwedaviaResponseToFlightLegs = (
  airportIata: string,
  direction: Direction,
  { raw, parsed }: SwedaviaClientResult,
): FlightLeg[] => {
  // Parsing keeps the order of the flights, so raw.flights[i] is parsed.flights[i]
  const flights: (ArrivingFlight | DepartingFlight)[] = parsed.flights;
  return flights.flatMap((flight, i) => {
    const time =
      direction === "arrivals"
        ? (flight as ArrivingFlight).arrivalTime
        : (flight as DepartingFlight).departureTime;
    const identifier = flight.flightLegIdentifier;
    const legDateUtc = (
      identifier?.flightDepartureDateUtc ?? time?.scheduledUtc
    )?.substring(0, 10);
    if (flight.flightId === undefined || legDateUtc === undefined) {
      return [];
    }
    return [
      {
        airportIata,
        direction,
        flightId: flight.flightId,
        legDateUtc,
        otherAirportIata:
          (direction === "arrivals"
            ? identifier?.departureAirportIata
            : identifier?.arrivalAirportIata) ?? null,
        airlineIata: flight.airlineOperator?.iata ?? null,
        terminal: flight.locationAndStatus?.terminal ?? null,
        diIndicator: flight.diIndicator ?? null,
        flightLegStatus: flight.locationAndStatus?.flightLegStatus ?? null,
        scheduledUtc: time?.scheduledUtc ?? null,
        estimatedUtc: time?.estimatedUtc ?? null,
        actualUtc: time?.actualUtc ?? null,
        raw: raw.flights[i],
      },
    ];
  });
};

// Keeps the cached JSON compact by not storing keys for missing values
const withoutUndefined = <T extends object>(object: T): T =>
  Object.fromEntries(
    Object.entries(object).filter(([, value]) => value !== undefined),
  ) as T;
