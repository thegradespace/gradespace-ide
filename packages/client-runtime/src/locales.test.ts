import { describe, expect, it } from "vite-plus/test";

import { resolveLocaleSelection } from "./locales.ts";

const SUPPORTED = ["en", "pt-BR", "zh"];

describe("resolveLocaleSelection", () => {
  it.each([
    [["pt-BR-u-nu-latn", "en-GB"], "pt-BR", "pt-BR-u-nu-latn"],
    [["zh-TW-u-nu-latn", "en-US"], "en", "en-US"],
  ] as const)("system languages %j", (systemLocales, catalogLocale, formattingLocale) => {
    expect(resolveLocaleSelection("system", systemLocales, SUPPORTED, "en")).toEqual({
      catalogLocale,
      formattingLocale,
    });
  });

  it.each([
    ["en", ["en-GB", "fr-FR"], "en-GB"],
    ["en", ["en_GB"], "en-GB"],
    ["en", ["fr-FR", "en-AU"], "en-AU"],
    ["en", ["fr-FR"], "en"],
    ["pt-BR", ["pt-PT"], "pt-BR"],
    ["zh", ["zh-TW"], "zh"],
  ] as const)(
    "chosen %s over system languages %j formats as %s",
    (language, systemLocales, formattingLocale) => {
      expect(resolveLocaleSelection(language, systemLocales, SUPPORTED, "en")).toEqual({
        catalogLocale: language,
        formattingLocale,
      });
    },
  );
});
