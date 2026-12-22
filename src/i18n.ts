import { Request } from "express";

// The site is in Swedish. The same pages also exist in English under /en, for visitors
// searching in English, e.g. "landvetter arrivals".
export type Language = "sv" | "en";

export const getLanguage = (req: Request): Language =>
  req.baseUrl === "/en" ? "en" : "sv";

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
