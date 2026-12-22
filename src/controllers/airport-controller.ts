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
import { enGB, sv } from "date-fns/locale";
import { ErrorController } from "./error-controller.js";
import { getAirlineLabel, getFlightDetails } from "./flight-details.js";
import {
  getCurrentDateInSwedenYYYMMdd,
  getTomorrowsDateInSwedenYYYMMdd,
} from "../utils/dates.js";
import {
  getLanguage,
  getPathPrefix,
  Language,
  languages,
  strings,
} from "../i18n.js";

const BASE_URL = "https://ankomster.nu";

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
    const language = getLanguage(req);
    // The departures used to be at /?direction=departures, which search engines and
    // bookmarks may still have
    if (req.query.direction === "departures") {
      res.redirect(301, getHomePath("departures", language));
      return;
    }
    const t = strings[language];
    const direction: Direction =
      req.path === "/departures" ? "departures" : "arrivals";
    const title = t[direction];
    const airports = SwedaviaAirports.getAllAirports().map(
      ({ iataCode, name }) => ({
        href: getAirportPath(
          iataCode as SwedaviaAirports,
          direction,
          undefined,
          language,
        ),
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

    const pathsByLanguage = {
      sv: getHomePath(direction, "sv"),
      en: getHomePath(direction, "en"),
    };

    const pageTitle = {
      sv:
        direction === "departures"
          ? "Avgångar live – svenska flygplatser | ankomster.nu"
          : "Ankomster live – svenska flygplatser | ankomster.nu",
      en:
        direction === "departures"
          ? "Live Departures – Swedish Airports | ankomster.nu"
          : "Live Arrivals – Swedish Airports | ankomster.nu",
    }[language];

    res.render("index", {
      airports,
      direction,
      title,
      pageTitle,
      ...getLanguageLocals(language, pathsByLanguage),
    });
  }

  async get(req: Request, res: Response) {
    const language = getLanguage(req);
    const t = strings[language];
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
      language,
    );

    const homeHref = getHomePath(direction, language);

    const title = t[direction];
    const switchDirection =
      direction === "arrivals"
        ? {
            label: t.seeDepartures,
            href: getAirportPath(iataCode, "departures", terminal, language),
          }
        : {
            label: t.seeArrivals,
            href: getAirportPath(iataCode, "arrivals", terminal, language),
          };
    const oldFlights =
      filter !== "all"
        ? {
            href: `?filter=all`,
          }
        : undefined;

    const terminalQuery = terminal ? `&terminal=${terminal}` : "";
    const refreshFlightsUrl = `${getPathPrefix(language)}/airports/${iataCode}/flights?direction=${direction}&filter=${filter}${terminalQuery}`;

    const schemaItemProps = getSchemaItemProps(direction);

    const airportName = SwedaviaAirports.getName(iataCode);
    const pageTitle = getPageTitle(iataCode, direction, terminal, language);

    const metaDescription = getMetaDescription(
      iataCode,
      airportName,
      direction,
      terminal,
      language,
    );

    const pathsByLanguage = {
      sv: getAirportPath(iataCode, direction, terminal, "sv"),
      en: getAirportPath(iataCode, direction, terminal, "en"),
    };

    const terminals = SwedaviaAirports.getTerminals(iataCode);
    const terminalLinks =
      terminals.length > 0
        ? [
            {
              label: t.allTerminals,
              href: getAirportPath(iataCode, direction, undefined, language),
              current: terminal === undefined,
            },
            ...terminals.map((terminalNumber) => ({
              label: `Terminal ${terminalNumber}`,
              href: getAirportPath(
                iataCode,
                direction,
                terminalNumber,
                language,
              ),
              current: terminal === terminalNumber,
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
      direction,
      ...getLanguageLocals(language, pathsByLanguage),
    });
  }

  async flights(req: Request, res: Response) {
    try {
      const language = getLanguage(req);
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
        language,
      );
      const schemaItemProps = getSchemaItemProps(direction);

      // This is refreshed every 30 seconds by the frontend, use half the time to avoid
      // race conditions where refreshes hit the cache
      res.set("Cache-Control", "public, max-age=15");

      res.render("partials/flights", {
        flights,
        schemaItemProps,
        direction,
        t: strings[language],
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
    language: Language = "sv",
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
    // E.g. "Måndagen den 21 december" or "Monday 21 December"
    const tomorrowsDate = formatInTimeZone(
      tomorrowsDateInSweden,
      "Europe/Stockholm",
      language === "en" ? "EEEE d MMMM" : "EEEE'en den' d MMMM",
      { locale: language === "en" ? enGB : sv },
    );
    const capitalizedTomorrowsDate =
      tomorrowsDate.charAt(0).toUpperCase() + tomorrowsDate.slice(1);

    // Only worth showing at airports with several terminals, unless the page already
    // shows a single terminal
    const showTerminal =
      terminal === undefined &&
      SwedaviaAirports.getTerminals(iataCode).length > 0;
    const toRow = (flight: Flight) => ({
      ...flight,
      // Swedavia names the airports and writes the remarks in both languages, e.g.
      // "Helsingfors" and "Helsinki", or "Landat 16:33" and "Landed 16:33"
      ...(language === "en" && {
        airport: flight.airportEnglish ?? flight.airport,
        remarks: flight.remarksEnglish ?? flight.remarks,
      }),
      airlineLabel: getAirlineLabel(flight.airline),
      details: getFlightDetails(flight, direction, showTerminal, language),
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

const getSchemaItemProps = (direction: Direction) => {
  return {
    time: direction === "arrivals" ? "arrivalTime" : "departureTime",
    airport: direction === "arrivals" ? "arrivalAirport" : "departureAirport",
  };
};

// The locals every page needs to tell browsers, search engines and visitors about the
// same page in the other language
const getLanguageLocals = (
  language: Language,
  pathsByLanguage: Record<Language, string>,
) => {
  const t = strings[language];
  return {
    language,
    t,
    canonicalUrl: `${BASE_URL}${pathsByLanguage[language]}`,
    alternateUrls: [
      { hreflang: "sv", href: `${BASE_URL}${pathsByLanguage.sv}` },
      { hreflang: "en", href: `${BASE_URL}${pathsByLanguage.en}` },
      { hreflang: "x-default", href: `${BASE_URL}${pathsByLanguage.sv}` },
    ],
    languageLinks: languages.map((other) => ({
      ...other,
      href: pathsByLanguage[other.language],
      current: other.language === language,
    })),
  };
};

// Titles follow what people search for, e.g. "ankomster landvetter" or
// "landvetter arrivals"
const getPageTitle = (
  iataCode: SwedaviaAirports,
  direction: Direction,
  terminal: string | undefined,
  language: Language,
) => {
  const airportShortName = SwedaviaAirports.getShortName(iataCode);
  if (language === "en") {
    const directionWord = strings.en[direction];
    return terminal
      ? `${airportShortName} Terminal ${terminal} ${directionWord} – Today & Tomorrow | ankomster.nu`
      : `${airportShortName} Airport ${directionWord} (${iataCode}) – Today & Tomorrow | ankomster.nu`;
  }
  return terminal
    ? `${direction === "arrivals" ? "Ankommande flyg" : "Avgångar"} ${airportShortName} terminal ${terminal} – idag och imorgon | ankomster.nu`
    : `${strings.sv[direction]} ${airportShortName} (${iataCode}) – idag och imorgon | ankomster.nu`;
};

// Says what the page shows, in the words people search with, so that search engines
// show it under the title rather than a few stale rows from the flights table
const getMetaDescription = (
  iataCode: SwedaviaAirports,
  airportName: string,
  direction: Direction,
  terminal: string | undefined,
  language: Language,
) => {
  const place = terminal
    ? `${airportName} terminal ${terminal}`
    : `${airportName} (${iataCode})`;
  // The terminal is only worth mentioning at airports with several of them
  const showsTerminal =
    terminal === undefined &&
    SwedaviaAirports.getTerminals(iataCode).length > 0;
  if (language === "en") {
    const details = [
      ...(showsTerminal ? ["terminal"] : []),
      direction === "arrivals" ? "baggage belt" : "gate",
    ].join(", ");
    const flights =
      direction === "arrivals"
        ? `Live arrivals at ${place}`
        : `Live departures from ${place}`;
    return `${flights} today and tomorrow, with ${details} and delays. Updated every minute, no ads.`;
  }
  const details = [
    ...(showsTerminal ? ["terminal"] : []),
    direction === "arrivals" ? "bagageband" : "gate",
  ].join(", ");
  const flights =
    direction === "arrivals"
      ? `Ankomster till ${place}`
      : `Avgångar från ${place}`;
  return `${flights} idag och imorgon, live med ${details} och förseningar. Uppdateras varje minut, utan annonser.`;
};

// The path of the home page, e.g. / or /en/departures
const getHomePath = (direction: Direction, language: Language) =>
  direction === "departures"
    ? `${getPathPrefix(language)}/departures`
    : getPathPrefix(language) || "/";

// The canonical path of an airport page, e.g. /en/airports/ARN/departures/terminal/5
export const getAirportPath = (
  iataCode: SwedaviaAirports,
  direction: Direction,
  terminal?: string,
  language: Language = "sv",
) => {
  const directionPath = direction === "departures" ? "/departures" : "";
  const terminalPath = terminal ? `/terminal/${terminal}` : "";
  return `${getPathPrefix(language)}/airports/${iataCode}${directionPath}${terminalPath}`;
};

const isValidTerminal = (
  iataCode: SwedaviaAirports,
  terminal: string | undefined,
) =>
  terminal === undefined ||
  SwedaviaAirports.getTerminals(iataCode).includes(terminal);
