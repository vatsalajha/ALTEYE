/** Where every record comes from, on what terms, and what it cannot tell you. Shown on the site as written here. */
/** Sources that share a currency and a set of offices share a book. Totals are only ever added up inside one. */
export type Source = { id: string; book: string; country: string; name: string; publisher: string; via?: string; url: string; licence: string; licenceUrl?: string; covers: string; gaps: string };

export const SOURCES: Source[] = [
  {
    id: "in-assam", book: "IN", country: "IN", name: "Assam state tenders", publisher: "Government of Assam, eProcurement system", via: "CivicDataLab", url: "https://github.com/CivicDataLab/assam-tenders-data",
    licence: "ODbL 1.0", licenceUrl: "https://opendatacommons.org/licenses/odbl/1-0/", covers: "Tenders published from 2016 to 2023, with the office's estimate and, for some, every bid and the winner.",
    gaps: "Only about one tender in eight has a published winner here, nearly all from 2021 on. Payments and progress are not published at all.",
  },
  {
    id: "ph-dpwh", book: "PH", country: "PH", name: "Philippine public works", publisher: "Department of Public Works and Highways", via: "BetterGov.ph", url: "https://transparency.dpwh.gov.ph/",
    licence: "CC0 1.0", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/", covers: "Contracts from 2016 on, with the budget ceiling, every bidder, the contractor, dates, reported progress and a point on the map.",
    gaps: "Progress is what the office reports about itself. Payments and the prices of losing bids are not published.",
  },
  {
    id: "in-mplads", book: "IN", country: "IN", name: "India's MP funds", publisher: "Ministry of Statistics and Programme Implementation, MPLADS", url: "https://mplads.mospi.gov.in/",
    licence: "Public record", covers: "Works that members of parliament chose for their area, the sum approved, and every payment with the name of the vendor paid.",
    gaps: "Only works entered in the portal opened in 2023 are here. How the vendor was chosen is not published.",
  },
  {
    id: "wb", book: "WB", country: "*", name: "World Bank contracts", publisher: "World Bank", url: "https://projects.worldbank.org/en/projects-operations/procurement",
    licence: "CC BY 4.0", licenceUrl: "https://creativecommons.org/licenses/by/4.0/", covers: "Contracts from 2010 on that were paid out of World Bank loans and grants in South and Southeast Asia, with the firm, price and method.",
    gaps: "Large contracts and a sample of small ones are listed. Progress and payments are not. Contracts with individual consultants are left out because they name private people.",
  },
  {
    id: "us-federal", book: "US", country: "US", name: "US federal building contracts", publisher: "US Treasury, USAspending.gov", url: "https://www.usaspending.gov/",
    licence: "Public domain", covers: "Federal contracts of $1 million and more to build or repair structures, awarded since October 2019, with the firm, price and place.",
    gaps: "The number of bidders is not part of this set. Payments are shown only where the agency reports them.",
  },
];
export const BOOKS: Record<string, string> = { WB: "World Bank" };
export const sourceOf = (id: string) => SOURCES.find((s) => s.id === id)!;
