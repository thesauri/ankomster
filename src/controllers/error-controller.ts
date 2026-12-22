import { NextFunction, Request, Response } from "express";
import { logger } from "../utils/logger.js";
import { getLanguage, getPathPrefix, Language, strings } from "../i18n.js";

// The error pages are in the language of the page that was asked for
const getLocals = (language: Language) => ({
  language,
  t: strings[language],
  homeHref: getPathPrefix(language) || "/",
});

export class ErrorController {
  status404NotFound(req: Request, res: Response): void {
    res.status(404).render("404", getLocals(getLanguage(req)));
  }
  status500InternalServerError(
    err: Error,
    req: Request,
    res: Response,
    next: NextFunction,
  ): void {
    logger.error(
      {
        err,
        req,
        res,
        next,
      },
      `An unexpected error occurred: ${err.message}`,
    );
    res.status(500).render("500", getLocals(getLanguage(req)));
  }
}
