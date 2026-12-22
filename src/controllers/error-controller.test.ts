import { NextFunction, Request, Response } from "express";
import { describe, expect, test, vi } from "vitest";
import { ErrorController } from "./error-controller.js";

const mockResponse = () =>
  ({
    status: vi.fn().mockReturnThis(),
    render: vi.fn(),
  }) as unknown as Response;

describe("ErrorController", () => {
  test.each([
    ["/airports/XXX", "", "sv", "/"],
    ["/en/airports/XXX", "", "en", "/en"],
    ["/en", "", "en", "/en"],
    ["/airports/ARN/terminal/9", "/en", "en", "/en"],
    // Only /en itself is English, not every path that starts with the letters
    ["/entre", "", "sv", "/"],
  ])(
    "renders the 404 page for %s (base URL '%s') in %s",
    (originalUrl, baseUrl, language, homeHref) => {
      const response = mockResponse();

      new ErrorController().status404NotFound(
        { originalUrl, baseUrl } as Request,
        response,
      );

      expect(response.status).toHaveBeenCalledWith(404);
      expect(response.render).toHaveBeenCalledWith(
        "404",
        expect.objectContaining({ language, homeHref }),
      );
    },
  );

  test("renders the 500 page in English for English pages", () => {
    const response = mockResponse();

    new ErrorController().status500InternalServerError(
      new Error("Test error"),
      { originalUrl: "/en/airports/ARN", baseUrl: "" } as Request,
      response,
      vi.fn() as NextFunction,
    );

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.render).toHaveBeenCalledWith(
      "500",
      expect.objectContaining({
        language: "en",
        t: expect.objectContaining({
          unexpectedError: expect.objectContaining({
            title: "An unexpected error occurred • ankomster.nu",
          }),
        }),
      }),
    );
  });
});
