import { Request } from "express";

// The site is in Swedish. The same pages also exist in English under /en, for visitors
// searching in English, e.g. "landvetter arrivals".
export type Language = "sv" | "en";

// Pages served by the /en router have it as base URL. Error pages for URLs that matched
// no route have none, so their language is read from the URL itself.
export const getLanguage = (req: Request): Language =>
  req.baseUrl === "/en" || /^\/en(\/|\?|$)/.test(req.originalUrl ?? "")
    ? "en"
    : "sv";

export const getPathPrefix = (language: Language) =>
  language === "en" ? "/en" : "";

export const strings = {
  sv: {
    arrivals: "Ankomster",
    departures: "Avgångar",
    seeArrivals: "Se ankomster",
    seeDepartures: "Se avgångar",
    airports: "Flygplatser",
    allTerminals: "Alla",
    showEarlierFlights: "Visa tidigare flyg",
    time: "Tid",
    otherAirport: { arrivals: "Destination", departures: "Destination" },
    flightNumber: "Flygnummer",
    remarks: "Anmärkningar",
    flightDataFrom: "Flygdata från Swedavia",
    sourceCode: "Källkod på GitHub",
    contact: "Kontakt",
    notFound: {
      title: "Flygplatsen kunde inte hittas • ankomster.nu",
      text: "Flygplatsen kunde inte hittas.",
    },
    unexpectedError: {
      title: "Ett oväntat fel inträffade • ankomster.nu",
      text: "Ett oväntat fel inträffade och flyginformationen kunde inte laddas. Skicka gärna ett e-post till",
      explain: "och förklara vad du försökte göra. Prova också att",
    },
    backToStart: "gå tillbaka till startsidan",
    belt: { short: "Band", long: "Bagageband" },
    firstBag: "Första bagage",
    lastBag: "Sista bagage",
    homeDescription:
      "Live ankomst- och avgångstider för Swedavias flygplatser i Sverige. Uppdateras varje minut. Inga annonser - endast aktuell flyginformation.",
  },
  en: {
    arrivals: "Arrivals",
    departures: "Departures",
    seeArrivals: "See arrivals",
    seeDepartures: "See departures",
    airports: "Airports",
    allTerminals: "All",
    showEarlierFlights: "Show earlier flights",
    time: "Time",
    otherAirport: { arrivals: "From", departures: "To" },
    flightNumber: "Flight",
    remarks: "Status",
    flightDataFrom: "Flight data from Swedavia",
    sourceCode: "Source code on GitHub",
    contact: "Contact",
    notFound: {
      title: "Airport not found • ankomster.nu",
      text: "The airport could not be found.",
    },
    unexpectedError: {
      title: "An unexpected error occurred • ankomster.nu",
      text: "An unexpected error occurred and the flight information could not be loaded. Please send an email to",
      explain: "and explain what you were trying to do. You can also try to",
    },
    backToStart: "go back to the start page",
    belt: { short: "Belt", long: "Baggage belt" },
    firstBag: "First bag",
    lastBag: "Last bag",
    homeDescription:
      "Live arrivals and departures at Swedavia's airports in Sweden, including Stockholm Arlanda and Göteborg Landvetter. Updated every minute. No ads, just flight information.",
  },
} as const;

export type Strings = (typeof strings)[Language];

// For the language switch, e.g. "SV | EN". Screen readers read the label instead of the
// code, in the language it is written in.
export const languages: { language: Language; code: string; label: string }[] =
  [
    { language: "sv", code: "SV", label: "På svenska" },
    { language: "en", code: "EN", label: "In English" },
  ];
