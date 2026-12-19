import { Flight } from "../models/sqlite-swedavia-flights-cache.js";

// A detail is shown in a short form on narrow screens and a long form on wider ones,
// so that the flights table never needs horizontal scrolling on a phone. Short labels
// use non-breaking spaces (NBSP) so that e.g. "Band 6" never breaks across lines.
export type FlightDetail = { short: string; long: string };

const NBSP = "\u00a0";

type Direction = "arrivals" | "departures";

export const getFlightDetails = (
  flight: Flight,
  direction: Direction,
  showTerminal: boolean,
): FlightDetail[] => {
  const details: FlightDetail[] = [];

  const terminal = flight.terminal?.replace(/^T/, "");
  if (showTerminal && terminal) {
    details.push({ short: `T${terminal}`, long: `Terminal${NBSP}${terminal}` });
  }

  if (direction === "arrivals") {
    if (flight.baggageClaimUnit) {
      details.push({
        short: `Band${NBSP}${flight.baggageClaimUnit}`,
        long: `Bagageband${NBSP}${flight.baggageClaimUnit}`,
      });
    }
    if (flight.lastBagTimestamp) {
      // Like on the boards at the airports, phones only show that the last bag is out
      details.push({
        short: `Sista${NBSP}bagage`,
        long: `Sista bagage ${formatTime(flight.lastBagTimestamp)}`,
      });
    } else if (flight.firstBagTimestamp) {
      details.push({
        short: `Första${NBSP}bagage`,
        long: `Första bagage ${formatTime(flight.firstBagTimestamp)}`,
      });
    }
  } else if (flight.gate) {
    const text = `Gate${NBSP}${flight.gate}`;
    details.push({ short: text, long: text });
  }

  return details;
};

const airlineLabels: Record<string, string> = {
  "SAS Scandinavian Airlines": "SAS",
  "Wizz Air Malta": "Wizz Air",
};

// Keeps airline names short enough to fit on one line on phones, e.g.
// "Pegasus Airlines" becomes "Pegasus" and "Ryanair Ltd" becomes "Ryanair"
export const getAirlineLabel = (name: string | undefined) => {
  if (!name) {
    return undefined;
  }
  const normalized = name.replace(/\s+/g, " ").trim();
  return (
    airlineLabels[normalized] ?? normalized.replace(/ (Airlines|Ltd)$/, "")
  );
};

const formatTime = (timestamp: string) =>
  new Date(timestamp).toLocaleTimeString("sv-SE", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Stockholm",
  });
