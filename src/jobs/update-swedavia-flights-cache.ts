import { SqliteSwedaviaFlightsCache } from "../models/sqlite-swedavia-flights-cache.js";
import { logger } from "../utils/logger.js";
import { SwedaviaFlightsClient } from "../services/swedavia-flights-client.js";
import {
  mapSwedaviaResponseToFlightLegs,
  mapSwedaviaResponseToFlights,
} from "./map-swedavia-flights.js";
import {
  getCurrentDateInSwedenYYYMMdd,
  getTomorrowsDateInSwedenYYYMMdd,
} from "../utils/dates.js";

export const updateSwedaviaFlightsCache = async (
  swedaviaFlightsCache: SqliteSwedaviaFlightsCache,
) => {
  const airports = [
    "ARN",
    "GOT",
    "BMA",
    "MMX",
    "LLA",
    "UME",
    "OSD",
    "VBY",
    "RNB",
    "KRN",
  ];
  const directions = ["arrivals", "departures"] as const;
  const dates = [
    getCurrentDateInSwedenYYYMMdd(),
    getTomorrowsDateInSwedenYYYMMdd(),
  ];

  logger.info(
    {
      airports,
      directions,
      dates,
    },
    "Updating cache for all airports",
  );

  for (const airport of airports) {
    for (const direction of directions) {
      for (const date of dates) {
        try {
          logger.info(
            { airport, direction, date },
            `Updating cache for ${airport} ${direction} on ${date}`,
          );
          const response = await SwedaviaFlightsClient.get(
            airport,
            direction,
            date,
          );
          const flights = mapSwedaviaResponseToFlights(response);
          swedaviaFlightsCache.upsert(
            airport,
            date,
            direction,
            flights,
            response.raw,
          );
          swedaviaFlightsCache.upsertFlightLegs(
            mapSwedaviaResponseToFlightLegs(airport, direction, response),
          );
          const n = response.parsed.flights.length;
          logger.info(
            { airport, direction, date, n },
            `Cache updated for ${airport} ${direction} on ${date} (${n} flights)`,
          );
        } catch (err) {
          logger.error(
            { airport, direction, date, err },
            `Failed to update cache for ${airport} ${direction} on ${date}`,
          );
        }
      }
    }
  }

  logger.info(
    {
      airports,
      directions,
      dates,
    },
    "Cache updated for all airports",
  );
};
