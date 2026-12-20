import { describe, expect, test } from "vitest";
import { getAirlineLabel, getFlightDetails } from "./flight-details.js";

const NBSP = " ";

const flight = {
  timestamp: "2026-12-19T15:40:00Z",
  airport: "Amsterdam",
  flightNumber: "KL1223",
  flightLegStatus: "LAN",
  terminal: "T5",
  gate: "E10",
  baggageClaimUnit: "5",
  firstBagTimestamp: "2026-12-19T16:00:06Z",
  lastBagTimestamp: "2026-12-19T16:19:33Z",
};

describe("getFlightDetails", () => {
  test("shows terminal, baggage belt and last bag for arrivals", () => {
    expect(getFlightDetails(flight, "arrivals", true)).toEqual([
      { short: "T5", long: `Terminal${NBSP}5` },
      { short: `Band${NBSP}5`, long: `Bagageband${NBSP}5` },
      { short: `Sista${NBSP}bagage`, long: "Sista bagage 17:19" },
    ]);
  });

  test("shows the details in English", () => {
    expect(getFlightDetails(flight, "arrivals", true, "en")).toEqual([
      { short: "T5", long: `Terminal${NBSP}5` },
      { short: `Belt${NBSP}5`, long: `Baggage${NBSP}belt${NBSP}5` },
      { short: `Last${NBSP}bag`, long: "Last bag 17:19" },
    ]);
  });

  test("shows the first bag until the last bag is out", () => {
    const details = getFlightDetails(
      { ...flight, lastBagTimestamp: undefined },
      "arrivals",
      false,
    );

    expect(details).toContainEqual({
      short: `Första${NBSP}bagage`,
      long: "Första bagage 17:00",
    });
  });

  test("shows the gate, not the baggage belt, for departures", () => {
    expect(getFlightDetails(flight, "departures", false)).toEqual([
      { short: `Gate${NBSP}E10`, long: `Gate${NBSP}E10` },
    ]);
  });

  test("hides the terminal at airports with a single terminal", () => {
    const details = getFlightDetails(flight, "departures", false);

    expect(details.map(({ short }) => short)).not.toContain("T5");
  });

  test("shows nothing when the details are not known yet", () => {
    expect(
      getFlightDetails(
        {
          timestamp: flight.timestamp,
          airport: flight.airport,
          flightNumber: flight.flightNumber,
          flightLegStatus: "SCH",
        },
        "arrivals",
        true,
      ),
    ).toEqual([]);
  });
});

describe("getAirlineLabel", () => {
  test.each([
    ["SAS Scandinavian Airlines", "SAS"],
    ["Ryanair Ltd", "Ryanair"],
    ["Pegasus Airlines", "Pegasus"],
    ["Wizz Air Malta", "Wizz Air"],
    ["TAP  Portugal", "TAP Portugal"],
    ["British Airways", "British Airways"],
    [undefined, undefined],
  ])("%s is shown as %s", (name, label) => {
    expect(getAirlineLabel(name)).toBe(label);
  });
});
