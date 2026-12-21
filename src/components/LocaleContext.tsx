"use client";

import { createContext, useContext } from "react";
import { DEFAULT_LOCALE, localePath, type Locale } from "@/lib/i18n";
import { t as translate } from "@/lib/localeOverlay";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

export function useT() {
  const locale = useLocale();
  return (key: string, params?: Record<string, string | number>, fallback?: string) =>
    translate(locale, key, params, fallback);
}

export function useLocaleHref() {
  const locale = useLocale();
  return (href: string) => localePath(locale, href);
}
