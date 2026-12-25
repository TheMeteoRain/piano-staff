// What builds without DEVELOPMENT_TOOLS get for `virtual:import-capture`
// (vite.config.ts): nothing. The capture code is never called there, so
// none of it, and none of OpenTelemetry, is bundled.
export {}
