import { Request, Response } from "express";
import {
  SwedaviaAirports,
  type SwedaviaAirports as SwedaviaAirportCode,
} from "../services/swedavia-airports.js";

const BASE_URL = "https://ankomster.nu";

export class SitemapController {
  get = (_req: Request, res: Response): void => {
    const paths = [
      "/",
      "/?direction=departures",
      ...SwedaviaAirports.getAllAirports().flatMap(({ iataCode }) => [
        `/airports/${iataCode}`,
        `/airports/${iataCode}/departures`,
        ...SwedaviaAirports.getTerminals(
          iataCode as SwedaviaAirportCode,
        ).flatMap((terminal) => [
          `/airports/${iataCode}/terminal/${terminal}`,
          `/airports/${iataCode}/departures/terminal/${terminal}`,
        ]),
      ]),
    ];
    // Every page also exists in English under /en, e.g. /en/airports/GOT
    const urls = [
      ...paths.map((path) => `${BASE_URL}${path}`),
      ...paths.map(
        (path) =>
          `${BASE_URL}/en${path === "/" ? "" : path.replace(/^\/\?/, "?")}`,
      ),
    ];

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map((url) => `  <url><loc>${url}</loc></url>`),
      "</urlset>",
    ].join("\n");

    res.setHeader("Content-Type", "application/xml");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(xml);
  };
}
