import { z } from "zod";

// Every field is optional: Swedavia omits fields that are not yet known (e.g. gate or
// baggage belt for flights far in the future), and the app should tolerate missing data
// rather than drop the whole response. The schemas only describe the fields the app reads;
// the unparsed response is stored as-is so that no data is lost.

const RemarkSchema = z.object({
  text: z.string(),
  indicator: z.string().optional(),
});

const BaseFlightSchema = z
  .object({
    flightId: z.string(),
    airlineOperator: z
      .object({
        iata: z.string(),
        icao: z.string(),
        name: z.string(),
      })
      .partial(),
    locationAndStatus: z
      .object({
        terminal: z.string(),
        gate: z.string(),
        flightLegStatus: z.string(),
        flightLegStatusSwedish: z.string(),
        flightLegStatusEnglish: z.string(),
      })
      .partial(),
    codeShareData: z.array(z.string()),
    flightLegIdentifier: z
      .object({
        flightId: z.string(),
        flightDepartureDateUtc: z.string(),
        departureAirportIata: z.string(),
        arrivalAirportIata: z.string(),
      })
      .partial(),
    remarksSwedish: z.array(RemarkSchema),
    remarksEnglish: z.array(RemarkSchema),
    // D = domestic, S = Schengen, I = international (non-Schengen)
    diIndicator: z.string(),
  })
  .partial();

const FlightTimeSchema = z
  .object({
    scheduledUtc: z.string(),
    estimatedUtc: z.string(),
    actualUtc: z.string(),
  })
  .partial();

const ArrivingFlightSchema = BaseFlightSchema.extend({
  departureAirportSwedish: z.string(),
  departureAirportEnglish: z.string(),
  arrivalTime: FlightTimeSchema,
  baggage: z
    .object({
      baggageClaimUnit: z.string(),
      firstBagUtc: z.string(),
      lastBagUtc: z.string(),
    })
    .partial(),
}).partial();

export type ArrivingFlight = z.infer<typeof ArrivingFlightSchema>;

const DepartingFlightSchema = BaseFlightSchema.extend({
  arrivalAirportEnglish: z.string(),
  arrivalAirportSwedish: z.string(),
  departureTime: FlightTimeSchema,
  checkIn: z
    .object({
      checkInDeskFrom: z.number(),
      checkInDeskTo: z.number(),
    })
    .partial(),
}).partial();

export type DepartingFlight = z.infer<typeof DepartingFlightSchema>;

const ArrivalsSchema = z.object({
  to: z.object({
    flightArrivalDate: z.string(),
  }),
  flights: z.array(ArrivingFlightSchema),
});

const DeparturesSchema = z.object({
  from: z.object({
    flightDepartureDate: z.string(),
  }),
  flights: z.array(DepartingFlightSchema),
});

export const SwedaviaResponseSchema = z.union([
  ArrivalsSchema,
  DeparturesSchema,
]);
export type SwedaviaResponse = z.infer<typeof SwedaviaResponseSchema>;

export type SwedaviaClientResult = {
  // The response exactly as Swedavia sent it, including fields the app does not use yet
  raw: { flights: unknown[] };
  parsed: SwedaviaResponse;
};
