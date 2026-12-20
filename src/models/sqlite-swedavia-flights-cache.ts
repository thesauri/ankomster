import sqlite3 from "better-sqlite3";
import { z } from "zod";

export class SqliteSwedaviaFlightsCache {
  private db: sqlite3.Database;

  constructor(filePath: string) {
    this.db = sqlite3(filePath);
    this.db.exec(`
            CREATE TABLE IF NOT EXISTS flightData
            (
                airportIata   TEXT,
                departureDate TEXT,
                direction     TEXT,
                flights       TEXT,
                rawFlightData TEXT,
                createdAt     INTEGER NOT NULL DEFAULT (unixepoch('subsec')),
                PRIMARY KEY (airportIata, departureDate, direction)
            )
        `);
    // One row per flight leg and airport, kept forever, to build statistics such as
    // punctuality per flight number or route. The most queried fields are columns;
    // everything Swedavia sent about the leg is kept in raw.
    this.db.exec(`
            CREATE TABLE IF NOT EXISTS flightLegs
            (
                airportIata      TEXT NOT NULL,
                direction        TEXT NOT NULL,
                flightId         TEXT NOT NULL,
                -- The UTC date the flight departs from its origin, which together with the
                -- flight number identifies a leg
                legDateUtc       TEXT NOT NULL,
                otherAirportIata TEXT,
                airlineIata      TEXT,
                terminal         TEXT,
                diIndicator      TEXT,
                flightLegStatus  TEXT,
                scheduledUtc     TEXT,
                estimatedUtc     TEXT,
                actualUtc        TEXT,
                raw              TEXT NOT NULL,
                firstSeenAt      INTEGER NOT NULL DEFAULT (unixepoch('subsec')),
                updatedAt        INTEGER NOT NULL DEFAULT (unixepoch('subsec')),
                PRIMARY KEY (airportIata, direction, flightId, legDateUtc)
            )
        `);
    this.db.exec(`
            CREATE INDEX IF NOT EXISTS flightLegsByFlightId
                ON flightLegs (flightId, legDateUtc)
        `);
    this.db.pragma("journal_mode = WAL");
  }

  get(
    airportIata: string,
    departureDate: string,
    direction: string,
  ): {
    flights: Flight[];
  } {
    const row = this.db
      .prepare(
        `
            SELECT flights
            FROM flightData
            WHERE airportIata = ?
                AND departureDate = ?
                AND direction = ?
        `,
      )
      .get(airportIata, departureDate, direction);

    if (row === undefined) {
      console.warn(
        `No flights were found for airport ${airportIata} on departure date ${departureDate} in direction ${direction}`,
      );
      return {
        flights: [],
      };
    }

    return z
      .object({
        flights: z
          .string()
          .transform((val) => JSON.parse(val))
          .pipe(z.array(FlightSchema)),
      })
      .parse(row);
  }

  upsert(
    airportIata: string,
    departureDate: string,
    direction: string,
    flights: Flight[],
    rawFlightData: unknown,
  ): void {
    const stringifiedFlights = JSON.stringify(flights);
    const stringifiedRawFlightData = JSON.stringify(rawFlightData);
    this.db
      .prepare(
        `
            INSERT INTO flightData (airportIata, departureDate, direction, flights, rawFlightData)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (airportIata, departureDate, direction)
            DO UPDATE SET flights = ?, rawFlightData = ?
        `,
      )
      .run(
        airportIata,
        departureDate,
        direction,
        stringifiedFlights,
        stringifiedRawFlightData,
        stringifiedFlights,
        stringifiedRawFlightData,
      );
  }

  upsertFlightLegs(legs: FlightLeg[]): void {
    const statement = this.db.prepare(`
        INSERT INTO flightLegs (airportIata, direction, flightId, legDateUtc, otherAirportIata,
                                airlineIata, terminal, diIndicator, flightLegStatus,
                                scheduledUtc, estimatedUtc, actualUtc, raw)
        VALUES (@airportIata, @direction, @flightId, @legDateUtc, @otherAirportIata,
                @airlineIata, @terminal, @diIndicator, @flightLegStatus,
                @scheduledUtc, @estimatedUtc, @actualUtc, @raw)
        ON CONFLICT (airportIata, direction, flightId, legDateUtc)
        DO UPDATE SET otherAirportIata = excluded.otherAirportIata,
                      airlineIata      = excluded.airlineIata,
                      terminal         = excluded.terminal,
                      diIndicator      = excluded.diIndicator,
                      flightLegStatus  = excluded.flightLegStatus,
                      scheduledUtc     = excluded.scheduledUtc,
                      estimatedUtc     = excluded.estimatedUtc,
                      actualUtc        = excluded.actualUtc,
                      raw              = excluded.raw,
                      updatedAt        = unixepoch('subsec')
    `);
    const upsertAll = this.db.transaction((legsToUpsert: FlightLeg[]) => {
      for (const leg of legsToUpsert) {
        statement.run({ ...leg, raw: JSON.stringify(leg.raw) });
      }
    });
    upsertAll(legs);
  }

  getFlightLegs(flightId: string): FlightLeg[] {
    const rows = this.db
      .prepare(
        `
            SELECT *
            FROM flightLegs
            WHERE flightId = ?
            ORDER BY legDateUtc
        `,
      )
      .all(flightId) as (Omit<FlightLeg, "raw"> & { raw: string })[];
    return rows.map((row) => ({ ...row, raw: JSON.parse(row.raw) }));
  }
}

// The new fields are optional so that rows cached before they were added still parse
const FlightSchema = z.object({
  timestamp: z.string(),
  airport: z.string(),
  airportEnglish: z.string().optional(),
  flightNumber: z.string(),
  remarks: z.string().optional(),
  remarksEnglish: z.string().optional(),
  flightLegStatus: z.string(),
  estimatedTimestamp: z.string().optional(),
  actualTimestamp: z.string().optional(),
  airline: z.string().optional(),
  terminal: z.string().optional(),
  gate: z.string().optional(),
  baggageClaimUnit: z.string().optional(),
  firstBagTimestamp: z.string().optional(),
  lastBagTimestamp: z.string().optional(),
  codeShares: z.array(z.string()).optional(),
  diIndicator: z.string().optional(),
});
export type Flight = z.infer<typeof FlightSchema>;

export type FlightLeg = {
  airportIata: string;
  direction: "arrivals" | "departures";
  flightId: string;
  legDateUtc: string;
  otherAirportIata: string | null;
  airlineIata: string | null;
  terminal: string | null;
  diIndicator: string | null;
  flightLegStatus: string | null;
  scheduledUtc: string | null;
  estimatedUtc: string | null;
  actualUtc: string | null;
  raw: unknown;
};
