import { z } from "zod";

const getAllAirports = (): { iataCode: string; name: string }[] => {
  return Object.entries(namesByIataCode).map(([iataCode, name]) => ({
    iataCode,
    name,
  }));
};
const getName = (iataCode: SwedaviaAirports) => namesByIataCode[iataCode];
const getShortName = (iataCode: SwedaviaAirports) => shortNamesByIataCode[iataCode];
// Terminal numbers for airports with more than one terminal. At the other airports all
// flights use the same terminal, so it is not worth showing.
const getTerminals = (iataCode: SwedaviaAirports): string[] =>
  terminalsByIataCode[iataCode] ?? [];

export const SwedaviaAirports = {
  getAllAirports,
  getName,
  getShortName,
  getTerminals,
};

export const SwedaviaAirportsSchema = z.union([
  z.literal("ARN"),
  z.literal("GOT"),
  z.literal("BMA"),
  z.literal("MMX"),
  z.literal("LLA"),
  z.literal("UME"),
  z.literal("OSD"),
  z.literal("VBY"),
  z.literal("RNB"),
  z.literal("KRN"),
]);
export type SwedaviaAirports = z.infer<typeof SwedaviaAirportsSchema>;

const namesByIataCode = {
  ARN: "Stockholm Arlanda",
  GOT: "Göteborg Landvetter",
  BMA: "Stockholm Bromma",
  MMX: "Malmö Sturup",
  LLA: "Luleå",
  UME: "Umeå",
  OSD: "Östersund",
  VBY: "Visby",
  RNB: "Ronneby",
  KRN: "Kiruna",
};

const shortNamesByIataCode: Record<SwedaviaAirports, string> = {
  ARN: "Arlanda",
  GOT: "Landvetter",
  BMA: "Bromma",
  MMX: "Malmö Sturup",
  LLA: "Luleå",
  UME: "Umeå",
  OSD: "Östersund",
  VBY: "Visby",
  RNB: "Ronneby",
  KRN: "Kiruna",
};

const terminalsByIataCode: Partial<Record<SwedaviaAirports, string[]>> = {
  ARN: ["2", "5"],
};
