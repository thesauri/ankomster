import compression from "compression";
import { join } from "node:path";
import express, { NextFunction, Request, Response } from "express";
import pinoHttp from "pino-http";
import { logger } from "./utils/logger.js";
import { updateSwedaviaFlightsCache } from "./jobs/update-swedavia-flights-cache.js";
import { SqliteSwedaviaFlightsCache } from "./models/sqlite-swedavia-flights-cache.js";
import { AirportController } from "./controllers/airport-controller.js";
import { ErrorController } from "./controllers/error-controller.js";
import { RedirectionController } from "./controllers/redirection-controller.js";
import { SitemapController } from "./controllers/sitemap-controller.js";
import { RobotsController } from "./controllers/robots-controller.js";

const PORT = process.env.PORT || 8080;
const refreshIntervalMillis = 60 * 1_000;
const app = express();
const swedaviaFlightsCache = new SqliteSwedaviaFlightsCache(
  process.env.DATABASE_PATH || "swedavia-flights-cache.sqlite3",
);
const errorController = new ErrorController();
const airportController = new AirportController(
  swedaviaFlightsCache,
  errorController,
);
const redirectionController = new RedirectionController();
const sitemapController = new SitemapController();
const robotsController = new RobotsController();

app.set("view engine", "ejs");

app.use(pinoHttp({ logger }));

app.use(compression());

app.use(redirectionController.redirectWwwwSubdomain);
app.use(redirectionController.redirectLegacyAirportUrls);

// Icons and other files that rarely change, from public/ next to src/ and build/
app.use(
  express.static(join(import.meta.dirname, "..", "public"), { maxAge: "7d" }),
);

app.get("/sitemap.xml", sitemapController.get);
app.get("/robots.txt", robotsController.get);

// The same pages in Swedish and, under /en, in English
const pages = express.Router();
pages.get("/", airportController.all);
pages.get("/departures", airportController.all);
pages.get("/airports/:iataCode", airportController.get);
pages.get("/airports/:iataCode/flights", airportController.flights);
pages.get("/airports/:iataCode/:direction", airportController.get);
pages.get("/airports/:iataCode/terminal/:terminal", airportController.get);
pages.get(
  "/airports/:iataCode/:direction/terminal/:terminal",
  airportController.get,
);
app.use("/en", pages);
app.use(pages);

app.get("/up", (_, res) => {
  res.send("I'm up!");
});

app.get("/500", (req, res, next) => {
  if (process.env.NODE_ENV !== "production") {
    throw new Error("Test error");
  }
  next();
});

app.use(errorController.status404NotFound);
app.use(errorController.status500InternalServerError);

app.listen(PORT, () => {
  logger.info(`Listening on port ${PORT}`);
});

const updateSwedaviaFlightsCachePeriodically = async () => {
  await updateSwedaviaFlightsCache(swedaviaFlightsCache);

  setInterval(async () => {
    await updateSwedaviaFlightsCache(swedaviaFlightsCache);
  }, refreshIntervalMillis);
};

void updateSwedaviaFlightsCachePeriodically();
