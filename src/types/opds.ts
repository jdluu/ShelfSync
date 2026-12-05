import { formatRegistry } from "@/services/formatRegistry";

export interface NavigationLink {
  href: string;
  rel?: string | null;
  title?: string | null;
  type?: string | null;
}

export interface Series {
  name: string;
  index?: number | null;
}

export interface Relation {
  rel: string;
  href: string;
}

export interface AcquisitionCost {
  price?: number | null;
  currency?: string | null;
  description?: string | null;
}

export interface Acquisition {
  href: string;
  type?: string | null;
  media_type?: string | null;
  cost?: AcquisitionCost | null;
  rel?: string | null;
}

export interface RepresentativeLink {
  href: string;
  type?: string | null;
}

export interface Publication {
  id: string;
  updated?: string | null;
  title: string;
  authors: string[];
  pubdate?: string | null;
  publisher?: string | null;
  identifiers: Record<string, string>;
  series?: Series | null;
  languages: string[];
  categories: string[];
  relations: Relation[];
  descriptions: string[];
  links: Acquisition[];
  providers?: string[] | null;
  representative?: RepresentativeLink | null;
}

export interface Pagination {
  page: number;
  size: number;
  total?: number | null;
  next?: string | null;
  previous?: string | null;
}

/** An entry of a navigation feed: a titled link to another OPDS feed. */
export interface NavigationEntry {
  id: string;
  title: string;
  href: string;
  summary?: string | null;
}

export interface Catalog {
  title: string;
  updated?: string | null;
  authors: string[];
  links: NavigationLink[];
  navigation?: NavigationEntry[];
  publications: Publication[];
  pagination?: Pagination | null;
}

export interface FetchOpdsCatalogParams {
  url: string;
  username: string;
  password: string;
  page?: number | null;
  page_size?: number | null;
  /** A feed reached by following a link; must share the catalog's origin. */
  feed_url?: string | null;
}

export interface ResolveOpdsSearchParams {
  url: string;
  username: string;
  password: string;
  /** The feed's `rel="search"` link: a URL template or an OpenSearch description. */
  search_href: string;
  search_type?: string | null;
  query: string;
}

export type MediaType = "application/epub+zip" | "application/pdf" | string;

export interface DownloadConfig {
  catalogUrl: string;
  transientUsername?: string;
  transientPassword?: string;
}

export interface DownloadProgress {
  publicationId: string;
  bytesReceived: number;
  totalBytes: number | null;
  status: "starting" | "downloading" | "completed" | "failed";
  error?: string;
}

export type DownloadStatus = "idle" | "downloading" | "completed" | "failed";

export interface DownloadResult {
  localPath: string;
  mediaType: MediaType;
}

export type AcquisitionFormat = {
  href: string;
  mediaType: MediaType;
};

const EPUB_MEDIA_TYPE: MediaType = "application/epub+zip";
const ACQUISITION_REL = "http://opds-spec.org/acquisition";

/**
 * Single source for acquisition-link selection ("which link do I download").
 *
 * All format scanning across cards, modals, and services must go through
 * these helpers so catalog-order and fallback semantics stay consistent.
 */

/** A link counts as an acquisition when its rel is missing, generic, or an OPDS acquisition rel. */
export function isAcquisitionLink(link: Acquisition): boolean {
  return !link.rel || link.rel === "acquisition" || link.rel.startsWith(ACQUISITION_REL);
}

/** Acquisition links of a publication, in catalog order. */
export function getAcquisitionLinks(publication: Publication): Acquisition[] {
  return (publication.links ?? []).filter(isAcquisitionLink);
}

/**
 * Downloadable formats offered by a publication: acquisition links with an
 * explicit downloadable media type in the formatRegistry, in catalog order.
 */
export function getDownloadableFormats(publication: Publication): AcquisitionFormat[] {
  const formats: AcquisitionFormat[] = [];
  for (const link of publication.links ?? []) {
    if (formatRegistry.isDownloadable(link.media_type)) {
      formats.push({ href: link.href, mediaType: link.media_type as MediaType });
    }
  }
  return formats;
}

/** Whether any link of the publication is downloadable (EPUB/PDF). */
export function hasDownloadableFormats(publication: Publication): boolean {
  return getDownloadableFormats(publication).length > 0;
}

/**
 * Pick the acquisition link to download for the requested format. Falls back
 * to the first EPUB link when no dedicated link matches, mirroring the
 * downloader's historical behavior.
 */
export function findAcquisitionLinkForFormat(
  publication: Publication,
  format: MediaType,
): Acquisition | null {
  return (
    (publication.links ?? []).find(
      (link) => link.media_type === format || link.media_type === EPUB_MEDIA_TYPE,
    ) ?? null
  );
}

/**
 * Single source for display labels shown next to media types (badges, format
 * menus, download buttons). Delegates to formatRegistry.
 */
export function getMediaTypeDisplayLabel(mediaType: string): string {
  return formatRegistry.getLabel(mediaType);
}

/**
 * Normalize an acquisition link into its download format, preferring
 * `media_type` over `type` and defaulting to EPUB when neither is present.
 */
export function getAcquisitionMediaType(link: Acquisition): MediaType {
  return link.media_type ?? link.type ?? EPUB_MEDIA_TYPE;
}
