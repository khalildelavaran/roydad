import { useEffect } from 'react';
import type { Performance } from '../types/ticket.ts';
import {
  BRAND_DESCRIPTION,
  BRAND_FULL_TITLE,
  DEFAULT_SHARE_IMAGE,
  VENUE_DIRECTORY,
  type VenueDirectoryItem,
  absoluteAssetUrl,
  buildEventCanonicalUrl,
  buildFullJsonLdGraph,
  buildVenueCanonicalUrl,
  findVenueMeta,
  formatSeoTitle,
  trimDescriptionAtWord,
} from './seoSchema.ts';

function upsertMetaTag(
  selector: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string,
) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLinkTag(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertHreflangLink(hreflang: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(
    `link[rel="alternate"][hreflang="${hreflang}"]`,
  );
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'alternate');
    el.setAttribute('hreflang', hreflang);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

const DASHBOARD_TITLES: Record<'buyer' | 'organizer' | 'admin', string> = {
  buyer: 'داشبورد خریدار | تالار هنر پارس',
  organizer: 'داشبورد برگزارکننده | تالار هنر پارس',
  admin: 'داشبورد ادمین | تالار هنر پارس',
};

export function useDynamicSeoHead(
  performances: (Performance & { sessionBookings?: Record<string, string[]> })[],
  activePerformance?: Performance,
  activeVenueId?: string | null,
  venues: VenueDirectoryItem[] = VENUE_DIRECTORY,
  dashboardRole?: 'buyer' | 'organizer' | 'admin' | null,
) {
  useEffect(() => {
    try {
      if (dashboardRole) {
        document.title = DASHBOARD_TITLES[dashboardRole];
        upsertMetaTag('meta[name="robots"]', 'name', 'robots', 'noindex, nofollow');
        return;
      }
      upsertMetaTag(
        'meta[name="robots"]',
        'name',
        'robots',
        'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      );
      const origin = window.location.origin;
      const focusedVenue = activeVenueId
        ? venues.find((v) => v.id === activeVenueId)
        : undefined;

      const pathname = window.location.pathname || '/';
      const onEventPath = /^\/events\/[^/]+/.test(pathname);
      const eventVenueMeta =
        onEventPath && activePerformance ? findVenueMeta(activePerformance.venue, venues) : undefined;
      const geoVenue = focusedVenue ?? eventVenueMeta;

      const canonicalUrl = focusedVenue
        ? buildVenueCanonicalUrl(origin, focusedVenue.id)
        : onEventPath && activePerformance
          ? buildEventCanonicalUrl(origin, activePerformance.id)
          : `${origin}/`;

      const nextTitle = focusedVenue
        ? formatSeoTitle(`بلیط ${focusedVenue.name} (${focusedVenue.city})`)
        : onEventPath && activePerformance
          ? formatSeoTitle(`بلیط ${activePerformance.title}`)
          : BRAND_FULL_TITLE;

      const nextDesc = focusedVenue
        ? trimDescriptionAtWord(`${focusedVenue.summary} آدرس: ${focusedVenue.address}`, 158)
        : onEventPath && activePerformance
          ? trimDescriptionAtWord(activePerformance.description, 158)
          : BRAND_DESCRIPTION;

      const imgAlt = focusedVenue
        ? `نمای سالن ${focusedVenue.name} در ${focusedVenue.city} — تالار هنر پارس`
        : onEventPath && activePerformance
          ? `${activePerformance.title} — ${activePerformance.venue} | تالار هنر پارس`
          : 'نمای داخلی سالن اصلی کنسرت و تئاتر تالار هنر پارس';

      document.title = nextTitle;
      upsertLinkTag('canonical', canonicalUrl);
      upsertHreflangLink('fa-IR', canonicalUrl);
      upsertHreflangLink('x-default', canonicalUrl);
      upsertMetaTag('meta[name="description"]', 'name', 'description', nextDesc);
      upsertMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
      upsertMetaTag('meta[property="og:title"]', 'property', 'og:title', nextTitle);
      upsertMetaTag('meta[property="og:description"]', 'property', 'og:description', nextDesc);
      upsertMetaTag('meta[property="og:image:alt"]', 'property', 'og:image:alt', imgAlt);
      upsertMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', nextTitle);
      upsertMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', nextDesc);
      upsertMetaTag('meta[name="twitter:image:alt"]', 'name', 'twitter:image:alt', imgAlt);

      if (geoVenue) {
        upsertMetaTag('meta[name="geo.placename"]', 'name', 'geo.placename', geoVenue.city);
        upsertMetaTag(
          'meta[name="geo.position"]',
          'name',
          'geo.position',
          `${geoVenue.latitude};${geoVenue.longitude}`,
        );
        upsertMetaTag(
          'meta[name="ICBM"]',
          'name',
          'ICBM',
          `${geoVenue.latitude}, ${geoVenue.longitude}`,
        );
      } else {
        upsertMetaTag('meta[name="geo.placename"]', 'name', 'geo.placename', 'تهران، اصفهان، شیراز، مشهد');
        upsertMetaTag('meta[name="geo.position"]', 'name', 'geo.position', '35.6997;51.3380');
        upsertMetaTag('meta[name="ICBM"]', 'name', 'ICBM', '35.6997, 51.3380');
      }

      const imgAbs = absoluteAssetUrl(
        origin,
        onEventPath && activePerformance?.bannerUrl
          ? activePerformance.bannerUrl
          : DEFAULT_SHARE_IMAGE,
      );
      upsertMetaTag('meta[property="og:image"]', 'property', 'og:image', imgAbs);
      upsertMetaTag('meta[name="twitter:image"]', 'name', 'twitter:image', imgAbs);

      const graph = buildFullJsonLdGraph(
        performances,
        origin,
        onEventPath ? activePerformance?.id : undefined,
        focusedVenue?.id,
        venues,
      );
      let script = document.getElementById('pars-live-jsonld') as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = 'pars-live-jsonld';
        script.type = 'application/ld+json';
        document.head.appendChild(script);
      }
      script.textContent = JSON.stringify(graph);
    } catch {
      // Ignore DOM head update failures in restricted environments
    }
  }, [performances, activePerformance, activeVenueId, venues]);
}
