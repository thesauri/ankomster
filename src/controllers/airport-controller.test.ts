import { Request, Response } from "express";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, test, expect, vi } from "vitest";
import { AirportController } from "./airport-controller.js";
import { ErrorController } from "./error-controller.js";
import { SqliteSwedaviaFlightsCache } from "../models/sqlite-swedavia-flights-cache.js";
import { getCurrentDateInSwedenYYYMMdd } from "../utils/dates.js";

describe("get", () => {
  const errorController = new ErrorController();

  test("sets 404 if parameters are missing", async () => {
    const airportController = new AirportController(
      new SqliteSwedaviaFlightsCache(await getTemporarySqliteFilePath()),
      errorController,
    );

    const response = {
      status: vi.fn().mockReturnThis(),
      render: vi.fn(),
    } as unknown as Response;
    airportController.get({} as Request, response);
    expect(response.status).toHaveBeenCalledWith(404);
    expect(response.render).toHaveBeenCalledWith("404", expect.anything());
  });

  test("renders an empty page if no flights are missing from the cache", async () => {
    const airportController = new AirportController(
      new SqliteSwedaviaFlightsCache(await getTemporarySqliteFilePath()),
      errorController,
    );

    const response = {
      setHeader: vi.fn(),
      render: vi.fn(),
    } as unknown as Response;
    airportController.get(
      {
        params: {
          iataCode: "GOT",
          direction: "arrivals",
        },
        query: {},
      } as unknown as Request,
      response,
    );

    expect(response.render).toHaveBeenCalledWith(
      "airport",
      expect.objectContaining({
        flights: expect.any(Array),
      }),
    );
  });

  test("renders flights from the cache", async () => {
    const flightsCache = new SqliteSwedaviaFlightsCache(await getTemporarySqliteFilePath())
    const airportController = new AirportController(
      flightsCache,
      errorController,
    );

    const response = {
      setHeader: vi.fn(),
      render: vi.fn(),
    } as unknown as Response;

    flightsCache.upsert("GOT", getCurrentDateInSwedenYYYMMdd(), "arrivals", [{
      timestamp: `${getCurrentDateInSwedenYYYMMdd()}T00:00:00.000Z`,
      airport: "ARN",
      flightNumber: "SK67",
      flightLegStatus: ""
    }], "")

    airportController.get(
      {
        params: {
          iataCode: "GOT",
          direction: "arrivals",
        },
        query: { filter: "all" },
      } as unknown as Request,
      response,
    );

    expect(response.render).toHaveBeenCalledWith(
      "airport",
      expect.objectContaining({
        flights: expect.arrayContaining([
          expect.objectContaining({ flightNumber: "SK67" }),
        ]),
      }),
    );
  })
});

describe("terminal pages", () => {
  const errorController = new ErrorController();

  const renderAirportPage = async (params: Record<string, string>) => {
    const flightsCache = new SqliteSwedaviaFlightsCache(
      await getTemporarySqliteFilePath(),
    );
    const today = getCurrentDateInSwedenYYYMMdd();
    flightsCache.upsert(
      "ARN",
      today,
      "arrivals",
      [
        {
          timestamp: `${today}T00:00:00.000Z`,
          airport: "Helsingfors",
          flightNumber: "AY809",
          flightLegStatus: "SCH",
          terminal: "T2",
        },
        {
          timestamp: `${today}T00:05:00.000Z`,
          airport: "Amsterdam",
          flightNumber: "KL1223",
          flightLegStatus: "SCH",
          terminal: "T5",
        },
      ],
      "",
    );
    const response = {
      setHeader: vi.fn(),
      render: vi.fn(),
      status: vi.fn().mockReturnThis(),
    } as unknown as Response;
    await new AirportController(flightsCache, errorController).get(
      { params, query: { filter: "all" } } as unknown as Request,
      response,
    );
    return response;
  };

  test("shows only the flights of the terminal", async () => {
    const response = await renderAirportPage({
      iataCode: "ARN",
      terminal: "5",
    });

    const [, locals] = vi.mocked(response.render).mock.calls[0];
    expect(locals).toMatchObject({
      canonicalUrl: "https://ankomster.nu/airports/ARN/terminal/5",
      metaDescription:
        "Ankomster till Stockholm Arlanda terminal 5 idag och imorgon, live med bagageband och förseningar. Uppdateras varje minut, utan annonser.",
      pageTitle:
        "Ankommande flyg Arlanda terminal 5 – idag och imorgon | ankomster.nu",
      refreshFlightsUrl:
        "/airports/ARN/flights?direction=arrivals&filter=all&terminal=5",
    });
    const flightNumbers = (locals as unknown as { flights: { flightNumber?: string }[] })
      .flights.flatMap(({ flightNumber }) => flightNumber ?? []);
    expect(flightNumbers).toEqual(["KL1223"]);
  });

  test("links to the other terminals", async () => {
    const response = await renderAirportPage({
      iataCode: "ARN",
      direction: "departures",
      terminal: "2",
    });

    expect(response.render).toHaveBeenCalledWith(
      "airport",
      expect.objectContaining({
        terminalLinks: [
          { label: "Alla", href: "/airports/ARN/departures", current: false },
          {
            label: "Terminal 2",
            href: "/airports/ARN/departures/terminal/2",
            current: true,
          },
          {
            label: "Terminal 5",
            href: "/airports/ARN/departures/terminal/5",
            current: false,
          },
        ],
      }),
    );
  });

  test.each([
    ["ARN", "9"],
    ["GOT", "1"],
  ])("returns 404 for %s terminal %s", async (iataCode, terminal) => {
    const response = await renderAirportPage({ iataCode, terminal });

    expect(response.status).toHaveBeenCalledWith(404);
    expect(response.render).toHaveBeenCalledWith("404", expect.anything());
  });
});

describe("English pages", () => {
  const errorController = new ErrorController();

  const renderEnglishAirportPage = async (params: Record<string, string>) => {
    const flightsCache = new SqliteSwedaviaFlightsCache(
      await getTemporarySqliteFilePath(),
    );
    const today = getCurrentDateInSwedenYYYMMdd();
    flightsCache.upsert(
      "ARN",
      today,
      "arrivals",
      [
        {
          timestamp: `${today}T00:00:00.000Z`,
          airport: "Helsingfors",
          airportEnglish: "Helsinki",
          flightNumber: "AY809",
          remarks: "Landat 01:58",
          remarksEnglish: "Landed 01:58",
          flightLegStatus: "LAN",
          terminal: "T2",
          baggageClaimUnit: "2",
        },
      ],
      "",
    );
    const response = {
      setHeader: vi.fn(),
      render: vi.fn(),
      status: vi.fn().mockReturnThis(),
    } as unknown as Response;
    await new AirportController(flightsCache, errorController).get(
      { baseUrl: "/en", params, query: { filter: "all" } } as unknown as Request,
      response,
    );
    const [, locals] = vi.mocked(response.render).mock.calls[0];
    return locals as unknown as Record<string, unknown>;
  };

  test("shows the flights in English", async () => {
    const locals = await renderEnglishAirportPage({ iataCode: "ARN" });

    expect(locals).toMatchObject({
      language: "en",
      pageTitle:
        "Arlanda Airport Arrivals (ARN) – Today & Tomorrow | ankomster.nu",
      canonicalUrl: "https://ankomster.nu/en/airports/ARN",
      metaDescription:
        "Live arrivals at Stockholm Arlanda (ARN) today and tomorrow, with terminal, baggage belt and delays. Updated every minute, no ads.",
      refreshFlightsUrl: "/en/airports/ARN/flights?direction=arrivals&filter=all",
      homeHref: "/en",
      switchDirection: {
        label: "See departures",
        href: "/en/airports/ARN/departures",
      },
    });
    expect(locals.flights).toContainEqual(
      expect.objectContaining({
        airport: "Helsinki",
        remarks: "Landed 01:58",
        details: [
          { short: "T2", long: "Terminal\u00a02" },
          { short: "Belt\u00a02", long: "Baggage\u00a0belt\u00a02" },
        ],
      }),
    );
  });

  test("links the Swedish and English versions of a page to each other", async () => {
    const locals = await renderEnglishAirportPage({
      iataCode: "ARN",
      direction: "departures",
      terminal: "5",
    });

    expect(locals).toMatchObject({
      pageTitle:
        "Arlanda Terminal 5 Departures – Today & Tomorrow | ankomster.nu",
      alternateUrls: [
        {
          hreflang: "sv",
          href: "https://ankomster.nu/airports/ARN/departures/terminal/5",
        },
        {
          hreflang: "en",
          href: "https://ankomster.nu/en/airports/ARN/departures/terminal/5",
        },
        {
          hreflang: "x-default",
          href: "https://ankomster.nu/airports/ARN/departures/terminal/5",
        },
      ],
      languageLinks: [
        {
          language: "sv",
          code: "SV",
          label: "På svenska",
          href: "/airports/ARN/departures/terminal/5",
          current: false,
        },
        {
          language: "en",
          code: "EN",
          label: "In English",
          href: "/en/airports/ARN/departures/terminal/5",
          current: true,
        },
      ],
    });
  });
});

const getTemporarySqliteFilePath = async () => {
  const randomTmpDirectory = await mkdtemp(
    join(tmpdir(), "airport-controller-test-"),
  );
  return join(randomTmpDirectory, "db.sqlite3");
};

describe("start page", () => {
  const renderStartPage = async (request: Record<string, unknown>) => {
    const response = {
      setHeader: vi.fn(),
      render: vi.fn(),
      redirect: vi.fn(),
    } as unknown as Response;
    new AirportController(
      new SqliteSwedaviaFlightsCache(await getTemporarySqliteFilePath()),
      new ErrorController(),
    ).all({ baseUrl: "", query: {}, ...request } as unknown as Request, response);
    return response;
  };

  test.each([
    ["", "/", "arrivals", "https://ankomster.nu/"],
    ["", "/departures", "departures", "https://ankomster.nu/departures"],
    ["/en", "/", "arrivals", "https://ankomster.nu/en"],
    ["/en", "/departures", "departures", "https://ankomster.nu/en/departures"],
  ])(
    "shows %s%s with the %s",
    async (baseUrl, path, direction, canonicalUrl) => {
      const response = await renderStartPage({ baseUrl, path });

      expect(response.render).toHaveBeenCalledWith(
        "index",
        expect.objectContaining({ direction, canonicalUrl }),
      );
    },
  );

  test.each([
    ["", "/departures"],
    ["/en", "/en/departures"],
  ])(
    "redirects the old departures URL under '%s' to %s",
    async (baseUrl, location) => {
      const response = await renderStartPage({
        baseUrl,
        path: "/",
        query: { direction: "departures" },
      });

      expect(response.redirect).toHaveBeenCalledWith(301, location);
      expect(response.render).not.toHaveBeenCalled();
    },
  );
});
