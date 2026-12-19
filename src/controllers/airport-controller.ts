import {
  SwedaviaAirports,
  SwedaviaAirportsSchema,
} from "../services/swedavia-airports.js";
import { z } from "zod";
import { Request, Response } from "express";
import {
  Flight,
  SqliteSwedaviaFlightsCache,
} from "../models/sqlite-swedavia-flights-cache.js";
import { formatInTimeZone } from "date-fns-tz";
import { sv } from "date-fns/locale";
import { ErrorController } from "./error-controller.js";
import { getAirlineLabel, getFlightDetails } from "./flight-details.js";
import {
  getCurrentDateInSwedenYYYMMdd,
  getTomorrowsDateInSwedenYYYMMdd,
} from "../utils/dates.js";

export class AirportController {
  private swedaviaFlightsCache: SqliteSwedaviaFlightsCache;
  private errorController: ErrorController;

  constructor(
    swedaviaFlightsCache: SqliteSwedaviaFlightsCache,
    errorController: ErrorController,
  ) {
    this.swedaviaFlightsCache = swedaviaFlightsCache;
    this.errorController = errorController;

    this.all = this.all.bind(this);
    this.flights = this.flights.bind(this);
    this.get = this.get.bind(this);
  }

  all(req: Request, res: Response): void {
    const { direction } = z
      .object({ direction: DirectionSchema })
      .parse(req.query);
    const title = getTitleForDirection(direction);
    const directionUrl = direction === "arrivals" ? "" : "/departures";
    const airports = SwedaviaAirports.getAllAirports().map(
      ({ iataCode, name }) => ({
        href: `/airports/${iataCode}${directionUrl}`,
        label: name,
      }),
    );

    // Cache the home page with some margin from the typical session length (1 to 2 minutes)
    // for quick navigation back home.
    // Re-use cached data even when stale for a day. This should lead to quick page loading
    // for subsequent visits on the same flight (no flights are this long).
    res.setHeader(
      "Cache-Control",
      "public, max-age=600, stale-while-revalidate=604800",
    );

    const canonicalUrl =
      direction === "departures"
        ? "https://ankomster.nu/?direction=departures"
        : "https://ankomster.nu";

    const pageTitle =
      direction === "departures"
        ? "Avgångar live – svenska flygplatser | ankomster.nu"
        : "Ankomster live – svenska flygplatser | ankomster.nu";

    res.render("index", {
      airports,
      direction,
      title,
      pageTitle,
      canonicalUrl,
    });
  }

  async get(req: Request, res: Response) {
    const params = z
      .object({
        iataCode: SwedaviaAirportsSchema,
        direction: DirectionSchema,
        terminal: z.string().optional(),
      })
      .safeParse(req.params);

    if (
      !params.success ||
      !isValidTerminal(params.data.iataCode, params.data.terminal)
    ) {
      this.errorController.status404NotFound(req, res);
      return;
    }

    const { iataCode, direction, terminal } = params.data;

    const { filter } = z
      .object({
        filter: FilterSchema,
      })
      .parse(req.query);

    const flights = this.getFlightsForAirport(
      iataCode,
      direction,
      filter,
      terminal,
    );

    const homeHref = direction === "arrivals" ? "/" : "/?direction=departures";

    const title = getTitleForDirection(direction);
    const switchDirection =
      direction === "arrivals"
        ? {
            label: "Se avgångar",
            href: getAirportPath(iataCode, "departures", terminal),
          }
        : {
            label: "Se ankomster",
            href: getAirportPath(iataCode, "arrivals", terminal),
          };
    const oldFlights =
      filter !== "all"
        ? {
            href: `?filter=all`,
          }
        : undefined;

    const terminalQuery = terminal ? `&terminal=${terminal}` : "";
    const refreshFlightsUrl = `/airports/${iataCode}/flights?direction=${direction}&filter=${filter}${terminalQuery}`;

    const schemaItemProps = getSchemaItemProps(direction);

    const airportName = SwedaviaAirports.getName(iataCode);
    const airportShortName = SwedaviaAirports.getShortName(iataCode);
    const directionWord = direction === "arrivals" ? "Ankomster" : "Avgångar";
    const pageTitle = terminal
      ? `${direction === "arrivals" ? "Ankommande flyg" : "Avgångar"} ${airportShortName} terminal ${terminal} – idag och imorgon | ankomster.nu`
      : `${directionWord} ${airportShortName} (${iataCode}) – idag och imorgon | ankomster.nu`;

    const metaDescription = getMetaDescription(
      iataCode,
      airportName,
      direction,
      terminal,
    );

    const canonicalUrl = `https://ankomster.nu${getAirportPath(iataCode, direction, terminal)}`;

    const terminals = SwedaviaAirports.getTerminals(iataCode);
    const terminalLinks =
      terminals.length > 0
        ? [
            {
              label: "Alla",
              href: getAirportPath(iataCode, direction),
              current: terminal === undefined,
            },
            ...terminals.map((t) => ({
              label: `Terminal ${t}`,
              href: getAirportPath(iataCode, direction, t),
              current: terminal === t,
            })),
          ]
        : [];

    res.setHeader("Cache-Control", "public, max-age=30");

    res.render("airport", {
      airportCode: params,
      airportName,
      terminalLinks,
      homeHref,
      flights,
      oldFlights,
      refreshFlightsUrl,
      switchDirection,
      title,
      pageTitle,
      schemaItemProps,
      metaDescription,
      canonicalUrl,
    });
  }

  async flights(req: Request, res: Response) {
    try {
      const params = z
        .object({
          iataCode: SwedaviaAirportsSchema,
        })
        .safeParse(req.params);

      if (!params.success) {
        this.errorController.status404NotFound(req, res);
        return;
      }

      const { iataCode: iataCode } = params.data;

      const { direction, filter, terminal } = z
        .object({
          direction: DirectionSchema,
          filter: FilterSchema,
          terminal: z.string().optional(),
        })
        .parse(req.query);

      if (!isValidTerminal(iataCode, terminal)) {
        this.errorController.status404NotFound(req, res);
        return;
      }

      const flights = this.getFlightsForAirport(
        iataCode,
        direction,
        filter,
        terminal,
      );
      const schemaItemProps = getSchemaItemProps(direction);

      // This is refreshed every 30 seconds by the frontend, use half the time to avoid
      // race conditions where refreshes hit the cache
      res.set("Cache-Control", "public, max-age=15");

      res.render("partials/flights", {
        flights,
        schemaItemProps,
      });
    } catch (error) {
      console.error("Error fetching flight data:", error);
      res.status(500).send("Internal Server Error");
    }
  }

  private getFlightsForAirport(
    iataCode: SwedaviaAirports,
    direction: Direction,
    filter: Filter,
    terminal?: string,
  ) {
    const currentDateInSweden = getCurrentDateInSwedenYYYMMdd();
    const tomorrowsDateInSweden = getTomorrowsDateInSwedenYYYMMdd();

    const { flights: flightsToday } = this.swedaviaFlightsCache.get(
      iataCode,
      currentDateInSweden,
      direction,
    );
    const { flights: flightsTomorrow } = this.swedaviaFlightsCache.get(
      iataCode,
      tomorrowsDateInSweden,
      direction,
    );
    flightsToday.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    flightsTomorrow.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

    const cutOffTime =
      filter === "all" ? 0 : new Date().getTime() - 60 * 60 * 1_000;
    const tomorrowsDateAsDagenDenXMonth = formatInTimeZone(
      tomorrowsDateInSweden,
      "Europe/Stockholm",
      "EEEE'en den' d MMMM",
      { locale: sv },
    );
    const capitalizedTomorrowsDate =
      tomorrowsDateAsDagenDenXMonth.charAt(0).toUpperCase() +
      tomorrowsDateAsDagenDenXMonth.slice(1);

    // Only worth showing at airports with several terminals, unless the page already
    // shows a single terminal
    const showTerminal =
      terminal === undefined &&
      SwedaviaAirports.getTerminals(iataCode).length > 0;
    const toRow = (flight: Flight) => ({
      ...flight,
      airlineLabel: getAirlineLabel(flight.airline),
      details: getFlightDetails(flight, direction, showTerminal),
    });

    return [
      ...flightsToday.map(toRow),
      {
        type: "divider",
        text: capitalizedTomorrowsDate,
      },
      ...flightsTomorrow.map(toRow),
    ].filter(
      (departure) =>
        "type" in departure ||
        (departure.flightLegStatus !== "DEL" &&
          new Date(departure.timestamp).getTime() > cutOffTime &&
          (terminal === undefined || departure.terminal === `T${terminal}`)),
    );
  }
}

const DirectionSchema = z.enum(["arrivals", "departures"]).default("arrivals");
type Direction = z.infer<typeof DirectionSchema>;
const FilterSchema = z.enum(["all", "none"]).default("none");
type Filter = z.infer<typeof FilterSchema>;

const getTitleForDirection = (direction: Direction) => {
  switch (direction) {
    case "arrivals":
      return "Ankomster";
    case "departures":
      return "Avgångar";
  }
};

const getSchemaItemProps = (direction: Direction) => {
  return {
    time: direction === "arrivals" ? "arrivalTime" : "departureTime",
    airport: direction === "arrivals" ? "arrivalAirport" : "departureAirport",
  };
};

const getMetaDescription = (
  iataCode: SwedaviaAirports,
  airportName: string,
  direction: Direction,
  terminal?: string,
) => {
  const flightWord = direction === "arrivals" ? "Ankommande" : "Avgående";
  const preposition = direction === "arrivals" ? "till" : "från";
  const timesWord = direction === "arrivals" ? "ankomsttider" : "avgångstider";
  if (terminal) {
    const detailsWord = direction === "arrivals" ? "bagageband" : "gate";
    return `${flightWord} flyg ${preposition} ${airportName} terminal ${terminal} idag och imorgon, med ${detailsWord} och status. Uppdateras automatiskt – utan annonser.`;
  }
  if (iataCode === "ARN") {
    return `${flightWord} flyg ${preposition} Stockholm Arlanda (ARN) idag och imorgon, alla terminaler inkl. terminal 5. Uppdateras automatiskt – utan annonser.`;
  }
  return `${flightWord} flyg ${preposition} ${airportName} (${iataCode}) idag och imorgon. Uppdateras automatiskt – live ${timesWord} utan annonser.`;
};

// The canonical path of an airport page, e.g. /airports/ARN/departures/terminal/5
export const getAirportPath = (
  iataCode: SwedaviaAirports,
  direction: Direction,
  terminal?: string,
) => {
  const directionPath = direction === "departures" ? "/departures" : "";
  const terminalPath = terminal ? `/terminal/${terminal}` : "";
  return `/airports/${iataCode}${directionPath}${terminalPath}`;
};

const isValidTerminal = (
  iataCode: SwedaviaAirports,
  terminal: string | undefined,
) =>
  terminal === undefined ||
  SwedaviaAirports.getTerminals(iataCode).includes(terminal);
