# Ankomster.nu

![ui](.readme-images/ui.webp)

Arrival and departure times for Swedavia's airports in Sweden.
Designed to mimic the look and feel of the physical arrival and departure boards at the airports.
It also loads blazingly fast on slow in-flight Wi-Fi, thanks to the use of server-side rendering with minimal dependencies.

[ankomster.nu](https://ankomster.nu)

## Features

- Arrival and departure times for today's and tomorrow's flights
- Terminal, baggage belt and gate, and pages per terminal at Arlanda
- Every page in English too, under /en, e.g. /en/airports/GOT
- Automatic updates every 30 seconds, and right away when returning to the page
- About 10 KB page size (gzipped) for Arlanda's busiest page, with no external dependencies except analytics

## Development

1. Request a [Swedavia API key](https://apideveloper.swedavia.se)
2. Clone the repository
3. Install dependencies with `npm install`
4. Start the development server with `SWEDAVIA_API_KEY=key-here npm run start:dev`
5. Open [http://localhost:8080](http://localhost:8080) in your browser
