import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, test } from "vitest";
import {
  mapSwedaviaResponseToFlightLegs,
  mapSwedaviaResponseToFlights,
} from "./map-swedavia-flights.js";
import { SwedaviaResponseSchema } from "../services/swedavia-flights-client.interface.js";
import { SqliteSwedaviaFlightsCache } from "../models/sqlite-swedavia-flights-cache.js";

// Trimmed from a real Swedavia response for ARN arrivals
const rawArrivals = {
  to: { flightArrivalDate: "2026-12-19" },
  numberOfFlights: 2,
  flights: [
    {
      flightId: "KL1223",
      departureAirportSwedish: "Amsterdam",
      departureAirportEnglish: "Amsterdam",
      airlineOperator: { iata: "KL", icao: "KLM", name: "KLM" },
      arrivalTime: {
        scheduledUtc: "2026-12-19T15:40:00Z",
        estimatedUtc: "2026-12-19T15:33:30Z",
        actualUtc: "2026-12-19T15:33:55Z",
      },
      locationAndStatus: {
        terminal: "T5",
        gate: "E10",
        flightLegStatus: "LAN",
        flightLegStatusSwedish: "Landat 16:33",
        flightLegStatusEnglish: "Landed 16:33",
      },
      baggage: {
        baggageClaimUnit: "5",
        firstBagUtc: "2026-12-19T16:00:06Z",
        lastBagUtc: "2026-12-19T16:19:33Z",
      },
      codeShareData: ["DL9540", "SK6631"],
      flightLegIdentifier: {
        callsign: "KLM29K",
        aircraftRegistration: "PHAXE",
        flightId: "KL1223",
        flightDepartureDateUtc: "2026-12-19T00:00:00Z",
        departureAirportIata: "AMS",
        arrivalAirportIata: "ARN",
      },
      remarksEnglish: [{ text: "Landed 16:33", indicator: "NEUTRAL" }],
      remarksSwedish: [{ text: "Landat 16:33", indicator: "NEUTRAL" }],
      viaDestinations: [],
      diIndicator: "S",
    },
    {
      flightId: "AY809",
      departureAirportSwedish: "Helsingfors",
      departureAirportEnglish: "Helsinki",
      airlineOperator: { iata: "AY", icao: "FIN", name: "Finnair" },
      arrivalTime: { scheduledUtc: "2026-12-20T11:30:00Z" },
      locationAndStatus: {
        terminal: "T2",
        flightLegStatus: "SCH",
        flightLegStatusSwedish: "Planerad",
        flightLegStatusEnglish: "Scheduled",
      },
      baggage: { baggageClaimUnit: "2" },
      codeShareData: [],
      flightLegIdentifier: {
        flightId: "AY809",
        flightDepartureDateUtc: "2026-12-20T00:00:00Z",
        departureAirportIata: "HEL",
        arrivalAirportIata: "ARN",
      },
      remarksEnglish: [],
      remarksSwedish: [],
      diIndicator: "S",
    },
  ],
};

const rawDepartures = {
  from: { flightDepartureDate: "2026-12-20" },
  flights: [
    {
      flightId: "AY810",
      arrivalAirportSwedish: "Helsingfors",
      arrivalAirportEnglish: "Helsinki",
      airlineOperator: { iata: "AY", icao: "FIN", name: "Finnair" },
      departureTime: { scheduledUtc: "2026-12-20T12:15:00Z" },
      locationAndStatus: {
        terminal: "T2",
        gate: "F34",
        flightLegStatus: "SCH",
      },
      checkIn: { checkInDeskFrom: 12, checkInDeskTo: 18 },
      flightLegIdentifier: {
        flightId: "AY810",
        flightDepartureDateUtc: "2026-12-20T00:00:00Z",
        departureAirportIata: "ARN",
        arrivalAirportIata: "HEL",
      },
      remarksSwedish: [],
      diIndicator: "S",
    },
  ],
};

const toClientResult = (raw: { flights: unknown[] }) => ({
  raw,
  parsed: SwedaviaResponseSchema.parse(raw),
});

describe("mapSwedaviaResponseToFlights", () => {
  test("maps arrival details", () => {
    const [landed, scheduled] = mapSwedaviaResponseToFlights(
      toClientResult(rawArrivals),
    );

    expect(landed).toEqual({
      timestamp: "2026-12-19T15:40:00Z",
      estimatedTimestamp: "2026-12-19T15:33:30Z",
      actualTimestamp: "2026-12-19T15:33:55Z",
      airport: "Amsterdam",
      airportEnglish: "Amsterdam",
      flightNumber: "KL1223",
      remarks: "Landat 16:33",
      remarksEnglish: "Landed 16:33",
      flightLegStatus: "LAN",
      airline: "KLM",
      terminal: "T5",
      gate: "E10",
      baggageClaimUnit: "5",
      firstBagTimestamp: "2026-12-19T16:00:06Z",
      lastBagTimestamp: "2026-12-19T16:19:33Z",
      codeShares: ["DL9540", "SK6631"],
      diIndicator: "S",
    });
    expect(scheduled).not.toHaveProperty("estimatedTimestamp");
    expect(scheduled).toMatchObject({
      airport: "Helsingfors",
      airportEnglish: "Helsinki",
      terminal: "T2",
      baggageClaimUnit: "2",
    });
  });

  test("maps departure details", () => {
    const [departure] = mapSwedaviaResponseToFlights(
      toClientResult(rawDepartures),
    );

    expect(departure).toMatchObject({
      timestamp: "2026-12-20T12:15:00Z",
      airport: "Helsingfors",
      flightNumber: "AY810",
      terminal: "T2",
      gate: "F34",
    });
    expect(departure).not.toHaveProperty("baggageClaimUnit");
  });

  test("skips flights without the required fields", () => {
    const flights = mapSwedaviaResponseToFlights(
      toClientResult({
        ...rawDepartures,
        flights: [{ flightId: "XX1" }],
      }),
    );

    expect(flights).toEqual([]);
  });
});

describe("mapSwedaviaResponseToFlightLegs", () => {
  test("keeps the raw data of each leg", () => {
    const legs = mapSwedaviaResponseToFlightLegs(
      "ARN",
      "arrivals",
      toClientResult(rawArrivals),
    );

    expect(legs).toHaveLength(2);
    expect(legs[0]).toMatchObject({
      airportIata: "ARN",
      direction: "arrivals",
      flightId: "KL1223",
      legDateUtc: "2026-12-19",
      otherAirportIata: "AMS",
      airlineIata: "KL",
      terminal: "T5",
      diIndicator: "S",
      flightLegStatus: "LAN",
      scheduledUtc: "2026-12-19T15:40:00Z",
      estimatedUtc: "2026-12-19T15:33:30Z",
      actualUtc: "2026-12-19T15:33:55Z",
    });
    // Fields the app does not use yet are kept, too
    expect(legs[0].raw).toEqual(rawArrivals.flights[0]);
  });

  test("uses the destination as the other airport for departures", () => {
    const [leg] = mapSwedaviaResponseToFlightLegs(
      "ARN",
      "departures",
      toClientResult(rawDepartures),
    );

    expect(leg).toMatchObject({
      otherAirportIata: "HEL",
      scheduledUtc: "2026-12-20T12:15:00Z",
      estimatedUtc: null,
    });
  });
});

describe("upsertFlightLegs", () => {
  test("stores legs and updates them as the flight progresses", async () => {
    const cache = new SqliteSwedaviaFlightsCache(
      join(await mkdtemp(join(tmpdir(), "flight-legs-test-")), "db.sqlite3"),
    );
    const [leg] = mapSwedaviaResponseToFlightLegs(
      "ARN",
      "arrivals",
      toClientResult(rawArrivals),
    );

    cache.upsertFlightLegs([
      { ...leg, flightLegStatus: "SCH", actualUtc: null },
    ]);
    cache.upsertFlightLegs([leg]);

    const stored = cache.getFlightLegs("KL1223");
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      flightLegStatus: "LAN",
      actualUtc: "2026-12-19T15:33:55Z",
      raw: rawArrivals.flights[0],
    });
  });
});
